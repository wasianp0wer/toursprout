import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { OutlinePane } from './outline-pane';
import { EditorStore } from './editor-store';
import { SessionApi } from '../core/session-api';
import { ToolsApi } from '../core/tools-api';
import { OmekaPanel } from './omeka-panel';
import { overlay, stop, tour } from './test-builders';
import { installRecording, uninstallRecording } from './recording-fakes';

describe('OutlinePane', () => {
  let store: EditorStore;
  let el: HTMLElement;
  let fixture: ReturnType<typeof TestBed.createComponent<OutlinePane>>;
  let upload: ReturnType<typeof vi.fn>;

  const q = (sel: string) => el.querySelector(sel) as HTMLElement | null;
  const btn = (sel: string) => q(sel) as HTMLButtonElement;
  const click = (sel: string) => { btn(sel).click(); fixture.detectChanges(); };
  const refresh = () => fixture.detectChanges();
  const overlaysOf = (id: string) => store.draft()!.stops.find((s) => s.id === id)!.overlays;
  const settle = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 5)); refresh(); };
  const file = (name: string) => new File([new Uint8Array([1])], name);
  const choose = async (sel: string, f: File) => {
    const input = q(sel) as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [f], configurable: true });
    input.dispatchEvent(new Event('change'));
    await settle();
  };
  const fill = (creator: string, license: string) => {
    const c = q('[data-defaults-creator]') as HTMLInputElement;
    const l = q('[data-defaults-license]') as HTMLInputElement;
    c.value = creator; c.dispatchEvent(new Event('input'));
    l.value = license; l.dispatchEvent(new Event('input'));
    refresh();
  };

  beforeEach(() => {
    upload = vi.fn();
    TestBed.configureTestingModule({
      imports: [OutlinePane],
      providers: [
        { provide: SessionApi, useValue: { uploadMedia: upload } },
        { provide: ToolsApi, useValue: { omekaSearch: vi.fn(), omekaFiles: vi.fn(), omekaImport: vi.fn() } },
      ],
    });
    store = TestBed.inject(EditorStore);
    store.load(tour([stop('a', 1), stop('b', 2, [overlay('o1', { title: 'Note one' })])]));
    fixture = TestBed.createComponent(OutlinePane);
    el = fixture.nativeElement;
    refresh();
  });

  afterEach(() => uninstallRecording());

  it('lists stops in order with their overlays, and clicking selects a stop or an overlay', () => {
    // Deliberately out of array order: the outline must follow `order`.
    store.load(tour([stop('b', 2, [overlay('o1', { title: 'Note one' })]), stop('a', 1)]));
    refresh();
    const ids = Array.from(el.querySelectorAll('[data-stop]')).map((n) => n.getAttribute('data-stop'));
    expect(ids).toEqual(['a', 'b']);
    expect(q('[data-overlay="o1"]')?.textContent).toContain('Note one');
    click('[data-stop="a"] [data-select]');
    expect(store.selectedId()).toBe('a');
    click('[data-overlay="o1"] [data-select]');
    expect(store.selectedId()).toBe('o1');
  });

  it('adds a stop where the map is looking and a text overlay to the current stop, selecting each', () => {
    expect(btn('[data-add-overlay]').disabled).toBe(true);
    expect(btn('[data-add-image]').disabled).toBe(true);
    expect(btn('[data-record]').disabled).toBe(true);

    store.setMapCenter({ lng: -77.3, lat: 38.8 });
    click('[data-add-stop]');
    expect(store.draft()!.stops.length).toBe(3);
    expect(store.selectedStop()).toMatchObject({ order: 3, location: { lng: -77.3, lat: 38.8 } });

    const stopId = store.selectedId()!;
    expect(btn('[data-add-overlay]').disabled).toBe(false);
    click('[data-add-overlay]');
    const [o] = overlaysOf(stopId);
    expect(o.kind).toBe('text');
    expect(store.selectedId()).toBe(o.id);
  });

  it('Edit acts on the selection: move, delete, and the refusal to delete the last stop is shown', () => {
    expect(btn('[data-menu="edit"]').disabled).toBe(true);
    store.select('o1'); refresh();
    expect(btn('[data-menu="edit"]').disabled).toBe(false);
    expect(btn('[data-move-up]').disabled).toBe(true);
    click('[data-delete]');
    expect(overlaysOf('b').length).toBe(0);

    store.select('b'); refresh();
    click('[data-move-up]');
    expect(store.draft()!.stops.find((s) => s.id === 'b')!.order).toBe(1);
    click('[data-move-down]');
    expect(store.draft()!.stops.find((s) => s.id === 'b')!.order).toBe(2);
    click('[data-delete]');
    expect(store.draft()!.stops.map((s) => s.id)).toEqual(['a']);

    store.select('a'); refresh();
    click('[data-delete]');
    expect(store.draft()!.stops.length).toBe(1);
    expect(q('[data-outline-error]')?.textContent).toBe(store.lastError());
  });

  it('uploads a chosen file first, then creates the matching media overlay and selects it', async () => {
    store.select('a'); refresh();
    let resolve!: (id: string) => void;
    upload.mockReturnValue(new Promise<string>((r) => { resolve = r; }));
    const before = store.draft();
    const done = choose('[data-file-image]', file('pic.jpg'));
    expect(store.draft()).toBe(before);
    resolve('pic-abc123.jpg');
    await done;
    expect(upload).toHaveBeenCalledTimes(1);
    const [img] = overlaysOf('a');
    expect(img).toMatchObject({ kind: 'image', mediaId: 'pic-abc123.jpg', credit: { creator: 'M. Harrington' } });
    expect(store.selectedId()).toBe(img.id);
    expect(store.dirty()).toBe(true);

    store.select('a'); refresh();
    upload.mockResolvedValue('talk-abc123.mp3');
    await choose('[data-file-audio]', file('talk.mp3'));
    expect(overlaysOf('a')[1]).toMatchObject({ kind: 'audio', mediaId: 'talk-abc123.mp3' });
  });

  it('a refused upload or a file of the wrong kind leaves the document untouched and says why', async () => {
    store.select('a'); refresh();
    const before = store.draft();
    upload.mockRejectedValue(new Error('that file type is not allowed'));
    await choose('[data-file-image]', file('a.exe'));
    expect(store.draft()).toBe(before);
    expect(store.dirty()).toBe(false);
    expect(store.canUndo()).toBe(false);
    expect(q('[data-outline-error]')?.textContent).toContain('that file type is not allowed');

    upload.mockResolvedValue('talk-abc123.mp3');
    await choose('[data-file-image]', file('talk.mp3'));
    expect(store.draft()).toBe(before);
    expect(q('[data-outline-error]')?.textContent?.length).toBeGreaterThan(0);
  });

  it('with no tour defaults, asks for creator and licence once before adding, and writes them with the overlay', async () => {
    store.load({ ...tour([stop('a', 1)]), defaults: null });
    store.select('a'); refresh();
    upload.mockResolvedValue('p-abc123.jpg');
    const open = vi.spyOn(q('[data-file-image]') as HTMLInputElement, 'click').mockImplementation(() => {});

    // Text overlay: asks first, then carries the answer onto the tour.
    click('[data-add-overlay]');
    expect(q('[data-defaults-form]')).toBeTruthy();
    expect(overlaysOf('a').length).toBe(0);
    fill('Ada', '  ');
    click('[data-defaults-submit]');
    expect(q('[data-defaults-error]')).toBeTruthy();
    expect(store.draft()!.defaults).toBeNull();
    fill('Ada', 'CC0');
    click('[data-defaults-submit]');
    expect(q('[data-defaults-form]')).toBeNull();
    expect(store.draft()!.defaults).toEqual({ creator: 'Ada', license: 'CC0' });
    expect(overlaysOf('a')[0]).toMatchObject({ kind: 'text', credit: { creator: 'Ada', license: 'CC0' } });

    // Image on a fresh tour: the file chooser opens only after the answer.
    store.load({ ...tour([stop('a', 1)]), id: 'other', defaults: null });
    store.select('a'); refresh();
    click('[data-add-image]');
    expect(q('[data-defaults-form]')).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
    fill('Bea', 'CC BY');
    click('[data-defaults-submit]');
    expect(open).toHaveBeenCalledTimes(1);
    expect(store.draft()!.defaults).toBeNull();
    await choose('[data-file-image]', file('p.jpg'));
    expect(store.draft()!.defaults).toEqual({ creator: 'Bea', license: 'CC BY' });
    expect(overlaysOf('a')[0].credit).toEqual({ type: 'original', creator: 'Bea', license: 'CC BY' });
  });

  it('records from the microphone, adds the clip as an audio overlay, and releases the microphone', async () => {
    const { tracks } = installRecording();
    upload.mockResolvedValue('recording-abc123.webm');
    store.select('a'); refresh();
    click('[data-menu="add"]');
    click('[data-record]'); await settle();
    // Stop and Discard are reachable: the Add menu closed and Record is locked.
    expect(q('[data-menu="add"]')!.getAttribute('aria-expanded')).toBe('false');
    expect(q('[data-record-cancel]')).toBeTruthy();
    expect(btn('[data-record]').disabled).toBe(true);
    expect(upload).not.toHaveBeenCalled();

    click('[data-record-stop]'); await settle();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(overlaysOf('a')[0]).toMatchObject({ kind: 'audio', mediaId: 'recording-abc123.webm' });
    for (const t of tracks) expect(t.stop).toHaveBeenCalled();
    expect(q('[data-record-stop]')).toBeNull();
  });

  it('releases the microphone without uploading on discard or destroy, and reports a refused microphone', async () => {
    store.select('a'); refresh();
    installRecording({ getUserMedia: () => Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' })) });
    click('[data-record]'); await settle();
    expect(q('[data-outline-error]')?.textContent?.length).toBeGreaterThan(0);
    expect(q('[data-record-stop]')).toBeNull();
    expect(btn('[data-record]').disabled).toBe(false);

    const discarded = installRecording();
    click('[data-record]'); await settle();
    click('[data-record-cancel]'); await settle();
    for (const t of discarded.tracks) expect(t.stop).toHaveBeenCalled();
    expect(q('[data-record-stop]')).toBeNull();

    const destroyed = installRecording();
    click('[data-record]'); await settle();
    for (const t of destroyed.tracks) expect(t.stop).not.toHaveBeenCalled();
    fixture.destroy();
    for (const t of destroyed.tracks) expect(t.stop).toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    expect(overlaysOf('a').length).toBe(0);
  });

  it('opens and hides the Omeka panel, and adds its import to the stop it was started for in one undo step', () => {
    const panel = () => el.querySelector('app-omeka-panel') as HTMLElement | null;
    expect(btn('[data-omeka-open]').disabled).toBe(true);
    store.select('a'); refresh();
    click('[data-omeka-open]');
    expect(panel()?.hidden).toBe(false);
    expect(q('[data-omeka-open]')?.getAttribute('aria-expanded')).toBe('true');
    click('app-omeka-panel [data-omeka-close]');
    expect(panel()?.hidden).toBe(true);
    click('[data-omeka-open]');
    expect(panel()?.hidden).toBe(false);

    const credit = {
      type: 'sourced' as const, source: 'Omeka demo', url: 'https://omeka.example/items/show/2',
      license: 'Public Domain', creator: 'Unknown',
    };
    const omeka = fixture.debugElement.query(By.directive(OmekaPanel)).componentInstance as OmekaPanel;
    store.select('b'); refresh();
    omeka.added.emit({ stopId: 'a', kind: 'image', mediaId: 'fifi-abc123.jpg', title: 'Fifi', body: 'A cat', credit });
    refresh();
    const [o] = overlaysOf('a');
    expect(o).toMatchObject({ kind: 'image', mediaId: 'fifi-abc123.jpg', title: 'Fifi', body: 'A cat', credit });
    expect(store.selectedId()).toBe(o.id);
    store.undo();
    expect(overlaysOf('a').length).toBe(0);
    expect(store.canUndo()).toBe(false);

    // With no stop selected an open panel can still be closed.
    store.select(null); refresh();
    expect(btn('[data-omeka-open]').disabled).toBe(false);
    click('[data-omeka-open]');
    expect(panel()?.hidden).toBe(true);
    expect(btn('[data-omeka-open]').disabled).toBe(true);
  });

  it('toolbar menus open on click, hover or focus, stay open once clicked, and close on outside press or Escape', () => {
    const group = (m: string) => q(`[data-menu="${m}"]`)!.parentElement as HTMLElement;
    const expanded = (m: string) => q(`[data-menu="${m}"]`)!.getAttribute('aria-expanded');
    const inert = (m: string) => q(`[data-menu-options="${m}"]`)!.hasAttribute('inert');
    const fire = (t: EventTarget, type: string) => { t.dispatchEvent(new Event(type, { bubbles: true })); refresh(); };

    // Click toggles; options are inert while closed.
    expect(inert('add')).toBe(true);
    click('[data-menu="add"]');
    expect(expanded('add')).toBe('true');
    expect(inert('add')).toBe(false);
    click('[data-menu="add"]');
    expect(expanded('add')).toBe('false');

    // Hover opens and leaving closes; a click after hover pins it open past mouseleave.
    fire(group('add'), 'mouseenter');
    expect(expanded('add')).toBe('true');
    fire(group('add'), 'mouseleave');
    expect(expanded('add')).toBe('false');
    fire(group('add'), 'mouseenter');
    click('[data-menu="add"]');
    fire(group('add'), 'mouseleave');
    expect(expanded('add')).toBe('true');

    // Hovering another menu does not take over; a press inside keeps it, outside closes it.
    fire(group('import'), 'mouseenter');
    expect(expanded('import')).toBe('false');
    fire(q('[data-add-stop]')!, 'pointerdown');
    expect(expanded('add')).toBe('true');
    fire(document.body, 'pointerdown');
    expect(expanded('add')).toBe('false');

    // Focus opens; Escape closes and returns focus to the trigger.
    document.body.appendChild(el);
    try {
      fire(q('[data-add-stop]')!, 'focusin');
      expect(expanded('add')).toBe('true');
      q('[data-add-stop]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      refresh();
      expect(expanded('add')).toBe('false');
      expect(document.activeElement).toBe(q('[data-menu="add"]'));
    } finally { el.remove(); }

    // Clearing the selection closes an open Edit menu.
    store.select('a'); refresh();
    click('[data-menu="edit"]');
    expect(expanded('edit')).toBe('true');
    store.select(null); refresh();
    expect(expanded('edit')).toBe('false');
  });
});
