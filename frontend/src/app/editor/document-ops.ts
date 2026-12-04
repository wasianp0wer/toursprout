/**
 * Pure transforms over a tour document.
 *
 * Every function here returns a new document and never mutates its input. The
 * undo stack holds references to previous documents, so an in-place change
 * would rewrite history as well as the present.
 *
 * These exist as free functions rather than methods on the store so the
 * editor's whole logic can be tested without Angular, a map, or a browser —
 * which matters here more than usual, because no browser runs in this
 * project's development environment at all.
 */
import { bearingBetween, type LngLatLike } from '../core/geo';
import type { OmekaFile, OmekaItem, OmekaSite } from '../core/tools-api';
import { knownCompassAngle } from '../core/mapillary-search';
import {
  LAYOUT_NAMES, OVERRIDABLE, PRESET_NAMES, TYPE_PAIRINGS, TYPE_SCALES, presetPairing,
  type LayoutName, type PresetName, type Theme, type ThemeOverrides, type TypePairing, type TypeScale,
} from '../core/theme';
import type {
  Credit, Display, InWorldDisplay, Overlay, OverlayKind, Stop, Tour,
} from '../core/tour.models';

export type DisplayMode = Display['mode'];

/**
 * Mirrors DISPLAY_MODES_BY_KIND in backend/app/models.py. A rejection is a
 * renderer limitation, not a limit of the model. The backend validates the
 * same table; a test asserts the two agree, so this copy cannot drift silently.
 */
export const DISPLAY_MODES_BY_KIND: Readonly<Record<OverlayKind, readonly DisplayMode[]>> = {
  text: ['marker'],
  image: ['marker', 'inWorld'],
  audio: ['marker', 'ambient'],
};

export function legalModesFor(kind: OverlayKind): readonly DisplayMode[] {
  return DISPLAY_MODES_BY_KIND[kind];
}

/**
 * What a new stop's text says until the author writes their own. The backend
 * skeleton uses the same words. The viewer shows the summary.
 */
export const PLACEHOLDER_SUMMARY = 'Describe this place.';

export class LastStopError extends Error {
  constructor() {
    // Tour.stops has min_length=1. Producing an empty tour would make the
    // draft unsaveable, which is a worse failure than refusing the delete.
    super('a tour must have at least one stop');
    this.name = 'LastStopError';
  }
}

export function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'untitled';
}

/** Append a numeric suffix until the id is free. Ids are stable once set. */
export function uniqueId(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base}-${n}`;
    if (!used.has(candidate)) return candidate;
  }
}

function allIds(tour: Tour): string[] {
  return [
    ...tour.stops.map((s) => s.id),
    ...tour.stops.flatMap((s) => s.overlays.map((o) => o.id)),
  ];
}

export function renumberStops(stops: Stop[]): Stop[] {
  return stops.map((s, i) => ({ ...s, order: i + 1 }));
}

/**
 * The stops in `order` sequence (what the outline shows), as a new array. A
 * loaded document need not list its stops in order, so anything that renumbers
 * must sort first or renumberStops would impose the array's order instead.
 */
function inOrder(stops: readonly Stop[]): Stop[] {
  return [...stops].sort((a, b) => a.order - b.order);
}

export function addStop(tour: Tour, title: string, at?: { lng: number; lat: number } | null): Tour {
  const id = uniqueId(slugify(title), allIds(tour));
  const ordered = inOrder(tour.stops);
  const last = ordered[ordered.length - 1];
  const stop: Stop = {
    id, order: tour.stops.length + 1, title,
    summary: PLACEHOLDER_SUMMARY,
    // Start where the author is looking (`at`, the map's centre) when known.
    // Otherwise where the previous stop is: an author adds the next stop near
    // the last one far more often than at the origin, and (0, 0) is in the ocean.
    location: at ? { lng: at.lng, lat: at.lat } : last ? { ...last.location } : { lng: 0, lat: 0 },
    osmRef: null,
    panorama: last
      ? { ...last.panorama }
      : { provider: 'mapillary', imageId: '0', bearing: 0, cachedMediaId: null },
    overlays: [],
  };
  return { ...tour, stops: renumberStops([...ordered, stop]) };
}

export function deleteStop(tour: Tour, stopId: string): Tour {
  const remaining = inOrder(tour.stops).filter((s) => s.id !== stopId);
  if (remaining.length === 0) throw new LastStopError();
  return { ...tour, stops: renumberStops(remaining) };
}

export function moveStop(tour: Tour, stopId: string, delta: number): Tour {
  // Move within `order` sequence, not array position (see inOrder).
  const stops = inOrder(tour.stops);
  const from = stops.findIndex((s) => s.id === stopId);
  if (from < 0) return tour;
  const to = from + delta;
  if (to < 0 || to >= stops.length) return tour; // clamp, do not throw
  const [moved] = stops.splice(from, 1);
  stops.splice(to, 0, moved);
  return { ...tour, stops: renumberStops(stops) };
}

export function defaultCreditFor(tour: Tour): Credit {
  return {
    type: 'original',
    creator: tour.defaults?.creator?.trim() || 'Unknown',
    license: tour.defaults?.license?.trim() || 'All rights reserved',
  };
}

export function addTextOverlay(
  tour: Tour, stopId: string, title: string,
  supplied?: { creator: string; license: string },
): Tour {
  const stop = tour.stops.find((s) => s.id === stopId);
  if (!stop) return tour;
  // Same invariant as addMediaOverlay: the author's own writing is never
  // credited to "Unknown". No defaults and no answer: refuse, same reference.
  const base = withDefaults(tour, supplied);
  if (!base) return tour;
  const id = uniqueId(slugify(title), allIds(base));
  const overlay: Overlay = {
    id, kind: 'text',
    anchor: { type: 'geo', lng: stop.location.lng, lat: stop.location.lat, altitudeM: 2 },
    display: { mode: 'marker', icon: 'note' },
    title,
    // Placeholder rather than empty: a text overlay needs a non-blank body to
    // validate, and an invalid draft cannot be saved.
    body: 'Write something about this.',
    mediaId: null,
    credit: defaultCreditFor(base),
  };
  return mapStop(base, stopId, (s) => ({ ...s, overlays: [...s.overlays, overlay] }));
}

export function deleteOverlay(tour: Tour, overlayId: string): Tour {
  return {
    ...tour,
    stops: tour.stops.map((s) => ({
      ...s, overlays: s.overlays.filter((o) => o.id !== overlayId),
    })),
  };
}

export function updateOverlay(
  tour: Tour, overlayId: string, patch: Partial<Overlay>,
): Tour {
  // `id` is deliberately not patchable: the document references overlays by
  // id, and a renaming author does not expect their links to move. Copy and
  // delete rather than destructure-and-discard, which trips noUnusedLocals.
  const safe: Partial<Overlay> = { ...patch };
  delete (safe as { id?: string }).id;
  return {
    ...tour,
    stops: tour.stops.map((s) => ({
      ...s,
      overlays: s.overlays.map((o) => (o.id === overlayId ? { ...o, ...safe } : o)),
    })),
  };
}

export function setOverlayKind(tour: Tour, overlayId: string, kind: OverlayKind): Tour {
  return {
    ...tour,
    stops: tour.stops.map((s) => ({
      ...s,
      overlays: s.overlays.map((o) => {
        if (o.id !== overlayId) return o;
        const legal = legalModesFor(kind);
        const display = legal.includes(o.display.mode)
          ? o.display
          : defaultDisplayFor(kind, o);
        return { ...o, kind, display };
      }),
    })),
  };
}

function defaultDisplayFor(kind: OverlayKind, previous: Overlay): Display {
  const icon = kind === 'image' ? 'photo' : kind === 'audio' ? 'audio' : 'note';
  if (legalModesFor(kind).includes('marker')) return { mode: 'marker', icon };
  // Unreachable today — every kind can be a marker — but the table is the
  // authority, not this assumption, so fall back to the kind's first legal mode.
  return previous.display;
}

function mapStop(tour: Tour, stopId: string, fn: (s: Stop) => Stop): Tour {
  return { ...tour, stops: tour.stops.map((s) => (s.id === stopId ? fn(s) : s)) };
}

/**
 * The compass direction an in-world overlay's face must look to meet the
 * panorama that views it.
 *
 * Derived, never typed. Every hand-authored bearing in this project's history
 * was wrong, one by 138 degrees, which put the subject behind the viewer.
 */
export function deriveHeading(anchor: LngLatLike, panorama: LngLatLike): number {
  const bearing = bearingBetween(anchor, panorama);
  return ((bearing % 360) + 360) % 360;
}

function mapOverlay(tour: Tour, overlayId: string, fn: (o: Overlay) => Overlay): Tour {
  return {
    ...tour,
    stops: tour.stops.map((s) => ({
      ...s, overlays: s.overlays.map((o) => (o.id === overlayId ? fn(o) : o)),
    })),
  };
}

function findOverlay(tour: Tour, overlayId: string): { stop: Stop; overlay: Overlay } | null {
  for (const stop of tour.stops) {
    const overlay = stop.overlays.find((o) => o.id === overlayId);
    if (overlay) return { stop, overlay };
  }
  return null;
}

/**
 * A reported panorama position, keyed to WHICH panorama it belongs to. The
 * panorama pane can lag a selection change; an unkeyed position would then
 * silently be the previous panorama's, and a heading derived from it points
 * the photograph the wrong way.
 */
export interface PanoramaFix extends LngLatLike {
  imageId: string;
}

/** A search candidate: a fix plus the direction the camera faced, if known. */
export interface PanoramaChoice extends PanoramaFix {
  compassAngle?: number | null;
}

/**
 * The fix, but only if it belongs to this stop's panorama. Null otherwise.
 * This is the single gate every derivation passes through.
 */
export function panoramaFixForStop(stop: Stop | null, fix: PanoramaFix | null): PanoramaFix | null {
  if (!stop || !fix) return null;
  return fix.imageId === stop.panorama.imageId ? fix : null;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Patch an overlay's geo anchor (lng, lat, altitudeM). Returns the tour
 * unchanged (same reference) if any supplied value is non-finite or out of
 * range (|lng| <= 180, |lat| <= 90).
 */
export function setOverlayAnchor(
  tour: Tour, overlayId: string, patch: Partial<Omit<Overlay['anchor'], 'type'>>,
): Tour {
  if (!findOverlay(tour, overlayId)) return tour;
  for (const [k, v] of Object.entries(patch)) {
    if (!isNum(v)) return tour;
    if (k === 'lng' && Math.abs(v) > 180) return tour;
    if (k === 'lat' && Math.abs(v) > 90) return tour;
  }
  return mapOverlay(tour, overlayId, (o) => ({ ...o, anchor: { ...o.anchor, ...patch } }));
}

/**
 * Move an overlay's anchor and keep its derived heading true. A derived
 * heading is a function of the anchor (the bearing to the camera), so after a
 * move it is re-derived — unless the author set it by hand (`manual`) or no
 * fix for THIS stop's panorama is available, in which case it is left alone.
 * One document, so one undo step.
 */
export function setOverlayAnchorKeepingHeading(
  tour: Tour, overlayId: string, patch: Partial<Omit<Overlay['anchor'], 'type'>>,
  fix: PanoramaFix | null, manual: ReadonlySet<string>,
): Tour {
  const moved = setOverlayAnchor(tour, overlayId, patch);
  if (moved === tour || manual.has(overlayId)) return moved;
  const found = findOverlay(moved, overlayId);
  if (!found || found.overlay.display.mode !== 'inWorld') return moved;
  return deriveOverlayHeading(moved, overlayId, fix);
}

/**
 * Patch the numeric fields of an inWorld display. A no-op (same reference)
 * for any other mode, for non-finite values, and for non-positive sizes.
 * Opacity is clamped to [0, 1]; heading is normalised into [0, 360).
 */
export function setInWorldField(
  tour: Tour, overlayId: string,
  patch: Partial<Pick<InWorldDisplay, 'headingDeg' | 'widthM' | 'heightM' | 'opacity'>>,
): Tour {
  const found = findOverlay(tour, overlayId);
  if (!found || found.overlay.display.mode !== 'inWorld') return tour;
  const clean: typeof patch = {};
  for (const [k, v] of Object.entries(patch) as [keyof typeof patch, number][]) {
    if (!isNum(v)) return tour;
    if ((k === 'widthM' || k === 'heightM') && v <= 0) return tour;
    clean[k] = k === 'opacity' ? Math.min(1, Math.max(0, v))
      : k === 'headingDeg' ? ((v % 360) + 360) % 360 : v;
  }
  return mapOverlay(tour, overlayId, (o) =>
    o.display.mode === 'inWorld' ? { ...o, display: { ...o.display, ...clean } } : o);
}

/**
 * Switch an overlay to another display mode. Returns the tour unchanged (same
 * reference) for a mode illegal for the kind, or the mode it already has.
 *
 * Switching TO inWorld is also refused unless `fix` is a position for THIS
 * stop's panorama: `headingDeg` is a required number with no neutral "unset",
 * so the only honest alternative to a derived heading is no switch at all.
 * The stop's own location is never a substitute: the panorama stands where
 * the camera car drove, tens of metres from the building, and that swings a
 * bearing by up to 178 degrees.
 */
export function setOverlayMode(
  tour: Tour, overlayId: string, mode: DisplayMode, fix: PanoramaFix | null,
): Tour {
  const found = findOverlay(tour, overlayId);
  if (!found) return tour;
  const { stop, overlay } = found;
  if (!legalModesFor(overlay.kind).includes(mode) || overlay.display.mode === mode) return tour;
  if (mode === 'marker') {
    const icon = overlay.kind === 'image' ? 'photo' : overlay.kind === 'audio' ? 'audio' : 'note';
    return mapOverlay(tour, overlayId, (o) => ({ ...o, display: { mode, icon } }));
  }
  if (mode === 'ambient') {
    return mapOverlay(tour, overlayId, (o) => ({ ...o, display: { mode, autoplay: false } }));
  }
  const usable = panoramaFixForStop(stop, fix);
  if (!usable) return tour;
  const headingDeg = deriveHeading(overlay.anchor, usable);
  return mapOverlay(tour, overlayId, (o) => ({
    ...o, display: { mode, opacity: 0.8, headingDeg, widthM: 4, heightM: 3 },
  }));
}

/**
 * Re-derive an inWorld overlay's heading from the real position of ITS
 * stop's panorama. Same reference back when the fix is missing or belongs to
 * another panorama: never guess, never fall back to stop.location.
 */
export function deriveOverlayHeading(
  tour: Tour, overlayId: string, fix: PanoramaFix | null,
): Tour {
  const found = findOverlay(tour, overlayId);
  if (!found) return tour;
  const usable = panoramaFixForStop(found.stop, fix);
  if (!usable) return tour;
  return setInWorldField(tour, overlayId, {
    headingDeg: deriveHeading(found.overlay.anchor, usable),
  });
}

/**
 * Set an inWorld overlay's heading by hand (the map's rotation handle).
 *
 * A deliberate manual override, but it passes through the same gate as
 * derivation: refused (same reference) unless `fix` is the position of THIS
 * stop's panorama. The value itself comes from the author's drag, never from
 * stop.location. Gating it means a manual heading always has a way back
 * (deriveOverlayHeading needs the same fix) and is only ever set while the
 * author can see where the camera really stood.
 */
export function setOverlayHeadingManual(
  tour: Tour, overlayId: string, headingDeg: number, fix: PanoramaFix | null,
): Tour {
  const found = findOverlay(tour, overlayId);
  if (!found || !panoramaFixForStop(found.stop, fix)) return tour;
  return setInWorldField(tour, overlayId, { headingDeg });
}

// Mirror ALLOWED_TYPES in backend/app/media_store.py; a backend test reads
// these two lines and fails if the sets drift.
const IMAGE_EXTS = ['.jpg', '.png', '.webp'];
const AUDIO_EXTS = ['.wav', '.m4a', '.mp3', '.ogg', '.webm'];

/**
 * What may be in a dropped folder on the welcome screen: the *import*
 * allowlist, not the upload one. The two differ, deliberately — import
 * (`bundle.MEDIA_EXTENSIONS`) accepts `.jpeg`, while the upload table above
 * has no `.jpeg` row because `store_media` names the file itself and picks
 * one extension per sniffed type. Derived from the two lists rather than
 * written out a third time so the drop filter cannot drift from the kinds
 * the editor understands; a backend test ties it to the import allowlist.
 */
export const DROPPABLE_MEDIA_EXTS = [...IMAGE_EXTS, '.jpeg', ...AUDIO_EXTS];

/**
 * What kind of media a stored id is. The backend picks the extension by
 * sniffing the bytes (see ALLOWED_TYPES in backend/app/media_store.py), so the
 * extension is the server's verdict, not the author's claim. Null when the
 * extension is not one the server stores.
 */
export function mediaKindOf(mediaId: string): 'image' | 'audio' | null {
  const dot = mediaId.lastIndexOf('.');
  const ext = dot < 0 ? '' : mediaId.slice(dot).toLowerCase();
  if (IMAGE_EXTS.includes(ext)) return 'image';
  if (AUDIO_EXTS.includes(ext)) return 'audio';
  return null;
}

/**
 * Kinds an author may switch this overlay to. Image and audio need media
 * (the backend rejects them without a mediaId), and media now comes from
 * upload, so an attached mediaId offers the kind its stored type allows. A
 * stored type we do not recognise offers both rather than strand the author.
 * The overlay's current kind always stays listed so the selector can show it.
 */
export function legalKindsFor(overlay: Overlay): OverlayKind[] {
  const kinds: OverlayKind[] = ['text'];
  if (overlay.mediaId) {
    const media = mediaKindOf(overlay.mediaId);
    if (media) kinds.push(media); else kinds.push('image', 'audio');
  }
  if (!kinds.includes(overlay.kind)) kinds.push(overlay.kind);
  return kinds;
}

/** True when the tour carries a usable creator AND licence. */
export function hasDefaults(tour: Tour): boolean {
  return !!tour.defaults?.creator?.trim() && !!tour.defaults?.license?.trim();
}

/** The one rule for an answer to the creator/licence prompt. */
export function defaultsAnswerValid(creator: string, license: string): boolean {
  return !!creator.trim() && !!license.trim();
}

/** The tour with usable defaults: itself, or with `supplied` written on; null if neither. */
function withDefaults(tour: Tour, supplied?: { creator: string; license: string }): Tour | null {
  if (hasDefaults(tour)) return tour;
  if (!supplied) return null;
  const out = setTourDefaults(tour, supplied.creator, supplied.license);
  return hasDefaults(out) ? out : null;
}

/** Write the tour's default creator and licence. Same reference for a blank. */
export function setTourDefaults(tour: Tour, creator: string, license: string): Tour {
  const c = creator.trim();
  const l = license.trim();
  if (!c || !l) return tour;
  return { ...tour, defaults: { creator: c, license: l } };
}

/**
 * Add an image or audio overlay for media that is ALREADY uploaded: callers
 * upload first and call this only with the server's `mediaId`, so a refused
 * upload never reaches the document.
 *
 * Credit comes from the tour's defaults. If the tour has none, `supplied`
 * (the author's answer to the one-time prompt) is written onto the tour in
 * the same document as the overlay, so it is one undo step. With neither, the
 * tour is returned unchanged (same reference): a silent `Unknown` credit on
 * the author's own work is exactly what this refuses to do. The media's
 * stored type must match `kind`, and the stop must exist. No heading is
 * produced: the display is a marker.
 */
export function addMediaOverlay(
  tour: Tour, stopId: string, kind: 'image' | 'audio', mediaId: string, title: string,
  supplied?: { creator: string; license: string },
  credit?: Credit,
  body?: string | null,
): Tour {
  const stop = tour.stops.find((s) => s.id === stopId);
  if (!stop || mediaKindOf(mediaId) !== kind) return tour;
  // A credit given by the caller already names who made the work, so the
  // tour's defaults are not needed for it.
  const base = credit ? tour : withDefaults(tour, supplied);
  if (!base) return tour;
  const text = title.trim() || (kind === 'image' ? 'New image' : 'New audio');
  const overlay: Overlay = {
    id: uniqueId(slugify(text), allIds(base)), kind,
    anchor: { type: 'geo', lng: stop.location.lng, lat: stop.location.lat, altitudeM: 2 },
    display: { mode: 'marker', icon: kind === 'image' ? 'photo' : 'audio' },
    title: text, body: body?.trim() || null, mediaId,
    credit: credit ?? defaultCreditFor(base),
  };
  return mapStop(base, stopId, (s) => ({ ...s, overlays: [...s.overlays, overlay] }));
}

/**
 * The credit for a file imported from an Omeka site. Omeka's own statement of
 * rights wins (file, then item); the author's typed licence is used only when
 * Omeka states none, and with none at all this is null: nothing is invented.
 */
export function omekaCredit(
  site: OmekaSite, item: OmekaItem, file: OmekaFile, authorLicense?: string,
): Credit | null {
  const license = file.rights?.trim() || item.rights?.trim() || authorLicense?.trim() || '';
  if (!license) return null;
  const base = site.base.trim().replace(/\/+$/, '');
  return {
    type: 'sourced',
    source: site.title.trim() || new URL(site.base).host,
    url: `${base}/items/show/${item.itemId}`,
    license,
    creator: file.creator?.trim() || item.creator?.trim() || null,
  };
}

/** Overlay title (file, item, then filename) and body (the item's description). */
export function omekaOverlayText(
  item: OmekaItem, file: OmekaFile,
): { title: string; body: string | null } {
  return {
    title: file.title?.trim() || item.title?.trim() || file.filename,
    body: item.description?.trim() || null,
  };
}

/**
 * Point an image or audio overlay at a different, already-uploaded file.
 * Only `mediaId` changes: the title and credit are deliberately kept (that
 * is the author's decision, and they can edit either afterwards), as are the
 * body, anchor and display. The old file is left on the server as an orphan.
 *
 * Refused (same reference) for a missing overlay, a text overlay, media of
 * the other kind, or the file it already has.
 */
export function replaceOverlayMedia(tour: Tour, overlayId: string, mediaId: string): Tour {
  const found = tour.stops.flatMap((s) => s.overlays).find((o) => o.id === overlayId);
  if (!found || found.kind === 'text') return tour;
  if (mediaKindOf(mediaId) !== found.kind || found.mediaId === mediaId) return tour;
  return updateOverlay(tour, overlayId, { mediaId });
}

/** The credit's human-facing text: creator for original, source for sourced. */
export function creditText(credit: Credit): string {
  return credit.type === 'original' ? credit.creator : credit.source;
}

export function setCreditText(tour: Tour, overlayId: string, text: string): Tour {
  return mapOverlay(tour, overlayId, (o) => ({
    ...o,
    credit: o.credit.type === 'original'
      ? { ...o.credit, creator: text }
      : { ...o.credit, source: text },
  }));
}

/** Rename the tour. The tour's id is fixed when it is created and is not touched. */
export function setTourTitle(tour: Tour, title: string): Tour {
  return { ...tour, title };
}

export function setTourDescription(tour: Tour, description: string): Tour {
  return { ...tour, description };
}

/** The stop's text: what the viewer's stop panel shows. */
export function setStopSummary(tour: Tour, stopId: string, summary: string): Tour {
  return mapStop(tour, stopId, (s) => ({ ...s, summary }));
}

export function setStopTitle(tour: Tour, stopId: string, title: string): Tour {
  return mapStop(tour, stopId, (s) => ({ ...s, title }));
}

/**
 * Move a stop. `osmRef` is set only when given (a place picked from the OSM
 * search); undefined leaves it alone. Same reference for a bad coordinate.
 */
export function setStopLocation(
  tour: Tour, stopId: string, lng: number, lat: number, osmRef?: string | null,
): Tour {
  if (!tour.stops.some((s) => s.id === stopId)) return tour;
  if (!isNum(lng) || !isNum(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90) return tour;
  return mapStop(tour, stopId, (s) => ({
    ...s, location: { lng, lat }, ...(osmRef === undefined ? {} : { osmRef }),
  }));
}

/**
 * Choose a panorama for a stop from a search candidate. Returns the new tour
 * AND the fix to publish, both built from this one `candidate`, so the
 * position can never belong to a different image than the id written.
 * The stop's own location is never consulted: a candidate's lng/lat is where
 * the camera stood. Null (nothing to change or publish) for an unknown stop,
 * a blank id or an unusable position.
 *
 * The replaced panorama's cached file is dropped (it renders the old image)
 * and its bearing is reset (it was set for the old image).
 */
export function selectPanorama(
  tour: Tour, stopId: string, candidate: PanoramaChoice,
): { tour: Tour; fix: PanoramaFix } | null {
  const { imageId, lng, lat } = candidate;
  if (!tour.stops.some((s) => s.id === stopId)) return null;
  if (typeof imageId !== 'string' || !imageId.trim()) return null;
  if (!isNum(lng) || !isNum(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90) return null;
  // knownCompassAngle, not a finite-number check: Mapillary's "unknown" is the
  // sentinel -1, which normalises to a confident 359 if it is read as data.
  const bearing = knownCompassAngle(candidate.compassAngle) ?? 0;
  const next = mapStop(tour, stopId, (s) => ({
    // bearing and cachedMediaId belonged to the image being replaced. The new
    // view starts where the camera faced, or north when that is unknown —
    // Panorama.bearing is non-nullable, so 0 is all "unknown" can be, and the
    // two are indistinguishable here by design. What tells the author the
    // direction is unknown is the edit map's wedge, which is drawn from the
    // viewer's report of the loaded image rather than from this number.
    ...s, panorama: { ...s.panorama, imageId, cachedMediaId: null, bearing },
  }));
  return { tour: next, fix: { imageId, lng, lat } };
}

/** `null` removes the key: the stored tour has no icon, not an icon of null. */
export function setTourIcon(tour: Tour, mediaId: string | null): Tour {
  if (mediaId === null) {
    const { icon: _gone, ...rest } = tour;
    return rest;
  }
  return { ...tour, icon: mediaId };
}

// The theme ops. A tour with no theme is Nocturne with nothing set, so each op
// starts from that and writes a whole theme object back: the stored shape is
// the pydantic one, whose absent fields mean the defaults.
// A function, not a shared object: a tour's overrides must never be the same
// object as another tour's, or one write would change the default app-wide.
const defaultTheme = (): Theme => ({
  preset: 'nocturne', typePairing: 'georgia', typeScale: 'comfortable',
  layout: 'widePanel', overrides: {},
});

/** Matches the backend's HexColor, which is the whole defence against CSS injection. */
const OVERRIDE_HEX = /^#[0-9a-fA-F]{6}$/;

function themeOf(tour: Tour): Theme {
  return tour.theme ?? defaultTheme();
}

function withTheme(tour: Tour, theme: Theme): Tour {
  return { ...tour, theme };
}

/**
 * Pick a preset. The author's colour overrides are cleared, because they were
 * written against the old palette and an override left behind would hide the
 * new one, and the type pairing becomes the preset's own, as the approved
 * mockup did: choosing a theme resets what it governs. Scale and layout are
 * not part of a preset and stay. Choosing the preset already in force does
 * nothing, so it cannot cost the author their overrides or their pairing.
 *
 * Every op below compares against `themeOf(tour)`, the defaulted theme, so a
 * tour with no stored theme (every existing one) still gets the same-reference
 * answer for a change that did not happen. Comparing `tour.theme` would skip
 * the guard there, and the store would record an undo step and an autosave.
 */
export function setThemePreset(tour: Tour, preset: PresetName): Tour {
  if (!PRESET_NAMES.includes(preset)) return tour;
  const theme = themeOf(tour);
  if (theme.preset === preset) return tour;
  return withTheme(tour, { ...theme, preset, typePairing: presetPairing(preset), overrides: {} });
}

/** An invalid hex is refused (same reference), never thrown: it comes from a text field. */
export function setThemeOverride(tour: Tour, token: keyof ThemeOverrides, hex: string): Tour {
  // A cast could name `error`, which resolveTheme ignores and pydantic may reject.
  if (!OVERRIDABLE.includes(token)) return tour;
  if (!OVERRIDE_HEX.test(hex)) return tour;
  const value = hex.toLowerCase();
  const theme = themeOf(tour);
  if (theme.overrides?.[token] === value) return tour;
  return withTheme(tour, { ...theme, overrides: { ...theme.overrides, [token]: value } });
}

export function clearThemeOverride(tour: Tour, token: keyof ThemeOverrides): Tour {
  const theme = themeOf(tour);
  // The backend sends null for every override left alone: null is "not set".
  if (theme.overrides?.[token] == null) return tour;
  const { [token]: _gone, ...rest } = theme.overrides;
  return withTheme(tour, { ...theme, overrides: rest });
}

export function clearThemeOverrides(tour: Tour): Tour {
  const theme = themeOf(tour);
  if (Object.values(theme.overrides ?? {}).every((v) => v == null)) return tour;
  return withTheme(tour, { ...theme, overrides: {} });
}

export function setTypePairing(tour: Tour, pairing: TypePairing): Tour {
  const theme = themeOf(tour);
  if (!TYPE_PAIRINGS.includes(pairing) || theme.typePairing === pairing) return tour;
  return withTheme(tour, { ...theme, typePairing: pairing });
}

export function setTypeScale(tour: Tour, scale: TypeScale): Tour {
  const theme = themeOf(tour);
  if (!TYPE_SCALES.includes(scale) || theme.typeScale === scale) return tour;
  return withTheme(tour, { ...theme, typeScale: scale });
}

export function setTourLayout(tour: Tour, layout: LayoutName): Tour {
  const theme = themeOf(tour);
  if (!LAYOUT_NAMES.includes(layout) || theme.layout === layout) return tour;
  return withTheme(tour, { ...theme, layout });
}
