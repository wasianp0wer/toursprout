import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { EntryPage } from './entry/entry-page';
import { ViewerPage } from './viewer/viewer-page';
import { EditorPage } from './editor/editor-page';
import { GuidePage } from './guides/guide-page';
import { PANORAMA_VIEWER } from './panorama/panorama-pane';
import { FakeViewer } from './panorama/fake-viewer';

describe('app routing', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes),
        { provide: PANORAMA_VIEWER, useValue: new FakeViewer() },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => { delete document.documentElement.dataset['published']; });

  function failViewerBootstrap(): void {
    http.expectOne('tour-data/config.json').error(new ProgressEvent('network'));
    http.expectOne('tour-data/tour.json').error(new ProgressEvent('network'));
  }

  it("routes '' to the entry page, 'view' to the viewer, 'edit' to the editor and 'guides' to the guides", async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(harness.routeDebugElement?.componentInstance).toBeInstanceOf(EntryPage);
    // The entry page mounts the viewer at once and probes for a backend
    // alongside it, so all three requests are in flight from one navigation.
    failViewerBootstrap();
    http.expectOne('/api/session').flush({ open: false });

    // '/view' is the viewer on its own, with no probe and no redirect.
    await harness.navigateByUrl('/view');
    expect(harness.routeDebugElement?.componentInstance).toBeInstanceOf(ViewerPage);
    failViewerBootstrap();
    http.expectNone('/api/session');

    for (const url of ['/guides?guide=getting-started', '/guides']) {
      await harness.navigateByUrl(url);
      expect(harness.routeDebugElement?.componentInstance, url).toBeInstanceOf(GuidePage);
    }

    // Last, because an editor with nothing open sends the author back to ''.
    await harness.navigateByUrl('/edit');
    expect(harness.routeDebugElement?.componentInstance).toBeInstanceOf(EditorPage);
    http.expectOne('/api/session');
  });

  // A published site carries the whole dist, guides chunk included, but must
  // never show them: the guide URL falls through to the viewer.
  it('sends the guides URL to the viewer on a published page', async () => {
    document.documentElement.dataset['published'] = '';
    const harness = await RouterTestingHarness.create('/guides?guide=getting-started');
    expect(harness.routeDebugElement?.componentInstance).toBeInstanceOf(ViewerPage);
    failViewerBootstrap();
  });

  // A published site opened as https://host/tour/index.html leaves the router
  // the remainder `index.html`; without a wildcard that renders nothing.
  it('routes unmatched URLs to the viewer', async () => {
    const harness = await RouterTestingHarness.create('/index.html');
    expect(harness.routeDebugElement?.componentInstance).toBeInstanceOf(ViewerPage);
    failViewerBootstrap();

    await harness.navigateByUrl('/anything/at/all');
    expect(harness.routeDebugElement?.componentInstance).toBeInstanceOf(ViewerPage);
  });
});
