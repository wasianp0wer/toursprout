import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { EDITOR_MARKER_COLOURS, EditPanoramaPane } from './edit-panorama-pane';
import { EditorStore } from './editor-store';
import { overlay, stop, tour } from './test-builders';
import { PANORAMA_VIEWER } from '../panorama/panorama-pane';
import { FakeViewer } from '../panorama/fake-viewer';
import { deriveHeading, panoramaFixForStop } from './document-ops';
import type { Overlay } from '../core/tour.models';

describe('EditPanoramaPane', () => {
  let fake: FakeViewer;
  let store: EditorStore;
  let fixture: ReturnType<typeof TestBed.createComponent<EditPanoramaPane>>;
  let el: HTMLElement;

  const q = (sel: string) => el.querySelector(sel) as HTMLElement | null;
  const settle = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
  const key = (k: string, init: KeyboardEventInit = {}, target: EventTarget = document) => {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(e);
    return e;
  };

  const photo = (id = 'o1'): Overlay => overlay(id, {
    kind: 'image', mediaId: 'p.jpg',
    anchor: { type: 'geo', lng: -77.3065, lat: 38.8456, altitudeM: 2 },
    display: { mode: 'inWorld', opacity: 0.8, headingDeg: 40, widthM: 6, heightM: 3 },
  });
  const note = (id = 'n1'): Overlay => overlay(id);
  const o1 = () => store.draft()!.stops[0].overlays.find((o) => o.id === 'o1')!;
  const disp = () => o1().display as { headingDeg: number; widthM: number; heightM: number; opacity: number };
  const lastPlacements = () => fake.inWorldPlacements[fake.inWorldPlacements.length - 1];

  const start = async (overlays: Overlay[], selected: string | null = 's1') => {
    store.load(tour([stop('s1', 1, overlays), stop('s2', 2, [])]));
    if (selected) store.select(selected);
    fixture = TestBed.createComponent(EditPanoramaPane);
    el = fixture.nativeElement;
    await settle();
  };

  beforeEach(() => {
    fake = new FakeViewer();
    TestBed.configureTestingModule({
      imports: [EditPanoramaPane],
      providers: [{ provide: PANORAMA_VIEWER, useValue: fake }],
    });
    store = TestBed.inject(EditorStore);
  });

  it('attaches without its own keyboard navigation, loads the stop, drapes inWorld overlays, and is destroyed with the pane', async () => {
    await start([photo(), note()]);
    // The arrow keys belong to the nudges; the street view's own navigation
    // would step to another image and lose the panorama fix.
    expect(fake.attachOptions).toEqual({ keyboard: false });
    expect(fake.loaded).toEqual([{ imageId: 'img-1', bearing: 90 }]);
    expect(lastPlacements().map((p) => p.id)).toEqual(['o1']);
    expect(fake.markers[fake.markers.length - 1].map((m) => m.id)).toContain('n1');
    expect(fake.rerenders).toBeGreaterThan(0);
    // The editor's own palette, not the viewer's Nocturne default.
    expect(fake.markerCalls.length).toBeGreaterThan(0);
    expect(fake.markerCalls.every((c) => c.colours === EDITOR_MARKER_COLOURS)).toBe(true);
    fixture.destroy();
    expect(fake.destroyed).toBe(true);
  });

  it('follows the selected stop: nothing without one, a new load on another stop, no reload on an overlay edit', async () => {
    await start([photo()], null);
    expect(q('[data-pano-empty]')).toBeTruthy();
    expect(fake.loaded).toEqual([]);
    store.select('o1');
    await settle();
    key('ArrowUp');
    await settle();
    expect(fake.loaded.map((l) => l.imageId)).toEqual(['img-1']);
    store.select('s2');
    await settle();
    expect(fake.loaded.map((l) => l.imageId)).toEqual(['img-1', 'img-2']);
  });

  it('reports a load failure instead of breaking', async () => {
    fake.failNextLoad = true;
    await start([photo()]);
    await new Promise((r) => setTimeout(r));
    await settle();
    expect(q('[data-pano-error]')).toBeTruthy();
  });

  it('publishes the position and imagery report keyed by the image the viewer actually loaded', async () => {
    await start([photo()]);
    // Requested is not loaded, and the stop location is never a position.
    expect(store.panoramaPosition()).toBeNull();
    fake.emitPositionChange({ lng: -77.3069, lat: 38.8455 }, 'img-1');
    expect(store.panoramaPosition()).toEqual({ imageId: 'img-1', lng: -77.3069, lat: 38.8455 });
    expect(panoramaFixForStop(store.currentStop(), store.panoramaPosition())).toBeTruthy();
    fake.emitPositionChange({ lng: -77.31, lat: 38.846 }, 'img-neighbour');
    expect(store.panoramaPosition()?.imageId).toBe('img-neighbour');
    expect(panoramaFixForStop(store.currentStop(), store.panoramaPosition())).toBeNull();
    const report = { imageId: 'img-neighbour', cameraType: 'perspective', compassAngle: -1 };
    fake.emitImageryReport(report);
    expect(store.imageryReport()).toEqual(report);
  });

  it('nudges the selected inWorld overlay from the keyboard as undoable edits the viewer sees', async () => {
    await start([photo()], 'o1');
    const a = o1().anchor;
    const rerenders = fake.rerenders;
    expect(key('ArrowUp').defaultPrevented).toBe(true);
    expect(o1().anchor.lat).toBeGreaterThan(a.lat);
    await settle();
    expect(lastPlacements()[0].lat).toBeGreaterThan(a.lat);
    expect(fake.rerenders).toBeGreaterThan(rerenders);
    store.undo();
    await settle();
    expect(o1().anchor.lat).toBe(a.lat);
    expect(lastPlacements()[0].lat).toBe(a.lat);
    key('ArrowDown'); expect(o1().anchor.lat).toBeLessThan(a.lat);
    key('ArrowRight'); expect(o1().anchor.lng).toBeGreaterThan(a.lng);
    key('ArrowLeft'); key('ArrowLeft'); expect(o1().anchor.lng).toBeLessThan(a.lng);
    key('z'); expect(o1().anchor.altitudeM).toBe(3);
    key('c'); key('c'); expect(o1().anchor.altitudeM).toBe(1);
    key('+');
    expect(disp().widthM).toBeGreaterThan(6);
    expect(disp().widthM / disp().heightM).toBeCloseTo(2, 6);
    // Heading is derived from the panorama position, never keyed.
    expect(key(']').defaultPrevented).toBe(false);
    expect(disp().headingDeg).toBe(40);
    const pano = { lng: -77.3069, lat: 38.8455 };
    fake.emitPositionChange(pano, 'img-1');
    key('ArrowRight');
    const derived = disp().headingDeg;
    expect(derived).toBeCloseTo(deriveHeading(o1().anchor, pano), 6);
    store.markHeadingManual('o1', true);
    key('ArrowRight');
    expect(disp().headingDeg).toBe(derived);
  });

  it('leaves keys alone for marker overlays, inputs, modified shortcuts, unhandled keys, and after destroy', async () => {
    await start([photo(), note()], 'n1');
    const before = store.draft();
    expect(key('ArrowUp').defaultPrevented).toBe(false);
    store.select('s1');
    key('ArrowUp');
    store.select('o1');
    const input = document.createElement('input');
    document.body.appendChild(input);
    expect(key('ArrowUp', {}, input).defaultPrevented).toBe(false);
    input.remove();
    key('z', { metaKey: true });
    key('c', { ctrlKey: true });
    expect(key('q').defaultPrevented).toBe(false);
    fixture.destroy();
    key('ArrowUp');
    expect(store.draft()).toBe(before);
  });

  it('shows altitude, size and opacity controls only for a selected inWorld overlay, and they edit it', async () => {
    await start([photo(), note()], 'n1');
    expect(q('[data-controls]')).toBeNull();
    store.select('o1');
    await settle();
    expect(q('[data-controls]')).toBeTruthy();
    (q('[data-altitude-up]') as HTMLButtonElement).click();
    expect(o1().anchor.altitudeM).toBe(3);
    (q('[data-altitude-down]') as HTMLButtonElement).click();
    expect(o1().anchor.altitudeM).toBe(2);
    (q('[data-size-up]') as HTMLButtonElement).click();
    expect(disp().widthM).toBeGreaterThan(6);
    (q('[data-size-down]') as HTMLButtonElement).click();
    expect(disp().widthM).toBeCloseTo(6, 6);
    await settle();
    const rerenders = fake.rerenders;
    const range = q('[data-opacity]') as HTMLInputElement;
    range.value = '0.3';
    range.dispatchEvent(new Event('input'));
    await settle();
    expect(disp().opacity).toBeCloseTo(0.3, 6);
    expect(fake.opacity).toEqual({ o1: 0.3 });
    expect(fake.rerenders).toBeGreaterThan(rerenders);
  });
});
