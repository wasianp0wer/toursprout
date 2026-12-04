import { describe, expect, it } from 'vitest';
import { routeGeoJson } from './route';
import { pinHtml } from './map-pane';
import { resolveTheme } from '../core/theme';
import type { LineString } from 'geojson';
import type { Stop } from '../core/tour.models';

function stop(order: number, lng: number, lat: number): Stop {
  return {
    id: `s${order}`, order, title: `Stop ${order}`, summary: '',
    location: { lng, lat }, osmRef: null,
    panorama: { provider: 'mapillary', imageId: 'i', bearing: 0, cachedMediaId: null },
    overlays: [],
  };
}

describe('routeGeoJson', () => {
  it('connects stops in walking order with a point per stop, and draws no line for one stop', () => {
    const stops = [stop(2, -77.2, 38.85), stop(1, -77.3, 38.84)];
    const fc = routeGeoJson(stops);
    const line = fc.features.find((f) => f.geometry.type === 'LineString');
    expect((line!.geometry as LineString).coordinates).toEqual([[-77.3, 38.84], [-77.2, 38.85]]);
    const points = fc.features.filter((f) => f.geometry.type === 'Point');
    expect(points.map((p) => p.properties)).toEqual([
      expect.objectContaining({ id: 's1', order: 1 }),
      expect.objectContaining({ id: 's2', order: 2 }),
    ]);
    // The caller's array is left in its own order.
    expect(stops.map((s) => s.order)).toEqual([2, 1]);

    const single = routeGeoJson([stop(1, -77.3, 38.84)]);
    expect(single.features.map((f) => f.geometry.type)).toEqual(['Point']);
  });
});

describe('the map pane pins', () => {
  it('numbers each pin and sets the current stop apart from the others', () => {
    const theme = resolveTheme({
      preset: 'archival', typePairing: 'georgia', typeScale: 'comfortable',
      layout: 'widePanel', overrides: {},
    });
    const current = pinHtml(1, true, theme);
    const other = pinHtml(2, false, theme);
    expect(current).toContain('>1<');
    expect(other).toContain('>2<');
    expect(current).toContain(theme.accent);
    expect(other).toContain(theme.wayfinding);
    expect(current).not.toBe(pinHtml(1, false, theme));
  });
});
