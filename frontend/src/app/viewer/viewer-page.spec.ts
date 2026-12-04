import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ViewerPage } from './viewer-page';
import { PANORAMA_VIEWER } from '../panorama/panorama-pane';
import { FakeViewer } from '../panorama/fake-viewer';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Attribution, Tour } from '../core/tour.models';
import { cssVariablesFor, resolveTheme } from '../core/theme';

const TOUR: Tour = JSON.parse(
  readFileSync(join(process.cwd(), '..', 'content', 'tours', 'fairfax-old-town.json'), 'utf8'),
);

describe('ViewerPage', () => {
  let http: HttpTestingController;
  let favicon: HTMLLinkElement;

  beforeEach(() => {
    favicon = document.createElement('link');
    favicon.rel = 'icon';
    favicon.type = 'image/x-icon';
    favicon.setAttribute('href', 'favicon.ico');
    document.head.appendChild(favicon);
    TestBed.configureTestingModule({
      imports: [ViewerPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: PANORAMA_VIEWER, useValue: new FakeViewer() },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    favicon.remove();
    document.title = '';
  });

  // The bootstrap promise settles on a microtask; whenStable alone can run
  // before it has set the signals.
  async function settle(fixture: ReturnType<typeof TestBed.createComponent<ViewerPage>>) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function mountWith(tour: Tour, attribution: Attribution[] = []) {
    const fixture = TestBed.createComponent(ViewerPage);
    fixture.detectChanges();
    http.expectOne('tour-data/config.json').flush({
      mapillaryToken: '',
      tileUrl: 'https://tile.example/{z}/{x}/{y}.png',
      attribution,
    });
    http.expectOne('tour-data/tour.json').flush(tour);
    await settle(fixture);
    return { fixture, host: fixture.nativeElement as HTMLElement };
  }

  async function failWith(respond: (req: ReturnType<HttpTestingController['expectOne']>) => void) {
    const fixture = TestBed.createComponent(ViewerPage);
    fixture.detectChanges();
    respond(http.expectOne('tour-data/config.json'));
    respond(http.expectOne('tour-data/tour.json'));
    await settle(fixture);
    return fixture.nativeElement as HTMLElement;
  }

  it('shows a status loader until the tour arrives', () => {
    const fixture = TestBed.createComponent(ViewerPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-loader="icon"] [role=status]')).not.toBeNull();
    expect(el.querySelector('[data-ready]')).toBeNull();
    http.expectOne('tour-data/config.json');
    http.expectOne('tour-data/tour.json');
  });

  it('reports an unreachable backend and a missing tour as different errors', async () => {
    const offline = await failWith((req) => req.error(new ProgressEvent('network')));
    const missing = await failWith((req) =>
      req.flush(null, { status: 404, statusText: 'Not Found' }));
    for (const el of [offline, missing]) {
      expect(el.querySelector('[data-error]')?.textContent?.trim()).toBeTruthy();
      expect(el.querySelector('[data-ready]')).toBeNull();
      expect(el.querySelector('[data-loader]')).toBeNull();
      // An authoring page offers the way back to the start screen.
      expect(el.querySelector('[role=alert] a[href="/"]')).not.toBeNull();
    }
    // A 404 means the backend answered, so it needs a different fix.
    expect(missing.querySelector('[data-error]')!.textContent)
      .not.toBe(offline.querySelector('[data-error]')!.textContent);

    // A published site is someone else's tour: no way into the authoring app.
    document.documentElement.setAttribute('data-published', '');
    try {
      const published = await failWith((req) => req.error(new ProgressEvent('network')));
      expect(published.querySelector('[data-error]')?.textContent?.trim()).toBeTruthy();
      expect(published.querySelector('a[href="/"]')).toBeNull();
    } finally {
      document.documentElement.removeAttribute('data-published');
    }
  });

  it('renders the loaded tour with its credits, linking only those that have a URL', async () => {
    const { host } = await mountWith({ ...TOUR, title: 'Courthouse Square' }, [
      { text: 'Photographs by the author', url: null, license: 'CC-BY-4.0' },
      { text: 'Map data (c) OpenStreetMap contributors',
        url: 'https://www.openstreetmap.org/copyright', license: 'ODbL' },
    ]);
    const main = host.querySelector('main[data-ready]')!;
    expect(main).not.toBeNull();
    expect(main.querySelector('app-panorama-pane')).not.toBeNull();
    expect(main.querySelector('app-map-pane')).not.toBeNull();
    expect(main.querySelector('app-stop-panel')).not.toBeNull();

    const footer = main.querySelector(':scope > footer')!;
    expect(footer.textContent).toContain('Courthouse Square');
    expect(footer.textContent).toContain('Photographs by the author');
    const hrefs = [...footer.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('https://www.openstreetmap.org/copyright');
    expect(hrefs).not.toContain(null);
    expect(hrefs).not.toContain('');
    expect([...footer.querySelectorAll('a')].map((a) => a.textContent)).not.toContain(
      'Photographs by the author');
  });

  it('names the tab and favicon after the tour, and restores both when destroyed', async () => {
    document.title = 'Toursprout';
    const { fixture } = await mountWith({ ...TOUR, title: 'Courthouse Square', icon: 'logo.png' });
    expect(document.title).toBe('Courthouse Square');
    expect(favicon.getAttribute('href')).toMatch(/tour-data\/media\/logo\.png$/);
    expect(favicon.type).toBe('image/png');

    fixture.destroy();
    expect(document.title).toBe('Toursprout');
    expect(favicon.getAttribute('href')).toBe('favicon.ico');
    expect(favicon.type).toBe('image/x-icon');
  });

  it('leaves the tab title and favicon alone for a tour with no title or icon', async () => {
    document.title = 'Toursprout';
    await mountWith({ ...TOUR, title: '', icon: null });
    expect(document.title).toBe('Toursprout');
    expect(favicon.getAttribute('href')).toBe('favicon.ico');
  });

  it('applies the tour theme to its own host, falling back to the default for a tour without one', async () => {
    const theme = {
      preset: 'archival', typePairing: 'garamond', typeScale: 'generous',
      layout: 'panelLeft', overrides: {},
    } as const;
    const themed = (await mountWith({ ...TOUR, theme })).host;
    const tokens = cssVariablesFor(resolveTheme(theme));
    expect(themed.style.getPropertyValue('--paper')).toBe(tokens['--paper']);
    expect(document.documentElement.style.getPropertyValue('--paper')).toBe('');
    expect(themed.getAttribute('data-layout')).toBe('panelLeft');
    expect(themed.getAttribute('data-type-pairing')).toBe('garamond');

    const bare = { ...TOUR } as Tour;
    delete bare.theme;
    const plain = (await mountWith(bare)).host;
    expect(plain.querySelector('[data-ready]')).not.toBeNull();
    expect(plain.getAttribute('data-layout')).toBe(resolveTheme(null).layout);
    expect(plain.style.getPropertyValue('--paper')).toBe(cssVariablesFor(resolveTheme(null))['--paper']);
  });
});
