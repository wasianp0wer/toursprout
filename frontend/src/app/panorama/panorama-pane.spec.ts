import { describe, expect, it, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { PanoramaPane, PANORAMA_VIEWER } from './panorama-pane';
import { FakeViewer } from './fake-viewer';
import { TourStore } from '../core/tour-store';
import type { Overlay, Tour } from '../core/tour.models';

const IN_WORLD_OVERLAY: Overlay = {
  id: 'court-1863',
  kind: 'image',
  anchor: {
    type: 'geo',
    lng: -77.3073, lat: 38.8456, altitudeM: 6,
  },
  display: {
    mode: 'inWorld',
    opacity: 0.7,
    headingDeg: 200, widthM: 18, heightM: 14,
  },
  title: 'Fairfax Court House, 1863',
  body: null,
  mediaId: 'court-1863.jpg',
  credit: { type: 'sourced', source: 'LoC', url: 'U', license: 'PD', creator: null },
};

const AMBIENT_OVERLAY: Overlay = {
  id: 'ambient-1',
  kind: 'audio',
  anchor: { type: 'geo', lng: -77.3, lat: 38.84, altitudeM: 2 },
  display: { mode: 'ambient', autoplay: true },
  title: 'Street sounds',
  body: null,
  mediaId: 'ambient.m4a',
  credit: { type: 'sourced', source: 'S', url: 'U', license: 'L', creator: null },
};

const INWORLD_NO_MEDIA: Overlay = {
  ...IN_WORLD_OVERLAY,
  id: 'no-media',
  mediaId: null,
};

function tour(): Tour {
  return {
    id: 't', schemaVersion: 5, title: 'T', description: '', defaults: null, attribution: [],
    stops: [1, 2].map((n) => ({
      id: `s${n}`, order: n, title: `Stop ${n}`, summary: '',
      location: { lng: -77.3, lat: 38.84 }, osmRef: null,
      panorama: {
        provider: 'mapillary' as const, imageId: `img-${n}`,
        bearing: 90 * n, cachedMediaId: null,
      },
      overlays: [{
        id: `ov-${n}`, kind: 'text' as const,
        anchor: { type: 'geo' as const, lng: -77.3 + n * 0.0001, lat: 38.84, altitudeM: 2 },
        display: { mode: 'marker' as const, icon: 'note' as const },
        title: 'O', body: 'B', mediaId: null,
        credit: { type: 'sourced' as const, source: 'S', url: 'U', license: 'L', creator: null },
      }],
    })),
  };
}

describe('PanoramaPane', () => {
  let fake: FakeViewer;
  let store: TourStore;

  beforeEach(() => {
    fake = new FakeViewer();
    TestBed.configureTestingModule({
      imports: [PanoramaPane],
      providers: [{ provide: PANORAMA_VIEWER, useValue: fake }],
    });
    store = TestBed.inject(TourStore);
  });

  async function render() {
    const fixture = TestBed.createComponent(PanoramaPane);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  async function settle(fixture: Awaited<ReturnType<typeof render>>) {
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('loads each stop panorama as the tour moves, and destroys the viewer on teardown', async () => {
    store.load(tour());
    const fixture = await render();
    expect(fake.attachedTo).toBeTruthy();
    // No options, so the reader keeps the viewer's own keyboard navigation.
    expect(fake.attachOptions).toBeUndefined();
    expect(fake.loaded).toEqual([{ imageId: 'img-1', bearing: 90 }]);

    store.next();
    await settle(fixture);
    expect(fake.loaded.at(-1)).toEqual({ imageId: 'img-2', bearing: 180 });

    fixture.destroy();
    expect(fake.destroyed).toBe(true);
  });

  it('marks overlays and the next stop, and selects an overlay when its marker is clicked', async () => {
    const t = tour();
    t.theme = { preset: 'archival', typePairing: 'georgia', typeScale: 'comfortable',
                layout: 'widePanel', overrides: {} };
    store.load(t);
    const fixture = await render();
    const markers = () => fake.markers.at(-1)!;
    expect(markers().filter((m) => m.kind === 'overlay').map((m) => m.id)).toEqual(['ov-1']);
    expect(markers().map((m) => m.kind)).toContain('destination');
    // The tour's colours are in place before the first markers are set.
    expect(fake.markerColours).not.toBeNull();
    expect(fake.markerCalls[0].colours).toEqual(fake.markerColours);

    fake.emitMarkerClick('ov-1');
    await settle(fixture);
    expect(store.selectedOverlay()?.id).toBe('ov-1');
    expect(markers().find((m) => m.id === 'ov-1')?.selected).toBe(true);

    store.goTo(1);
    await settle(fixture);
    expect(markers().every((m) => m.kind === 'overlay')).toBe(true);
  });

  it('places in-world photographs with media, at their opacity, and draws ambient audio nowhere', async () => {
    const t = tour();
    t.stops[0].overlays = [...t.stops[0].overlays, IN_WORLD_OVERLAY, INWORLD_NO_MEDIA, AMBIENT_OVERLAY];
    store.load(t);
    const fixture = await render();
    const placements = fake.inWorldPlacements.at(-1)!;
    expect(placements.map((p) => p.id)).toEqual(['court-1863']);
    expect(placements[0].imageUrl).toBe('tour-data/media/court-1863.jpg');
    expect(placements[0].headingDeg).toBe(200);
    expect(fake.markers.at(-1)!.map((m) => m.id)).toEqual(
      expect.not.arrayContaining(['court-1863', 'ambient-1']));
    // Opacity reaches the viewer on first render, not only when a slider moves.
    expect(fake.opacity!['court-1863']).toBeGreaterThan(0);

    store.setOverlayOpacity('court-1863', 0.25);
    await settle(fixture);
    expect(fake.opacity!['court-1863']).toBeCloseTo(0.25, 3);

    store.next();
    await settle(fixture);
    expect(fake.inWorldPlacements.at(-1)).toEqual([]);
  });

  it('follows the reader walking: arrival moves the store, and the next-stop bearing reaches the viewer', async () => {
    const t = tour();
    t.stops[0].location = { lng: -77.31, lat: 38.8456 };
    t.stops[1].location = { lng: -77.31, lat: 38.8466 };
    store.load(t);
    const fixture = await render();
    fake.emitPositionChange({ lng: -77.31, lat: 38.8456 }, 'img-1');
    await settle(fixture);
    expect(fake.destinationBearing).toBeCloseTo(0, 0);

    fake.emitPositionChange({ lng: -77.31, lat: 38.8466 }, 'img-walked');
    await settle(fixture);
    expect(store.currentIndex()).toBe(1);
  });

  it('shows an error when the panorama cannot be loaded', async () => {
    fake.failNextLoad = true;
    store.load(tour());
    const fixture = await render();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-pano-error]')).not.toBeNull();
  });
});
