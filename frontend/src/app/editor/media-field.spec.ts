import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { MediaField } from './media-field';
import { EditorStore } from './editor-store';
import { SessionApi } from '../core/session-api';
import { deleteOverlay } from './document-ops';
import { overlay, stop, tour } from './test-builders';
import { installRecording, uninstallRecording } from './recording-fakes';
import type { Overlay } from '../core/tour.models';

describe('MediaField', () => {
  let store: EditorStore;
  let el: HTMLElement;
  let fixture: ReturnType<typeof TestBed.createComponent<MediaField>>;
  let uploadMedia: ReturnType<typeof vi.fn>;

  const q = (sel: string) => el.querySelector(sel) as HTMLElement | null;
  const image = (id: string, mediaId = 'old-1111.jpg'): Overlay =>
    overlay(id, { kind: 'image', mediaId, title: `Title ${id}`, credit: { type: 'original', creator: 'Ada', license: 'CC-BY-4.0' } });
  const audio = (id: string, mediaId = 'old-2222.webm'): Overlay => overlay(id, { kind: 'audio', mediaId });
  const ov = (id: string): Overlay =>
    store.draft()!.stops.flatMap((s) => s.overlays).find((o) => o.id === id)!;
  const flush = async () => { await new Promise((r) => setTimeout(r, 0)); fixture.detectChanges(); };

  /** Open the field on overlay `id` of a tour holding `overlays`. */
  const open = (overlays: Overlay[], id = overlays[0].id) => {
    store.load(tour([stop('s1', 1, overlays)]));
    store.select(id);
    fixture = TestBed.createComponent(MediaField);
    fixture.componentRef.setInput('overlay', store.selectedOverlay());
    el = fixture.nativeElement;
    fixture.detectChanges();
  };
  /** Press Replace, then deliver a file to the hidden input. */
  const choose = async (name = 'new.jpg') => {
    (q('[data-replace-file]') as HTMLButtonElement).click();
    const input = q('[data-media-file]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [new File([new Uint8Array([1])], name)], configurable: true });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    uploadMedia = vi.fn();
    TestBed.configureTestingModule({
      imports: [MediaField],
      providers: [{ provide: SessionApi, useValue: { uploadMedia } }],
    });
    store = TestBed.inject(EditorStore);
  });
  afterEach(() => uninstallRecording());

  it('previews the current file by kind, offers Record only for audio, and notes a missing file', () => {
    open([audio('o1')]);
    const a = q('[data-media-preview]') as HTMLAudioElement;
    expect(a.tagName).toBe('AUDIO');
    expect(a.querySelector('source')!.src.endsWith('tour-data/media/old-2222.webm')).toBe(true);
    expect(a.querySelector('source')!.getAttribute('type')).toBe('audio/webm');
    expect(q('[data-media-file]')!.getAttribute('accept')).toContain('audio/*');
    expect(q('[data-record-replace]')).toBeTruthy();

    open([image('o1')]);
    const img = q('[data-media-preview]') as HTMLImageElement;
    expect(img.tagName).toBe('IMG');
    expect(img.src.endsWith('tour-data/media/old-1111.jpg')).toBe(true);
    expect(q('[data-media-name]')!.textContent).toContain('old-1111.jpg');
    expect(q('[data-media-file]')!.getAttribute('accept')).toContain('image/jpeg');
    expect(q('[data-record-replace]')).toBeNull();
    expect(q('[data-media-missing]')).toBeNull();
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(q('[data-media-missing]')).toBeTruthy();
    expect((q('[data-replace-file]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('replaces the file as one undoable edit, keeping title and credit, and shows the new file', async () => {
    open([image('o1')]);
    q('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    const before = q('img');
    let resolve!: (id: string) => void;
    uploadMedia.mockReturnValue(new Promise<string>((r) => { resolve = r; }));
    await choose();
    expect(q('[data-media-busy]')).toBeTruthy();
    expect((q('[data-replace-file]') as HTMLButtonElement).disabled).toBe(true);
    resolve('new-9999.jpg');
    await flush();
    expect(uploadMedia).toHaveBeenCalledTimes(1);
    expect(ov('o1').mediaId).toBe('new-9999.jpg');
    expect(ov('o1').title).toBe('Title o1');
    expect(ov('o1').credit).toEqual({ type: 'original', creator: 'Ada', license: 'CC-BY-4.0' });
    expect(store.canUndo()).toBe(true);
    expect(q('[data-media-busy]')).toBeNull();
    expect((q('[data-replace-file]') as HTMLButtonElement).disabled).toBe(false);
    // The preview is rebuilt for the new file, and the missing note goes.
    fixture.componentRef.setInput('overlay', store.selectedOverlay());
    fixture.detectChanges();
    expect(q('img')).not.toBe(before);
    expect((q('img') as HTMLImageElement).src).toContain('new-9999.jpg');
    expect(q('[data-media-missing]')).toBeNull();
  });

  it('a refused upload or a file of the other kind shows an alert and leaves the document untouched', async () => {
    open([image('o1')]);
    const before = store.draft();
    uploadMedia.mockRejectedValue(new Error('too big'));
    await choose();
    await flush();
    expect(q('[role="alert"][data-media-error]')!.textContent).toContain('too big');
    uploadMedia.mockResolvedValue('x.webm');
    await choose();
    await flush();
    expect(q('[role="alert"][data-media-error]')).toBeTruthy();
    expect(store.draft()).toBe(before);
    expect(store.canUndo()).toBe(false);
    expect(store.dirty()).toBe(false);
  });

  it('applies a late upload to the overlay it was pressed on, and never to a deleted one', async () => {
    open([image('o1'), image('o2', 'two-2222.jpg')]);
    let resolve!: (id: string) => void;
    uploadMedia.mockImplementation(() => new Promise<string>((r) => { resolve = r; }));
    await choose();
    store.select('o2');
    fixture.componentRef.setInput('overlay', store.selectedOverlay());
    fixture.detectChanges();
    expect(q('[data-media-busy]')).toBeNull();
    resolve('new-9999.jpg');
    await flush();
    expect(ov('o1').mediaId).toBe('new-9999.jpg');
    expect(ov('o2').mediaId).toBe('two-2222.jpg');
    expect(q('[data-media-error]')).toBeNull();

    // Now replace o2, and delete it while the upload is in flight.
    await choose();
    store.apply((t) => deleteOverlay(t, 'o2'));
    const afterDelete = store.draft();
    resolve('new-8888.jpg');
    await flush();
    expect(store.draft()).toBe(afterDelete);
    expect(q('[data-media-error]')).toBeTruthy();
  });

  it('records a replacement clip, and discarding or switching overlay releases the microphone and changes nothing', async () => {
    const settle = async () => { await new Promise((r) => setTimeout(r, 5)); fixture.detectChanges(); };
    const click = (sel: string) => { (q(sel) as HTMLElement).click(); fixture.detectChanges(); };
    const { tracks } = installRecording();
    open([audio('o1'), audio('o2', 'other-3333.webm')]);
    uploadMedia.mockResolvedValue('take2-aaaa.webm');

    click('[data-record-replace]'); await settle();
    expect(q('[role="status"][data-media-recording]')).toBeTruthy();
    expect((q('[data-replace-file]') as HTMLButtonElement).disabled).toBe(true);
    expect(uploadMedia).not.toHaveBeenCalled();
    click('[data-record-replace-stop]'); await settle();
    expect(ov('o1').mediaId).toBe('take2-aaaa.webm');
    expect(q('[data-media-recording]')).toBeNull();

    const before = store.draft();
    for (const t of tracks) t.stop.mockClear();
    click('[data-record-replace]'); await settle();
    click('[data-record-replace-cancel]'); await settle();
    for (const t of tracks) expect(t.stop).toHaveBeenCalled();
    expect(q('[data-record-replace]')).toBeTruthy();

    for (const t of tracks) t.stop.mockClear();
    click('[data-record-replace]'); await settle();
    fixture.componentRef.setInput('overlay', ov('o2'));
    fixture.detectChanges(); await settle();
    for (const t of tracks) expect(t.stop).toHaveBeenCalled();
    expect(q('[data-media-recording]')).toBeNull();
    expect(q('[data-record-replace]')).toBeTruthy();
    expect(store.draft()).toBe(before);
    expect(uploadMedia).toHaveBeenCalledTimes(1);
  });
});
