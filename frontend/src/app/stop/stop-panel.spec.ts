import { describe, expect, it, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { StopPanel } from './stop-panel';
import { TourStore } from '../core/tour-store';
import type { Overlay, Stop, Tour } from '../core/tour.models';

const CREDIT = {
  type: 'sourced' as const,
  source: 'Library of Congress',
  url: 'https://loc.gov/x',
  license: 'No known restrictions',
  creator: 'National Photo Company',
};

function overlay(over: Partial<Overlay> = {}): Overlay {
  return {
    id: 'ov-1',
    kind: 'text',
    anchor: { type: 'geo', lng: -77.3, lat: 38.84, altitudeM: 2 },
    display: { mode: 'marker', icon: 'note' },
    title: 'The 1800 Courthouse',
    body: 'Built in 1800.',
    mediaId: null,
    credit: CREDIT,
    ...over,
  } as Overlay;
}

function stop(n: number, title: string, summary: string, overlays: Overlay[]): Stop {
  return {
    id: `s${n}`, order: n, title, summary,
    location: { lng: -77.3, lat: 38.84 }, osmRef: null,
    panorama: { provider: 'mapillary', imageId: `i${n}`, bearing: 0, cachedMediaId: null },
    overlays,
  };
}

function tour(overlays: Overlay[], more: Stop[] = []): Tour {
  return {
    id: 't', schemaVersion: 5, title: 'Old Town Fairfax', description: '',
    defaults: null, attribution: [],
    stops: [stop(1, 'Historic Courthouse', 'The county seat since 1800.', overlays), ...more],
  };
}

const IN_WORLD_PHOTO = {
  id: 'court-1863', kind: 'image' as const,
  anchor: { type: 'geo' as const, lng: -77.3, lat: 38.8, altitudeM: 6 },
  display: { mode: 'inWorld' as const, opacity: 0.7,
             headingDeg: 200, widthM: 18, heightM: 14 },
  title: 'Fairfax Court House, 1863', body: null, mediaId: 'court-1863.jpg',
  credit: CREDIT,
};

const IN_WORLD_PHOTO_2 = {
  ...IN_WORLD_PHOTO, id: 'court-1918', title: 'Fairfax Court House, about 1918',
  display: { ...IN_WORLD_PHOTO.display, opacity: 0 },
};

describe('StopPanel', () => {
  let store: TourStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StopPanel],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(TourStore);
  });

  function render() {
    const fixture = TestBed.createComponent(StopPanel);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el };
  }

  it('shows the current stop and moves between stops with Previous and Next', () => {
    store.load(tour([overlay()], [stop(2, 'Ratcliffe-Allison House', 'A brick house of 1812.', [])]));
    const { fixture, el } = render();
    const prev = () => el.querySelector<HTMLButtonElement>('button[data-prev]')!;
    const next = () => el.querySelector<HTMLButtonElement>('button[data-next]')!;
    expect(el.textContent).toContain('Historic Courthouse');
    expect(el.textContent).toContain('The county seat since 1800.');
    expect(prev().disabled).toBe(true);
    expect(next().disabled).toBe(false);

    next().click();
    fixture.detectChanges();
    expect(store.currentIndex()).toBe(1);
    expect(el.textContent).toContain('Ratcliffe-Allison House');
    expect(el.textContent).not.toContain('Historic Courthouse');
    expect(prev().disabled).toBe(false);
    expect(next().disabled).toBe(true);

    prev().click();
    fixture.detectChanges();
    expect(store.currentIndex()).toBe(0);
    expect(el.textContent).toContain('Historic Courthouse');
  });

  it('lists every overlay and shows one in full, with its credit, only once it is clicked', () => {
    store.load(tour([
      overlay({ body: 'Built in 1800.\n\nBurned in 1862.\n \n\nFairfax Court House\nVirginia' }),
      overlay({ id: 'ov-2', title: 'Second' }),
    ]));
    const { fixture, el } = render();
    const items = el.querySelectorAll<HTMLButtonElement>('button[data-overlay-item]');
    expect(items).toHaveLength(2);
    expect(el.querySelector('article')).toBeNull();

    items[0].click();
    fixture.detectChanges();
    expect(store.selectedOverlay()?.id).toBe('ov-1');
    const detail = el.querySelector('article')!;
    // A blank line starts a paragraph; a single newline stays inside one.
    expect([...detail.querySelectorAll('p')].map((p) => p.textContent)).toEqual(
      expect.arrayContaining(['Built in 1800.', 'Burned in 1862.', 'Fairfax Court House\nVirginia']));
    expect(detail.textContent).toContain('Library of Congress');
    expect(detail.textContent).toContain('No known restrictions');
  });

  it('plays an audio overlay and shows an image overlay, each with its body', () => {
    store.load(tour([
      overlay({ id: 'ov-a', kind: 'audio', body: 'Read by a docent.', mediaId: 'narration-s1.m4a' }),
      overlay({ id: 'ov-i', kind: 'image', body: 'Taken from the east steps.', mediaId: 'photo.jpg' }),
    ]));
    store.selectOverlay('ov-a');
    const { fixture, el } = render();
    // A browser-recognised type, so playback does not depend on a static
    // host's MIME table for .m4a.
    const source = el.querySelector('audio source');
    expect(source?.getAttribute('src')).toBe('tour-data/media/narration-s1.m4a');
    expect(source?.getAttribute('type')).toBe('audio/mp4');
    expect(el.querySelector('article')?.textContent).toContain('Read by a docent.');

    store.selectOverlay('ov-i');
    fixture.detectChanges();
    expect(el.querySelector('article img')?.getAttribute('src')).toBe('tour-data/media/photo.jpg');
    expect(el.querySelector('audio')).toBeNull();
    expect(el.querySelector('article')?.textContent).toContain('Taken from the east steps.');
  });

  it('gives each in-world photograph its own slider, and moving one changes only that photograph', () => {
    store.load(tour([IN_WORLD_PHOTO as never, IN_WORLD_PHOTO_2 as never]));
    const { el } = render();
    const sliders = el.querySelectorAll<HTMLInputElement>('input[type=range]');
    expect(sliders).toHaveLength(2);
    expect(sliders[0].labels?.[0]?.textContent).toContain('Fairfax Court House, 1863');
    expect(sliders[1].labels?.[0]?.textContent).toContain('Fairfax Court House, about 1918');
    expect(Number(sliders[0].value)).toBeCloseTo(0.7, 3);
    expect(Number(sliders[1].value)).toBe(0);

    sliders[1].value = '0.9';
    sliders[1].dispatchEvent(new Event('input'));
    expect(store.opacityFor('court-1918')).toBeCloseTo(0.9, 3);
    expect(store.opacityFor('court-1863')).toBeCloseTo(0.7, 3);
  });

  it('shows no slider when the stop has no in-world photograph', () => {
    store.load(tour([overlay()]));
    expect(render().el.querySelector('input[type=range]')).toBeNull();
  });
});
