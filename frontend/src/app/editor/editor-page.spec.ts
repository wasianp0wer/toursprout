import { describe, expect, it, afterEach, beforeEach, vi, type MockInstance } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { Autosave, AUTOSAVE_DEBOUNCE_MS } from './autosave';
import { EditorPage } from './editor-page';
import { EditorStore } from './editor-store';
import { addStop, setThemePreset } from './document-ops';
import { resolveTheme } from '../core/theme';
import { tour } from './test-builders';
import { ConfigStore } from '../core/config-store';
import type { SessionSummary } from '../core/session-api';

describe('EditorPage', () => {
  let http: HttpTestingController;
  let store: EditorStore;
  let autosave: Autosave;
  let navigate: MockInstance<Router['navigate']>;
  let fixture: ComponentFixture<EditorPage>;
  let el: HTMLElement;

  const q = (sel: string) => el.querySelector(sel) as HTMLElement | null;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EditorPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(EditorStore);
    autosave = TestBed.inject(Autosave);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    navigate.mockResolvedValue(true);
  });

  afterEach(() => {
    // Autosave is providedIn root and debounces on a real timer, so a
    // pending save would otherwise fire against a TestBed that has already
    // been torn down. A test that closed the tour has stopped it already.
    autosave.stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.title = '';
  });

  /** The page's work is promise-based and the app is zoneless, so a
   * macrotask tick first lets the awaited chain finish; `whenStable` alone
   * can run before it. */
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  function create(): void {
    fixture = TestBed.createComponent(EditorPage);
    el = fixture.nativeElement;
    fixture.detectChanges();
  }

  const OPEN: SessionSummary = {
    open: true, tourId: 'fairfax-old-town', title: 'Old Town Fairfax',
    stopCount: 6, mediaCount: 15, orphanCount: 6,
  };

  const CONFIG = { mapillaryToken: 'MLY|t', tileUrl: 'https://tiles/{z}/{x}/{y}.png', attribution: [] };

  /** Mounts the page with a tour open and its document loaded. */
  async function mountOpen(
    summary: SessionSummary = OPEN,
    config: () => void = () => http.expectOne('tour-data/config.json').flush(CONFIG),
  ): Promise<void> {
    create();
    http.expectOne('/api/session').flush(summary);
    await settle();
    config();
    http.expectOne('tour-data/tour.json').flush(tour());
    await settle();
  }

  function openCloseDialog(): void {
    q('[data-close-tour]')!.click();
    fixture.detectChanges();
  }

  /** Ticks the acknowledgement, which is the route to a cold close that
   * needs no export. */
  function acknowledge(): void {
    const box = q('[data-acknowledge]') as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function publishHref(): string {
    const t = resolveTheme(store.draft()?.theme);
    const qs = new URLSearchParams({ paper: t.paper, accent: t.accent, muted: t.muted });
    return `/api/session/publish?${qs}`;
  }

  it('loads the open tour, edits it from the header, and keeps the tab title and publish link in step', async () => {
    document.title = 'Toursprout — Virtual Walking Tours';
    create();
    // Loading state before the session answers.
    expect(q('[data-loader="sprout"]')).toBeTruthy();
    http.expectOne('/api/session').flush(OPEN);
    await settle();
    http.expectOne('tour-data/config.json').flush(CONFIG);
    http.expectOne('tour-data/tour.json').flush(tour());
    await settle();

    expect(q('[data-shell]')).toBeTruthy();
    expect(store.draft()?.title).toBe('T');
    expect(TestBed.inject(ConfigStore).mapillaryToken()).toBe('MLY|t');
    expect(document.title).toBe('T - Toursprout (editing)');

    const title = q('[data-tour-title]') as HTMLInputElement;
    title.value = 'Second Tour';
    title.dispatchEvent(new Event('input'));
    const desc = q('[data-tour-description]') as HTMLInputElement;
    desc.value = 'A walk';
    desc.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(store.draft()?.title).toBe('Second Tour');
    expect(store.draft()?.description).toBe('A walk');
    expect(document.title).toBe('Second Tour - Toursprout (editing)');

    // Export is a plain download; publish carries the resolved theme.
    expect(q('[data-export]')?.getAttribute('href')).toBe('/api/session/export');
    expect(q('[data-export]')?.hasAttribute('download')).toBe(true);
    expect(q('[data-publish]')?.getAttribute('href')).toBe(publishHref());
    const before = q('[data-publish]')?.getAttribute('href');
    store.apply((t) => setThemePreset(t, 'civic'));
    fixture.detectChanges();
    expect(q('[data-publish]')?.getAttribute('href')).not.toBe(before);
    expect(q('[data-publish]')?.getAttribute('href')).toBe(publishHref());

    // Preview is a full page load of the viewer; guides open in a new tab.
    expect(q('[data-preview]')?.getAttribute('href')).toBe('/view');
    const guides = q('[data-guides-link]') as HTMLAnchorElement;
    expect(guides.getAttribute('href')).toBe('/guides?guide=getting-started');
    expect(guides.getAttribute('target')).toBe('_blank');

    // The theme dialog opens and closes from the header.
    expect(q('[data-theme-dialog]')).toBeNull();
    q('[data-open-theme]')!.click();
    await settle();
    expect(q('[data-theme-dialog]')).toBeTruthy();
    q('[data-theme-done]')!.click();
    await settle();
    expect(q('[data-theme-dialog]')).toBeNull();

    fixture.destroy();
    expect(document.title).toBe('Toursprout — Virtual Walking Tours');
  });

  it('sends the author to the front door when nothing is open, and says so if it cannot', async () => {
    create();
    http.expectOne('/api/session').flush({ open: false });
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/']);
    expect(q('[data-error]')).toBeNull();

    // A refused navigation would otherwise leave a blank page.
    navigate.mockResolvedValue(false);
    create();
    http.expectOne('/api/session').flush({ open: false });
    await settle();
    expect(q('[data-error]')).toBeTruthy();
  });

  it('distinguishes an unreachable backend from an unreadable document, and opens without config', async () => {
    create();
    http.expectOne('/api/session').error(new ProgressEvent('network'));
    await settle();
    const unreachable = q('[data-error]')?.textContent;
    expect(unreachable).toBeTruthy();
    // The way back is a link, not an instruction to reload.
    expect(q('[role=alert] a[href="/"]')).not.toBeNull();

    // The session answers but its tour.json does not: a stale proxy.
    create();
    http.expectOne('/api/session').flush({ open: true, title: 'Old Town Fairfax' });
    await settle();
    http.expectOne('tour-data/config.json').flush(CONFIG);
    http.expectOne('tour-data/tour.json').flush(null, { status: 404, statusText: 'Not Found' });
    await settle();
    const unreadable = q('[data-error]')?.textContent;
    expect(unreadable).toBeTruthy();
    expect(unreadable).not.toBe(unreachable);
    expect(q('[role=alert] a[href="/"]')).not.toBeNull();

    // A failed config request is not fatal.
    await mountOpen(OPEN, () =>
      http.expectOne('tour-data/config.json').error(new ProgressEvent('network')),
    );
    expect(q('[data-shell]')).toBeTruthy();
    expect(q('[data-error]')).toBeNull();
    expect(store.draft()).not.toBeNull();
  });

  it('shows the recovery key read-only and copies it to the clipboard', async () => {
    await mountOpen({ ...OPEN, recoveryKey: '0123456789abcdef' });
    const field = q('[data-recovery-key]') as HTMLInputElement;
    expect(field.value).toBe('0123456789abcdef');
    expect(field.readOnly).toBe(true);

    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    vi.useFakeTimers();
    const button = q('[data-copy-recovery-key]')!;
    expect(button.getAttribute('data-copy-state')).toBe('idle');
    button.click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(writeText).toHaveBeenCalledWith('0123456789abcdef');
    expect(button.getAttribute('data-copy-state')).toBe('copied');
    await vi.advanceTimersByTimeAsync(2000);
    fixture.detectChanges();
    expect(button.getAttribute('data-copy-state')).toBe('idle');

    // A refusing clipboard is reported, and the field stays to copy by hand.
    writeText.mockRejectedValue(new Error('denied'));
    button.click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(button.getAttribute('data-copy-state')).toBe('failed');
    expect(q('[data-recovery-key]')).toBeTruthy();
  });

  it('describes the tour as it is now in the close dialog, and backs out without deleting', async () => {
    await mountOpen();
    expect(q('[data-close-dialog]')).toBeNull();
    const title = q('[data-tour-title]') as HTMLInputElement;
    title.value = 'Courthouse Square';
    title.dispatchEvent(new Event('input'));
    store.apply((t) => addStop(t, 'Second'));
    fixture.detectChanges();

    openCloseDialog();
    expect(q('[data-close-dialog]')!.textContent).toContain('Courthouse Square');
    expect(q('[data-close-dialog]')!.textContent).toContain('15');
    // The media count is re-read on opening.
    http.expectOne('/api/session').flush({ ...OPEN, mediaCount: 17 });
    await settle();
    expect(q('[data-close-dialog]')!.textContent).toContain('17');

    // Escape dismisses it.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(q('[data-close-dialog]')).toBeNull();

    // So does "keep working", even when the re-read failed.
    openCloseDialog();
    http.expectOne('/api/session').error(new ProgressEvent('network'));
    await settle();
    expect(q('[data-close-failed]')).toBeNull();
    q('[data-keep-working]')!.click();
    fixture.detectChanges();
    expect(q('[data-close-dialog]')).toBeNull();

    // A close the backend refuses leaves the tour, and autosave, as they were.
    openCloseDialog();
    http.expectOne('/api/session').flush(OPEN);
    acknowledge();
    q('[data-confirm-close]')!.click();
    http.expectOne({ method: 'DELETE', url: '/api/session' }).flush(
      { detail: 'no tour is open' }, { status: 409, statusText: 'Conflict' },
    );
    await settle();
    expect(q('[data-close-failed]')?.textContent).toContain('no tour is open');
    expect(store.draft()).not.toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    store.apply((t) => addStop(t, 'Third'));
    TestBed.flushEffects();
    await new Promise((resolve) => setTimeout(resolve, AUTOSAVE_DEBOUNCE_MS + 20));
    http.expectOne({ method: 'PUT', url: '/api/session/tour' }).flush({ open: true });
  });

  // A save already on the wire when the author confirms lands on the session
  // being deleted and the backend 409s it. Autosave is stopped before the
  // DELETE, so that 409 must not paint "Save failed" over a close that worked.
  it('closes the tour, stopping autosave first and clearing the draft only once deleted', async () => {
    await mountOpen();
    store.apply((t) => addStop(t, 'Second'));
    TestBed.flushEffects();
    await new Promise((resolve) => setTimeout(resolve, AUTOSAVE_DEBOUNCE_MS + 20));
    const put = http.expectOne({ method: 'PUT', url: '/api/session/tour' });
    expect(autosave.status()).toBe('saving');

    openCloseDialog();
    acknowledge();
    q('[data-confirm-close]')!.click();
    const del = http.expectOne({ method: 'DELETE', url: '/api/session' });

    put.flush({ detail: 'no tour is open' }, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(autosave.status()).not.toBe('error');
    expect(q('[data-autosave-error]')).toBeNull();
    expect(store.draft()).not.toBeNull();

    del.flush({ open: false });
    await settle();
    expect(store.draft()).toBeNull();
    expect(autosave.status()).toBe('idle');
    expect(navigate).toHaveBeenCalledWith(['/']);
    await new Promise((resolve) => setTimeout(resolve, AUTOSAVE_DEBOUNCE_MS + 20));
    http.expectNone({ method: 'PUT', url: '/api/session/tour' });
  });
});
