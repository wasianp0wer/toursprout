import { describe, expect, it, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { InspectorPane } from './inspector-pane';
import { EditorStore } from './editor-store';
import { overlay, stop, tour } from './test-builders';
import { MapillarySearch, type PanoramaCandidate } from '../core/mapillary-search';
import { SessionApi } from '../core/session-api';
import { ToolsApi, type GeocodeResult } from '../core/tools-api';
import { vi } from 'vitest';
import { deriveHeading, setStopLocation } from './document-ops';
import type { Overlay } from '../core/tour.models';

describe('InspectorPane', () => {
  let store: EditorStore;
  let el: HTMLElement;
  let fixture: ReturnType<typeof TestBed.createComponent<InspectorPane>>;

  const q = (sel: string) => el.querySelector(sel) as HTMLElement | null;
  const input = (sel: string) => q(sel) as HTMLInputElement;
  const settle = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
  const type = async (sel: string, value: string) => {
    const i = input(sel); i.value = value; i.dispatchEvent(new Event('input')); await settle();
  };
  /** A coordinate field commits on change (blur, or Enter), not per keystroke. */
  const commit = async (sel: string, value: string) => {
    const i = input(sel); i.value = value; i.dispatchEvent(new Event('input'));
    i.dispatchEvent(new Event('change')); await settle();
  };
  const choose = async (sel: string, value: string) => {
    const s = q(sel) as HTMLSelectElement; s.value = value; s.dispatchEvent(new Event('change')); await settle();
  };
  const options = (sel: string) =>
    Array.from(el.querySelectorAll(`${sel} option`)).map((o) => (o as HTMLOptionElement).value);
  const ov = (): Overlay => store.selectedOverlay()!;
  const ANCHOR = { type: 'geo' as const, lng: -77.3, lat: 38.841, altitudeM: 2 };
  const heading = () => (ov().display as { headingDeg: number }).headingDeg;
  const inWorld = (): Overlay => overlay('o1', {
    kind: 'image', mediaId: 'p.jpg',
    anchor: ANCHOR,
    display: { mode: 'inWorld', opacity: 0.8, headingDeg: 10, widthM: 4, heightM: 3 },
  });

  // DECOY: stop.location is far from PANO on purpose (the building versus the
  // camera). A derivation that reads stop.location gives a different heading.
  const STOP_LOC = { lng: -77.5, lat: 38.7 };
  const PANO = { imageId: 'img-1', lng: -77.31, lat: 38.85 };
  const start = async (
    o: Overlay, pano: { imageId: string; lng: number; lat: number } | null = PANO,
    loc = STOP_LOC,
  ) => {
    store.load(tour([stop('s1', 1, [o], { location: loc })]));
    if (pano) store.setPanoramaPosition(pano);
    store.select(o.id);
    fixture = TestBed.createComponent(InspectorPane);
    el = fixture.nativeElement;
    await settle();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [InspectorPane],
      providers: [{ provide: SessionApi, useValue: { uploadMedia: vi.fn() } }],
    });
    store = TestBed.inject(EditorStore);
  });

  it('shows the selected overlay or stop, and an empty state when nothing is selected', async () => {
    await start(overlay('o1', { title: 'Hello' }));
    expect(input('[data-field="title"]').value).toBe('Hello');
    expect(input('[data-field="lng"]').value).toBe('-77.3');
    expect(input('[data-field="altitudeM"]').value).toBe('2');
    for (const f of ['headingDeg', 'widthM', 'heightM', 'opacity']) {
      expect(q(`[data-field="${f}"]`)).toBeNull();
    }
    store.select('s1'); await settle();
    expect(input('[data-field="stop-title"]').value).toBe('Stop 1');
    expect(q('[data-field="lng"]')).toBeNull();
    store.select(null); await settle();
    expect(q('[data-inspector-empty]')).toBeTruthy();
    expect(q('[data-field="stop-title"]')).toBeNull();
  });

  it('writes overlay text and in-world size edits to the document', async () => {
    await start(inWorld());
    await type('[data-field="title"]', 'New title');
    await type('[data-field="body"]', 'New body');
    await type('[data-field="credit"]', 'Someone');
    await type('[data-field="widthM"]', '7');
    await type('[data-field="opacity"]', '0.5');
    expect(ov().title).toBe('New title');
    expect(ov().body).toBe('New body');
    expect(ov().credit.type === 'original' && ov().credit.creator).toBe('Someone');
    const d = ov().display as { widthM: number; opacity: number };
    expect(d.widthM).toBe(7);
    expect(d.opacity).toBe(0.5);
  });

  it('changing kind coerces an illegal mode and updates the offered modes', async () => {
    // audio is only offered when the attached media is audio
    await start({ ...inWorld(), mediaId: 'p.mp3' });
    await choose('[data-field="kind"]', 'audio');
    expect(ov().kind).toBe('audio');
    expect(ov().display.mode).toBe('marker');
    expect(options('[data-field="mode"]')).toEqual(['marker', 'ambient']);
  });

  it('switching mode to inWorld reveals the in-world fields with a heading from the panorama position', async () => {
    await start(overlay('o1', { kind: 'image', mediaId: 'p.jpg', anchor: ANCHOR, display: { mode: 'marker', icon: 'photo' } }));
    await choose('[data-field="mode"]', 'inWorld');
    expect(ov().display.mode).toBe('inWorld');
    expect(input('[data-field="headingDeg"]')).toBeTruthy();
    expect(heading()).toBeCloseTo(deriveHeading(ANCHOR, PANO), 6);
    expect(heading()).not.toBeCloseTo(deriveHeading(ANCHOR, STOP_LOC), 0);
    expect(q('[data-heading-override]')).toBeNull();
  });

  it('keeps inWorld, derive and typed headings off until this stop\'s panorama position is known', async () => {
    await start(overlay('o1', { kind: 'image', mediaId: 'p.jpg', display: { mode: 'marker', icon: 'photo' } }), null);
    expect((q('[data-field="mode"] option[value="inWorld"]') as HTMLOptionElement).disabled).toBe(true);
    expect(q('[data-derive-unavailable]')).toBeTruthy();
    await choose('[data-field="mode"]', 'inWorld');
    expect(ov().display.mode).toBe('marker');
    store.setPanoramaPosition(PANO); await settle();
    expect((q('[data-field="mode"] option[value="inWorld"]') as HTMLOptionElement).disabled).toBe(false);
    fixture.destroy();

    // A position reported for another panorama does not count.
    await start(inWorld(), { ...PANO, imageId: 'previous-pano' });
    const derive = () => q('[data-derive-heading]') as HTMLButtonElement;
    expect(derive().disabled).toBe(true);
    expect(input('[data-field="headingDeg"]').disabled).toBe(true);
    derive().click(); await settle();
    await type('[data-field="headingDeg"]', '45');
    expect(heading()).toBe(10);
    expect(store.manualHeadings().has('o1')).toBe(false);
    expect(store.canUndo()).toBe(false);
    store.setPanoramaPosition(PANO); await settle();
    expect(derive().disabled).toBe(false);
    expect(q('[data-derive-unavailable]')).toBeNull();
  });

  it('a typed heading is a manual override that survives anchor edits until derived again', async () => {
    await start(inWorld());
    // A derived heading follows the anchor.
    await commit('[data-field="lng"]', '-77.2995');
    expect(heading()).toBeCloseTo(deriveHeading(ov().anchor, PANO), 6);

    await type('[data-field="headingDeg"]', '45');
    expect(heading()).toBe(45);
    expect(q('[data-heading-override]')).toBeTruthy();
    expect(JSON.stringify(store.draft())).not.toMatch(/override/i);
    await commit('[data-field="lng"]', '-77.299');
    expect(heading()).toBe(45);

    (q('[data-derive-heading]') as HTMLElement).click(); await settle();
    expect(q('[data-heading-override]')).toBeNull();
    expect(heading()).toBeCloseTo(deriveHeading(ov().anchor, PANO), 6);
    expect(heading()).not.toBeCloseTo(deriveHeading(ov().anchor, STOP_LOC), 0);
  });
});

describe('InspectorPane: placing a stop', () => {
  let store: EditorStore;
  let el: HTMLElement;
  let fixture: ReturnType<typeof TestBed.createComponent<InspectorPane>>;
  let panoramas: ReturnType<typeof vi.fn>;
  let geocode: ReturnType<typeof vi.fn>;

  const q = (sel: string) => el.querySelector(sel) as HTMLElement | null;
  const qa = (sel: string) => Array.from(el.querySelectorAll(sel)) as HTMLElement[];
  const field = (name: string) => q(`[data-field="${name}"]`) as HTMLInputElement;
  const settle = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
  const type = async (sel: string, value: string) => {
    const i = q(sel) as HTMLInputElement; i.value = value; i.dispatchEvent(new Event('input')); await settle();
  };
  const commit = async (sel: string, value: string) => {
    const i = q(sel) as HTMLInputElement; i.value = value; i.dispatchEvent(new Event('input'));
    i.dispatchEvent(new Event('change')); await settle();
  };
  const click = async (sel: string, i = 0) => {
    qa(sel)[i].click(); await new Promise((r) => setTimeout(r)); await settle();
  };
  const key = async (sel: string, k: string) => {
    q(sel)!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    await new Promise((r) => setTimeout(r)); await settle();
  };
  const cand = (imageId: string, lng: number, lat: number): PanoramaCandidate => ({
    imageId, lng, lat, sequenceId: null,
    capturedAt: 1_500_000_000_000, thumbUrl: null, distanceM: 12.3,
  });
  const candidateIds = () => qa('[data-candidate]').map((n) => n.getAttribute('data-candidate'));
  const ANCHOR = { type: 'geo' as const, lng: -77.3, lat: 38.841, altitudeM: 2 };
  const A = cand('cam-A', -77.31, 38.85);
  const B = cand('cam-B', -77.29, 38.83);
  const STOP_LOC = { lng: -77.5, lat: 38.7 };

  const COURTHOUSE: GeocodeResult = {
    name: 'Fairfax County Courthouse, Fairfax, Virginia', lng: -77.3064, lat: 38.8462, osmRef: 'way/123',
  };
  const OTHER: GeocodeResult = { name: 'Another Courthouse', lng: -77.1, lat: 38.9, osmRef: null };
  const THIRD: GeocodeResult = { name: 'Old Courthouse, Fairfax', lng: -77.2, lat: 38.8, osmRef: 'node/9' };
  const typeAddress = async (text: string) => {
    const i = q('[data-address]') as HTMLInputElement;
    i.value = text; i.dispatchEvent(new Event('input')); await settle();
  };
  const lookUp = async (text: string) => {
    await typeAddress(text);
    await click('[data-lookup-address]');
  };
  const names = () => qa('[data-address-result]').map((n) => n.textContent?.trim());

  beforeEach(async () => {
    panoramas = vi.fn();
    geocode = vi.fn();
    TestBed.configureTestingModule({
      imports: [InspectorPane],
      providers: [
        { provide: SessionApi, useValue: { uploadMedia: vi.fn() } },
        { provide: ToolsApi, useValue: { geocode } },
        { provide: MapillarySearch, useValue: { panoramas } },
      ],
    });
    store = TestBed.inject(EditorStore);
    store.load(tour([stop('s1', 1, [overlay('o1', {
      kind: 'image', mediaId: 'p.jpg', anchor: ANCHOR,
      display: { mode: 'inWorld', opacity: 0.8, headingDeg: 10, widthM: 4, heightM: 3 },
    })], { location: STOP_LOC })]));
    store.select('s1');
    fixture = TestBed.createComponent(InspectorPane);
    el = fixture.nativeElement;
    await settle();
  });

  it('edits the stop title, text and location, refusing an out-of-range coordinate', async () => {
    await type('[data-field="stop-title"]', 'Courthouse');
    await type('[data-field="stop-summary"]', 'The old courthouse.');
    expect(store.selectedStop()!.title).toBe('Courthouse');
    expect(store.selectedStop()!.summary).toBe('The old courthouse.');
    expect(field('stop-lng').value).toBe('-77.5');
    await commit('[data-field="stop-lat"]', '38.9');
    expect(store.selectedStop()!.location).toEqual({ lng: -77.5, lat: 38.9 });
    await commit('[data-field="stop-lng"]', '999');
    expect(store.selectedStop()!.location.lng).toBe(-77.5);
    expect(field('stop-lng').value).toBe('-77.5');
  });

  it('coordinate fields keep partial text until committed on blur or Enter, then show the document value', async () => {
    const check = async (name: string, read: () => number) => {
      const i = field(name);
      const before = store.draft();
      const shown = i.value;
      // Prefixes of a real coordinate are not edits.
      i.focus(); i.value = '-'; i.dispatchEvent(new Event('input')); await settle();
      expect(i.value).toBe('-');
      expect(store.draft()).toBe(before);
      // A commit that is not a number changes nothing and shows the value again.
      i.dispatchEvent(new Event('change')); await settle();
      expect(store.draft()).toBe(before);
      expect(i.value).toBe(shown);
      // "38." commits 38 on blur.
      i.value = '38.'; i.dispatchEvent(new Event('input')); await settle();
      expect(store.draft()).toBe(before);
      i.dispatchEvent(new Event('change')); await settle();
      expect(read()).toBe(38);
      expect(i.value).toBe('38');
      // Enter commits too, and committing the same number again is no new undo step.
      i.value = '12.50'; i.dispatchEvent(new Event('input')); await settle();
      await key(`[data-field="${name}"]`, 'Enter');
      expect(read()).toBe(12.5);
      expect(i.value).toBe('12.5');
      const afterEnter = store.draft();
      i.dispatchEvent(new Event('change')); await settle();
      expect(store.draft()).toBe(afterEnter);
    };
    await check('stop-lat', () => store.selectedStop()!.location.lat);
    store.select('o1'); await settle();
    await check('altitudeM', () => store.selectedOverlay()!.anchor.altitudeM);
    // A change made elsewhere shows in the field.
    store.select('s1'); await settle();
    store.apply((t) => setStopLocation(t, 's1', -77.25, 38.75)); await settle();
    expect(field('stop-lng').value).toBe('-77.25');
  });

  it('finds panoramas near the stop, and drops the list when the stop moves', async () => {
    panoramas.mockResolvedValue([A, B]);
    await click('[data-find-panoramas]');
    expect(panoramas).toHaveBeenCalledWith(STOP_LOC.lng, STOP_LOC.lat);
    expect(candidateIds()).toEqual(['cam-A', 'cam-B']);
    // Typed in the inspector.
    await commit('[data-field="stop-lat"]', '38.9');
    expect(candidateIds()).toEqual([]);
    // Undone back to where it was.
    await click('[data-find-panoramas]');
    expect(candidateIds()).toEqual(['cam-A', 'cam-B']);
    store.undo(); await settle();
    expect(candidateIds()).toEqual([]);
    // Dragged on the map, which writes the store directly.
    await click('[data-find-panoramas]');
    store.apply((t) => setStopLocation(t, 's1', -77.31, 38.85)); await settle();
    expect(candidateIds()).toEqual([]);
  });

  it('reports an empty or failed panorama search without touching the document', async () => {
    const before = store.draft();
    panoramas.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('Mapillary is not configured'));
    await click('[data-find-panoramas]');
    expect(q('[data-panorama-none]')).toBeTruthy();
    await click('[data-find-panoramas]');
    expect(q('[role="alert"]')?.textContent).toContain('Mapillary is not configured');
    expect(store.draft()).toBe(before);
    expect(store.dirty()).toBe(false);
  });

  it('using a candidate sets its image and bearing in one undo step and opens derive with its position', async () => {
    panoramas.mockResolvedValue([A, { ...B, compassAngle: 123 }]);
    await click('[data-find-panoramas]');
    await click('[data-candidate="cam-B"] [data-use-panorama]');
    expect(store.selectedStop()!.panorama.imageId).toBe('cam-B');
    expect(store.selectedStop()!.panorama.bearing).toBe(123);
    expect(store.panoramaPosition()).toEqual({ imageId: 'cam-B', lng: B.lng, lat: B.lat });
    expect(store.dirty()).toBe(true);

    store.select('o1'); await settle();
    expect((q('[data-derive-heading]') as HTMLButtonElement).disabled).toBe(false);
    await click('[data-derive-heading]');
    const heading = (store.selectedOverlay()!.display as { headingDeg: number }).headingDeg;
    expect(heading).toBeCloseTo(deriveHeading(ANCHOR, B), 6);
    expect(heading).not.toBeCloseTo(deriveHeading(ANCHOR, A), 0);

    store.undo(); store.undo();
    expect(store.draft()!.stops[0].panorama.imageId).toBe('img-1');
  });

  it('address lookup lists matches without moving the stop; choosing one moves it there and searches panoramas', async () => {
    const before = store.draft();
    geocode.mockResolvedValue([COURTHOUSE, OTHER, THIRD]);
    panoramas.mockResolvedValue([A, B]);
    await lookUp('   ');
    expect(geocode).not.toHaveBeenCalled();
    await lookUp('  Fairfax Courthouse ');
    expect(geocode).toHaveBeenCalledWith('Fairfax Courthouse');
    expect(names()).toEqual([COURTHOUSE.name, OTHER.name, THIRD.name]);
    expect(store.draft()).toBe(before);
    expect(panoramas).not.toHaveBeenCalled();

    await click('[data-address-result]', 2);
    expect(store.selectedStop()!.location).toEqual({ lng: THIRD.lng, lat: THIRD.lat });
    expect(store.selectedStop()!.osmRef).toBe('node/9');
    expect(q('[data-address-match]')?.textContent).toContain(THIRD.name);
    expect(panoramas).toHaveBeenCalledWith(THIRD.lng, THIRD.lat);
    expect(candidateIds()).toEqual(['cam-A', 'cam-B']);
    expect(field('stop-lat').value).toBe(String(THIRD.lat));
    expect(q('[data-address-results]')).toBeNull();
    expect(document.activeElement).toBe(q('[data-address]'));

    // A hand-typed coordinate no longer names the place, nor its OSM reference.
    await commit('[data-field="stop-lat"]', '38.9');
    expect(store.selectedStop()!.osmRef).toBeNull();
    expect(q('[data-address-match]')).toBeNull();
  });

  it('the address field is keyboard-driven: Enter looks up, ArrowDown reaches a match, Escape closes', async () => {
    const before = store.draft();
    geocode.mockResolvedValue([COURTHOUSE, OTHER]);
    await typeAddress('Fairfax Courthouse');
    await key('[data-address]', 'Enter');
    expect(geocode).toHaveBeenCalledWith('Fairfax Courthouse');
    expect(names()).toEqual([COURTHOUSE.name, OTHER.name]);

    await key('[data-address]', 'ArrowDown');
    expect(document.activeElement).toBe(qa('[data-address-result]')[0]);
    await key('[data-address-result]', 'Escape');
    expect(q('[data-address-results]')).toBeNull();
    expect(document.activeElement).toBe(q('[data-address]'));
    expect(store.draft()).toBe(before);
  });

  it('address results never move a stop the author has left, and failures change nothing', async () => {
    store.load(tour([stop('s1', 1, [], { location: STOP_LOC }), stop('s2', 2)]));
    store.select('s1'); await settle();
    const before = store.draft();

    // No match, and a failed lookup.
    geocode.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('the address lookup failed: timed out'));
    await lookUp('Nowhere at all');
    expect(q('[data-address-none]')).toBeTruthy();
    await lookUp('Fairfax Courthouse');
    expect(q('[role="alert"]')?.textContent).toContain('timed out');
    expect(q('[data-address-results]')).toBeNull();

    // A list closes when another stop is selected, and does not come back.
    geocode.mockResolvedValueOnce([COURTHOUSE, OTHER]);
    await lookUp('Fairfax Courthouse');
    expect(names().length).toBe(2);
    store.select('s2'); await settle();
    store.select('s1'); await settle();
    expect(q('[data-address-results]')).toBeNull();

    // A reply that lands after another stop was selected is dropped.
    let reply!: (r: GeocodeResult[]) => void;
    geocode.mockReturnValueOnce(new Promise<GeocodeResult[]>((r) => { reply = r; }));
    await lookUp('Fairfax Courthouse');
    store.select('s2'); await settle();
    reply([COURTHOUSE]);
    await new Promise((r) => setTimeout(r)); await settle();
    store.select('s1'); await settle();
    expect(q('[data-address-results]')).toBeNull();
    expect(q('[data-address-match]')).toBeNull();

    // A list for a location an undo has left is gone, and a stale button cannot move the stop.
    await commit('[data-field="stop-lat"]', '38.9');
    geocode.mockResolvedValueOnce([COURTHOUSE, OTHER]);
    await lookUp('Fairfax Courthouse');
    const stale = qa('[data-address-result]')[0];
    store.undo(); await settle();
    expect(q('[data-address-results]')).toBeNull();
    stale.click(); await new Promise((r) => setTimeout(r)); await settle();
    expect(store.draft()).toBe(before);
    expect(panoramas).not.toHaveBeenCalled();
  });
});
