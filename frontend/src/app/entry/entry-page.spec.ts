import { describe, expect, it, beforeEach, afterEach, vi, type MockInstance } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { EntryPage, WAITING_NOTICE_MS } from './entry-page';
import { PANORAMA_VIEWER } from '../panorama/panorama-pane';
import { FakeViewer } from '../panorama/fake-viewer';

function viewerWrapper(fixture: ComponentFixture<EntryPage>): HTMLElement | null {
  return (fixture.nativeElement as HTMLElement).querySelector('[data-viewer]');
}

function waitingLine(fixture: ComponentFixture<EntryPage>): HTMLElement | null {
  return (fixture.nativeElement as HTMLElement).querySelector('[data-waiting]');
}

describe('EntryPage', () => {
  let http: HttpTestingController;
  let navigate: MockInstance<Router['navigate']>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntryPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: PANORAMA_VIEWER, useValue: new FakeViewer() },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    navigate.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    // jsdom's document outlives each test; a leftover mark would make every
    // later test a published page.
    document.documentElement.removeAttribute('data-published');
  });

  function mount(): ComponentFixture<EntryPage> {
    const fixture = TestBed.createComponent(EntryPage);
    fixture.detectChanges();
    return fixture;
  }

  /** The probe settles on a microtask, and a rejected navigation one more
   * microtask after that, so whenStable alone can run too early. */
  async function settle(fixture: ComponentFixture<EntryPage>): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('bootstraps the hidden viewer alongside the probe, waits for a slow backend, and goes to /edit when a tour is open', async () => {
    vi.useFakeTimers();
    const fixture = mount();

    // Both tour-data/ fetches are in flight before the probe could have
    // resolved, and the viewer is mounted but hidden.
    const probe = http.expectOne('/api/session');
    http.expectOne('tour-data/config.json');
    http.expectOne('tour-data/tour.json');
    expect(viewerWrapper(fixture)?.hidden).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-loader="sprout"]')).toBeTruthy();

    // The waiting line appears only after WAITING_NOTICE_MS.
    await vi.advanceTimersByTimeAsync(WAITING_NOTICE_MS - 1);
    fixture.detectChanges();
    expect(waitingLine(fixture)).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    fixture.detectChanges();
    expect(waitingLine(fixture)).toBeTruthy();

    // No deadline: 90 s on, nothing has been decided.
    await vi.advanceTimersByTimeAsync(90_000);
    fixture.detectChanges();
    expect(viewerWrapper(fixture)?.hidden).toBe(true);
    expect(probe.cancelled).toBe(false);
    expect(navigate).not.toHaveBeenCalled();

    probe.flush({ open: true, title: 'Old Town Fairfax' });
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/edit']);
    // Still hidden on the way out to the editor.
    expect(viewerWrapper(fixture)?.hidden).toBe(true);
  });

  it('reveals the viewer, and calls /api no further, whenever there is no backend', async () => {
    // A published page decides synchronously, without a probe at all.
    document.documentElement.setAttribute('data-published', '');
    const published = mount();
    expect(viewerWrapper(published)?.hidden).toBe(false);
    http.expectNone((r) => r.url.includes('/api'));
    document.documentElement.removeAttribute('data-published');

    const answers: [string, (probe: ReturnType<HttpTestingController['expectOne']>) => void][] = [
      ['network error', (p) => p.error(new ProgressEvent('error'))],
      // A static host with SPA rewriting answers /api/session with index.html.
      ['HTML 200', (p) => p.flush('<!doctype html><html></html>', {
        headers: { 'Content-Type': 'text/html' },
      })],
      ['404', (p) => p.flush(null, { status: 404, statusText: 'Not Found' })],
    ];
    for (const [name, answer] of answers) {
      const fixture = mount();
      answer(http.expectOne('/api/session'));
      await settle(fixture);
      expect(viewerWrapper(fixture)?.hidden, name).toBe(false);
      expect(fixture.nativeElement.querySelector('[data-loader="sprout"]'), name).toBeNull();
      expect(waitingLine(fixture), name).toBeNull();
      http.expectNone((r) => r.url.startsWith('/api'));
    }
    expect(navigate).not.toHaveBeenCalled();

    // A backend answered but the editor chunk will not load: fall back to
    // the viewer rather than a hidden, empty page.
    navigate.mockRejectedValue(new Error('Failed to fetch dynamically imported module'));
    const fixture = mount();
    http.expectOne('/api/session').flush({ open: true, title: 'Old Town Fairfax' });
    await settle(fixture);
    expect(viewerWrapper(fixture)?.hidden).toBe(false);
  });

  it('reports a broken service on a 5xx or 403 and decides nothing', async () => {
    for (const [status, statusText] of [[524, 'A Timeout Occurred'], [403, 'Forbidden']] as const) {
      const fixture = mount();
      http.expectOne('/api/session').flush(null, { status, statusText });
      await settle(fixture);

      const broken = (fixture.nativeElement as HTMLElement).querySelector('[data-broken]');
      expect(broken?.textContent).toContain(String(status));
      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')).not.toBeNull();
      expect(viewerWrapper(fixture)).toBeNull();
      http.expectNone((r) => r.url.startsWith('/api'));
    }
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows the welcome screen when nothing is open, and decides nothing for a visitor who left', async () => {
    vi.useFakeTimers();
    const left = mount();
    const probe = http.expectOne('/api/session');
    left.destroy();
    // The waiting-line timer is cleared with the page.
    expect(vi.getTimerCount()).toBe(0);
    probe.flush({ open: true, title: 'Old Town Fairfax' });
    await vi.advanceTimersByTimeAsync(WAITING_NOTICE_MS * 2);
    expect(navigate).not.toHaveBeenCalled();
    vi.useRealTimers();

    const fixture = mount();
    http.expectOne('/api/session').flush({ open: false });
    await settle(fixture);
    // The viewer is dropped, not merely hidden: there is no tour to show.
    expect(viewerWrapper(fixture)).toBeNull();
    expect(navigate).not.toHaveBeenCalled();

    // The welcome screen is a deferred chunk, so it lands a little later.
    const host = fixture.nativeElement as HTMLElement;
    for (let i = 0; i < 50 && !host.querySelector('app-welcome-page'); i++) {
      await settle(fixture);
    }
    expect(host.querySelector('app-welcome-page')).toBeTruthy();
    // Proof it is the real screen: it asks for examples as soon as it mounts.
    http.expectOne('/api/session/examples').flush({ examples: [] });
  });
});

/**
 * Grey-map guard. jsdom computes no layout, so this reads the CSS as text: a
 * hidden viewer must keep its layout box (`visibility`, never `display: none`),
 * or Leaflet measures a 0x0 container and nothing recovers it after the reveal.
 * See docs/ARCHITECTURE.md, "Hidden means `visibility`, never `display`".
 */
describe('entry-page.css', () => {
  it('hides the probing viewer without taking away its layout box', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/entry/entry-page.css'), 'utf8');
    const rule = css.slice(css.indexOf('.viewer-slot[hidden]'));
    const declarations = rule.slice(0, rule.indexOf('}'));

    expect(declarations).not.toMatch(/display:\s*none/);
    expect(declarations).toMatch(/display:\s*block/);
    expect(declarations).toMatch(/visibility:\s*hidden/);
  });
});
