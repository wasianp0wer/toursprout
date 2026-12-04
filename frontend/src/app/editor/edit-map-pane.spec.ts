import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { EditMapPane } from './edit-map-pane';
import { EditorStore } from './editor-store';
import { overlay, stop, tour } from './test-builders';
import { bearingBetween, distanceBetween } from '../core/geo';
import { rotationHandleAt } from './footprint';
import { addStop, deriveOverlayHeading, setOverlayAnchor, setStopLocation } from './document-ops';
import type { Overlay } from '../core/tour.models';
import type { ImageryReport } from '../panorama/panorama-viewer';
import { Marker, Point, type Map as LeafletMap } from 'leaflet';

/**
 * Leaflet runs in jsdom, which has no layout: every pixel is 0 and a map has
 * no size. These tests therefore assert on the DOM the pane renders and on
 * store state, and drive drags with real mouse events (Leaflet's own
 * Draggable), moving by pixel deltas, which do not depend on layout.
 */
describe('EditMapPane', () => {
  let store: EditorStore;
  let fixture: ReturnType<typeof TestBed.createComponent<EditMapPane>>;
  let el: HTMLElement;

  const q = (sel: string) => el.querySelector(sel) as HTMLElement | null;
  const qa = (sel: string) => Array.from(el.querySelectorAll(sel)) as HTMLElement[];
  const settle = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };

  const ANCHOR = { type: 'geo' as const, lng: -77.3065, lat: 38.8456, altitudeM: 2 };
  const inWorld = (id = 'o1'): Overlay => overlay(id, {
    kind: 'image', mediaId: 'p.jpg', anchor: ANCHOR,
    display: { mode: 'inWorld', opacity: 0.8, headingDeg: 40, widthM: 6, heightM: 3 },
  });
  const note = (id = 'o2'): Overlay => overlay(id, {
    anchor: { type: 'geo', lng: -77.3063, lat: 38.8457, altitudeM: 2 },
  });
  // DECOY: the building, deliberately far from the camera position.
  const STOP_LOC = { lng: -77.3, lat: 38.84 };
  const PANO = { imageId: 'img-1', lng: -77.3069, lat: 38.8455 };

  /**
   * A spherical report for img-1 is the default, because that is what every
   * stop in the committed tour is: these tests should keep describing today's
   * behaviour unless they say otherwise. Pass null for "the panorama has not
   * loaded yet", which draws no wedge.
   */
  const SPHERICAL: ImageryReport = { imageId: 'img-1', cameraType: 'spherical', compassAngle: 113 };

  const start = async (
    overlays: Overlay[], selected: string | null, fix: typeof PANO | null = PANO,
    report: ImageryReport | null = SPHERICAL,
  ) => {
    store.load(tour([stop('s1', 1, overlays, { location: STOP_LOC })]));
    if (fix) store.setPanoramaPosition(fix);
    if (report) store.setImageryReport(report);
    store.select(selected ?? 's1');
    if (selected) store.select(selected);
    fixture = TestBed.createComponent(EditMapPane);
    el = fixture.nativeElement;
    await settle();
  };

  /** Drag the element by a pixel delta using the mouse events Leaflet's Draggable listens for. */
  const drag = async (target: HTMLElement, dx: number, dy: number) => {
    const frame = () => new Promise((r) => setTimeout(r, 40));
    const fire = (t: EventTarget, type: string, x: number, y: number) => {
      const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
      // Leaflet's Draggable tests the legacy `which`, which jsdom leaves at 0.
      Object.defineProperty(e, 'which', { value: 1 });
      t.dispatchEvent(e);
    };
    fire(target, 'mousedown', 100, 100);
    fire(target, 'mousemove', 100 + dx / 2, 100 + dy / 2);
    await frame(); // Draggable applies moves on an animation frame.
    fire(target, 'mousemove', 100 + dx, 100 + dy);
    await frame();
    fire(target, 'mouseup', 100 + dx, 100 + dy);
    await settle();
  };

  const anchorOf = (id: string) => store.draft()!.stops[0].overlays.find((o) => o.id === id)!.anchor;
  const headingOf = (id: string) =>
    (store.draft()!.stops[0].overlays.find((o) => o.id === id)!.display as { headingDeg: number }).headingDeg;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [EditMapPane] });
    store = TestBed.inject(EditorStore);
  });

  /** The pane's Leaflet map, which it keeps private: these tests need to move it as an author would. */
  const leaflet = () => (fixture.componentInstance as unknown as { map: LeafletMap }).map;

  /** The Leaflet marker whose element carries `attr`, so its position can be read without layout. */
  const markerTagged = (attr: string, value?: string): Marker | undefined => {
    let found: Marker | undefined;
    leaflet().eachLayer((l) => {
      const e = l instanceof Marker ? l.getElement() : undefined;
      if (e?.hasAttribute(attr) && (value === undefined || e.getAttribute(attr) === value)) found = l as Marker;
    });
    return found;
  };

  /**
   * jsdom gives the map no size, so its bounds are a single point; give it a
   * screen's worth so "already in view" means what it does in a browser. A
   * fresh Point each call, as Leaflet's own getSize returns: it mutates it.
   */
  const giveSize = () => vi.spyOn(leaflet(), 'getSize').mockImplementation(() => new Point(800, 600));

  it('shows a hint without a stop, then every overlay of the stop, and selects one on click', async () => {
    store.load(tour());
    fixture = TestBed.createComponent(EditMapPane);
    el = fixture.nativeElement;
    await settle();
    expect(q('[data-map-empty]')).toBeTruthy();

    await start([inWorld(), note()], null);
    expect(qa('[data-overlay-marker]').map((m) => m.dataset['overlayMarker']).sort()).toEqual(['o1', 'o2']);
    q('[data-overlay-marker="o2"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle();
    expect(store.selectedId()).toBe('o2');
    // Typed coordinates move the marker.
    store.apply((t) => setOverlayAnchor(t, 'o2', { lng: -77.305, lat: 38.846 }));
    await settle();
    expect(markerTagged('data-overlay-marker', 'o2')!.getLatLng()).toMatchObject({ lat: 38.846, lng: -77.305 });
  });

  it('dragging a marker selects it and moves only its lng and lat, as one undoable edit, re-deriving a derived heading', async () => {
    await start([inWorld(), note()], 'o2');
    const setView = vi.spyOn(leaflet(), 'setView');
    const panTo = vi.spyOn(leaflet(), 'panTo');
    await drag(q('[data-overlay-marker="o1"]')!, 60, 0);
    const after = anchorOf('o1');
    expect(store.selectedId()).toBe('o1');
    expect(after.lng).toBeGreaterThan(ANCHOR.lng);
    expect(Math.abs(after.lat - ANCHOR.lat)).toBeLessThan(5e-6); // sub-pixel rounding only
    expect(after.altitudeM).toBe(ANCHOR.altitudeM);
    expect(anchorOf('o2')).toEqual(note().anchor);
    expect(headingOf('o1')).toBeCloseTo(bearingBetween(after, PANO), 6);
    expect(store.manualHeadings().has('o1')).toBe(false);
    // The stop and the view stay where they were.
    expect(store.draft()!.stops[0].location).toEqual(STOP_LOC);
    expect(setView).not.toHaveBeenCalled();
    expect(panTo).not.toHaveBeenCalled();
    store.undo();
    expect(anchorOf('o1')).toEqual(ANCHOR);
    await settle();

    // A manual heading is left alone by a drag.
    store.markHeadingManual('o1', true);
    await drag(q('[data-overlay-marker="o1"]')!, 60, 0);
    expect(anchorOf('o1').lng).toBeGreaterThan(ANCHOR.lng);
    expect(headingOf('o1')).toBe(40);
  });

  it("draws the camera, wedge and rotation handle only from this stop's fix and imagery report", async () => {
    await start([inWorld(), note()], 'o1');
    expect(q('[data-panorama-position]')).toBeTruthy();
    expect(q('[data-view-wedge]')).toBeTruthy();
    expect(q('[data-footprint]')).toBeTruthy();
    expect(q('[data-rotation-handle]')).toBeTruthy();

    // Footprint and handle belong to the selected in-world overlay only.
    store.select('o2');
    await settle();
    expect(q('[data-footprint]')).toBeNull();
    expect(q('[data-rotation-handle]')).toBeNull();
    store.select('o1');

    // A flat image with no known compass angle: the dot, but no wedge.
    store.setImageryReport({ imageId: 'img-1', cameraType: 'perspective', compassAngle: -1 });
    await settle();
    expect(q('[data-panorama-position]')).toBeTruthy();
    expect(q('[data-view-wedge]')).toBeNull();
    // A report about another image draws no wedge either.
    store.setImageryReport({ imageId: 'img-other', cameraType: 'spherical', compassAngle: 12 });
    await settle();
    expect(q('[data-view-wedge]')).toBeNull();

    // A fix for another panorama is no fix: nothing falls back to stop.location.
    store.setPanoramaPosition({ ...PANO, imageId: 'img-other' });
    await settle();
    expect(q('[data-panorama-position]')).toBeNull();
    expect(q('[data-rotation-handle]')).toBeNull();
    expect(q('[data-handle-unavailable]')).toBeTruthy();
    expect(q('[data-footprint]')).toBeTruthy();
  });

  it('dragging the handle sets the heading toward the drop point, marks it manual, and ignores the stop location', async () => {
    await start([inWorld()], 'o1');
    expect(store.manualHeadings().has('o1')).toBe(false);
    await drag(q('[data-rotation-handle]')!, 50, 50); // screen right-and-down: south-east
    const after = headingOf('o1');
    const a = anchorOf('o1');
    // Down-right on screen from a handle placed at 40 degrees swings the heading clockwise.
    expect(after).toBeGreaterThan(40);
    expect(after).toBeLessThan(180);
    // It is exactly the bearing the handle's new spot makes with the anchor.
    const h = rotationHandleAt(a, after, 6);
    expect(Math.abs(bearingBetween(a, h) - after)).toBeLessThan(0.01);
    expect(distanceBetween(a, h)).toBeCloseTo(6, 0);
    expect(Math.abs(after - bearingBetween(a, STOP_LOC))).toBeGreaterThan(5);
    expect(store.manualHeadings().has('o1')).toBe(true);
    expect(JSON.stringify(store.draft())).not.toMatch(/manual/i);
    // And the way back: deriving through the gate restores the derived heading.
    store.apply((t) => deriveOverlayHeading(t, 'o1', PANO));
    expect(headingOf('o1')).toBeCloseTo(bearingBetween(a, PANO), 6);
  });

  it("moves the stop when its ring is dropped, without moving the map, and follows typed locations", async () => {
    store.load(tour([stop('s1', 1, [note()], { location: STOP_LOC, osmRef: 'way/123' })]));
    store.select('s1');
    fixture = TestBed.createComponent(EditMapPane);
    el = fixture.nativeElement;
    await settle();
    const ring = markerTagged('data-stop-location')!;
    expect(ring.getLatLng()).toMatchObject({ lat: STOP_LOC.lat, lng: STOP_LOC.lng });
    expect(ring.options.draggable).toBe(true);
    expect(ring.options.keyboard).toBe(true);

    const setView = vi.spyOn(leaflet(), 'setView');
    const panTo = vi.spyOn(leaflet(), 'panTo');
    const overlaysBefore = store.draft()!.stops[0].overlays;
    const drop = async (at: { lng: number; lat: number }) => {
      const r = markerTagged('data-stop-location')!;
      r.setLatLng([at.lat, at.lng]);
      r.fire('dragend', { target: r });
      await settle();
    };
    await drop({ lng: -77.31, lat: 38.85 });
    const s = store.draft()!.stops[0];
    expect(s.location).toEqual({ lng: -77.31, lat: 38.85 });
    expect(s.osmRef).toBeNull();
    expect(s.overlays).toEqual(overlaysBefore);
    expect(setView).not.toHaveBeenCalled();
    expect(panTo).not.toHaveBeenCalled();
    store.undo();
    expect(store.draft()!.stops[0].location).toEqual(STOP_LOC);
    expect(store.draft()!.stops[0].osmRef).toBe('way/123');
    await settle();
    panTo.mockClear();

    // Past the antimeridian, the drop lands at the wrapped longitude.
    await drop({ lng: 190, lat: 38.85 });
    expect(store.draft()!.stops[0].location).toEqual({ lng: -170, lat: 38.85 });
    expect(panTo).not.toHaveBeenCalled();

    // A typed location moves the ring and pans to it.
    store.apply((t) => setStopLocation(t, 's1', -77.31, 38.85));
    await settle();
    expect(markerTagged('data-stop-location')!.getLatLng()).toMatchObject({ lat: 38.85, lng: -77.31 });
    expect(panTo).toHaveBeenCalledTimes(1);
    expect(panTo.mock.calls[0][0]).toEqual([38.85, -77.31]);
  });

  it('publishes where the map is looking, keeps the view for a stop added there, and re-centres on a stop out of view', async () => {
    const far = { lng: -76.9, lat: 39.1 };
    store.load(tour([
      stop('s1', 1, [note()], { location: STOP_LOC }),
      stop('s2', 2, [], { location: far }),
    ]));
    store.setPanoramaPosition(PANO);
    store.select('s1');
    fixture = TestBed.createComponent(EditMapPane);
    el = fixture.nativeElement;
    await settle();
    // Placed on the panorama position, since this stop has one.
    expect(store.mapCenter()!.lng).toBeCloseTo(PANO.lng, 6);
    expect(store.mapCenter()!.lat).toBeCloseTo(PANO.lat, 6);
    giveSize();
    leaflet().setView([38.9, -77.2], 19, { animate: false }); // the author pans away
    const looking = store.mapCenter()!;
    const c = leaflet().getCenter();
    expect(looking).toEqual({ lng: c.lng, lat: c.lat });

    // As OutlinePane does: add at the map centre, then select it. The new
    // stop copies s1's panorama, so PANO (far from here) is its fix too.
    const setView = vi.spyOn(leaflet(), 'setView');
    store.apply((t) => addStop(t, 'New stop', store.mapCenter()));
    const added = store.draft()!.stops.find((s) => s.id !== 's1' && s.id !== 's2')!;
    store.select(added.id);
    await settle();
    expect(added.location).toEqual(looking);
    expect(setView).not.toHaveBeenCalled();
    expect(store.mapCenter()).toEqual(looking);

    store.select('s2');
    await settle();
    expect(setView).toHaveBeenCalledTimes(1);
    expect(setView.mock.calls[0][0]).toEqual([far.lat, far.lng]);
    expect(store.mapCenter()).toEqual(far);
  });
});
