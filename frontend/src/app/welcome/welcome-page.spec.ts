import { describe, expect, it, beforeEach, vi, type MockInstance } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { WelcomePage } from './welcome-page';
import type { ExampleSummary } from '../core/session-api';
import { isBundleName, sortDrop } from './dropped-files';
import { SproutTree } from './sprout-tree';
import { GUIDES, guideHref } from '../guides/guides';
import { By } from '@angular/platform-browser';

/**
 * A File carrying the relative path a directory picker would have given it.
 * `webkitRelativePath` is a read-only accessor, so it has to be defined onto
 * the instance; this is the shape the browser hands us, built by hand because
 * jsdom has neither a file picker nor a drag.
 */
function filed(path: string, name = path.split('/').pop()!): File {
  const file = new File(['x'], name);
  Object.defineProperty(file, 'webkitRelativePath', { value: path });
  return file;
}

/** A dropped file entry, as `webkitGetAsEntry()` returns one. */
function fileEntry(name: string, file = new File(['x'], name)): unknown {
  return {
    isFile: true,
    isDirectory: false,
    name,
    file: (ok: (f: File) => void) => ok(file),
  };
}

/**
 * A dropped directory entry.
 *
 * This fake hands its children back ONE PER BATCH, and only then an empty
 * batch. That is the quirk of the real `readEntries`: it yields a page at a
 * time (Chrome caps a page at 100) and signals the end with an empty array,
 * so a reader that calls it once silently sees only the first page. A fake
 * that returned everything in the first batch would pass a one-call
 * implementation just as happily, and the pagination loop is the part of this
 * module most likely to be rewritten by someone who does not know the quirk.
 */
function dirEntry(name: string, children: unknown[]): unknown {
  return {
    isFile: false,
    isDirectory: true,
    name,
    createReader: () => {
      let next = 0;
      return {
        readEntries: (ok: (entries: unknown[]) => void) => {
          ok(next < children.length ? [children[next++]] : []);
        },
      };
    },
  };
}

/** A DataTransfer offering `items` with entries (a real folder drag). Carries
 * `types` for the same reason `fileTransfer` does: a folder drag advertises
 * 'Files' too, and a fixture that did not would be silently skipped by the
 * window-level guard if anyone ever dispatched one at it. */
function entryTransfer(entries: unknown[]): unknown {
  return {
    items: entries.map((e) => ({ webkitGetAsEntry: () => e })),
    files: [],
    types: ['Files'],
  };
}

/** A DataTransfer with files only — a browser without entry support, and
 * what an `<input type="file">` produces. `types` is what the window-level
 * guard reads: a real file drag always advertises 'Files', and it is the
 * only way to tell one from a drag of selected text. */
function fileTransfer(files: File[]): unknown {
  return { items: [], files, types: ['Files'] };
}

/** A drag of selected text — from another tab, or from this page's own
 * fields. No files, so nothing for this screen to import. */
function textTransfer(): unknown {
  return { items: [], files: [], types: ['text/plain'] };
}

describe('WelcomePage', () => {
  let http: HttpTestingController;
  let navigate: MockInstance<Router['navigate']>;
  let fixture: ComponentFixture<WelcomePage>;
  let el: HTMLElement;

  const q = (sel: string) => el.querySelector(sel) as HTMLElement | null;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [WelcomePage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    navigate.mockResolvedValue(true);
  });

  /** The screen's work is promise-based and the app is zoneless, so
   * whenStable alone can run before an awaited request has resolved: a
   * macrotask tick first lets the promise chain finish. */
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** Mounts the screen and answers its examples request. */
  async function mount(examples: ExampleSummary[] = []): Promise<void> {
    fixture = TestBed.createComponent(WelcomePage);
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne('/api/session/examples').flush({ examples });
    await settle();
  }

  /** Dispatches a drop on the drop zone. jsdom has no DragEvent worth using,
   * and `dataTransfer` is not settable on an Event, so it is defined on. */
  async function drop(transfer: unknown): Promise<void> {
    const event = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: transfer });
    q('[data-drop-zone]')!.dispatchEvent(event);
    await settle();
  }

  const FAIRFAX: ExampleSummary = {
    id: 'fairfax-old-town',
    title: 'Old Town Fairfax',
    description: 'Six stops',
  };

  it('offers a button per example and opens one', async () => {
    await mount([FAIRFAX]);

    const button = q('[data-example="fairfax-old-town"]');
    expect(button?.textContent).toContain('Old Town Fairfax');
    button!.click();
    await settle();

    const req = http.expectOne('/api/session/examples/fairfax-old-town');
    expect(req.request.method).toBe('POST');
    req.flush({ open: true, title: 'Old Town Fairfax', stopCount: 6 });
    await settle();

    expect(navigate).toHaveBeenCalledWith(['/edit']);
  });

  it('reads correctly with no examples configured', async () => {
    // The state every author but this one is in: no example button at all,
    // and the two ways in that do not depend on content still offered.
    await mount([]);

    expect(el.querySelectorAll('[data-example]').length).toBe(0);
    expect(q('[data-drop-zone]')).toBeTruthy();
    expect(q('[data-new-tour]')).toBeTruthy();
    expect(q('[data-new-title]')).toBeTruthy();
    expect(q('[data-browse]')).toBeTruthy();
    expect(q('[data-error]')).toBeNull();
  });

  it('creates a new tour from a title and goes to the editor', async () => {
    await mount([]);

    const title = q('[data-new-title]') as HTMLInputElement;
    // Typed with stray whitespace: the title is slugged into the tour's id,
    // so it is trimmed before it is sent. (This assertion used to live in
    // the editor's empty-state spec, which went away with the empty state.)
    title.value = '  Clifton  ';
    title.dispatchEvent(new Event('input'));
    await settle();
    q('[data-new-tour]')!.click();
    await settle();

    const req = http.expectOne('/api/session/new');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ title: 'Clifton' });
    req.flush({ open: true, title: 'Clifton' });
    await settle();

    expect(navigate).toHaveBeenCalledWith(['/edit']);
  });

  it('reattaches a tour by its recovery key and goes to the editor', async () => {
    await mount([]);

    const input = q('[data-recovery-key-input]') as HTMLInputElement;
    // Typed the way it is copied off paper: stray spaces, capitals.
    input.value = '  0123456789ABCDEF ';
    input.dispatchEvent(new Event('input'));
    await settle();
    q('[data-reattach]')!.click();
    await settle();

    const req = http.expectOne('/api/session/reattach');
    expect(req.request.body).toEqual({ key: '0123456789abcdef' });
    req.flush({ open: true, title: 'Lost', recoveryKey: '0123456789abcdef' });
    await settle();

    expect(navigate).toHaveBeenCalledWith(['/edit']);
  });

  it("shows the backend's refusal of a recovery key and stays put", async () => {
    await mount([]);

    const input = q('[data-recovery-key-input]') as HTMLInputElement;
    input.value = '0123456789abcdef';
    input.dispatchEvent(new Event('input'));
    q('[data-reattach]')!.click();
    await settle();

    http
      .expectOne('/api/session/reattach')
      .flush(
        { detail: 'there is no tour with that recovery key' },
        { status: 404, statusText: 'Not Found' },
      );
    await settle();

    expect(q('[data-error]')?.textContent).toContain('there is no tour with that recovery key');
    expect(navigate).not.toHaveBeenCalled();
    expect((q('[data-reattach]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('does not send an empty recovery key', async () => {
    await mount([]);
    q('[data-reattach]')!.click();
    await settle();
    http.expectNone('/api/session/reattach');
  });

  it('sends a dropped Tour.TSP to the bundle route', async () => {
    await mount([]);

    await drop(fileTransfer([new File(['z'], 'Tour.TSP')]));

    const req = http.expectOne('/api/session/import');
    expect(((req.request.body as FormData).get('file') as File).name).toBe('Tour.TSP');
    req.flush({ open: true, title: 'Imported' });
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/edit']);
  });

  it('recognises bundle names by extension, case-insensitively', () => {
    for (const yes of ['tour.tsp', 'Tour.TSP', 'old.zip', 'a/b.Zip']) {
      expect(isBundleName(yes), yes).toBe(true);
    }
    for (const no of ['tour.json', 'tsp', 'x.tsp.json']) {
      expect(isBundleName(no), no).toBe(false);
    }
  });

  it('names the .tsp when two bundles are dropped together', () => {
    const file = (rel: string) => ({ rel, file: new File(['z'], rel) });
    expect(sortDrop([file('a.tsp'), file('b.tsp')]).problem).toBe(
      'A packaged bundle has to be dropped on its own. Drop just the .tsp.',
    );
    expect(sortDrop([file('a.zip'), file('b.zip')]).problem).toBe(
      'A packaged bundle has to be dropped on its own. Drop just the .zip.',
    );
  });

  it('still imports a drop with a stray .tsp export sitting in it', () => {
    const file = (rel: string) => ({ rel, file: new File(['z'], rel) });
    const sorted = sortDrop([file('tour.json'), file('media/a.jpg'), file('keep.tsp')]);
    expect(sorted.skipped).toContain('keep.tsp');
    expect(sorted.problem).toBeNull();
    expect(sorted.parts.length).toBe(2);
  });

  it('sends a dropped .zip to the bundle route', async () => {
    await mount([]);
    const zip = new File(['z'], 'tour.zip', { type: 'application/zip' });

    await drop(fileTransfer([zip]));

    const req = http.expectOne('/api/session/import');
    const sent = (req.request.body as FormData).get('file') as File;
    expect(sent.name).toBe('tour.zip');
    req.flush({ open: true, title: 'Imported' });
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/edit']);
  });

  it('sends dropped loose files with their relative paths', async () => {
    await mount([]);

    await drop(fileTransfer([filed('tour.json'), filed('media/pano/p.jpg')]));

    const req = http.expectOne('/api/session/import-files');
    const names = (req.request.body as FormData).getAll('files').map((f) => (f as File).name);
    // The nested path survives: it is the only channel by which media/pano/
    // keeps its directory, and the repository's own tour needs it.
    expect(names).toEqual(['tour.json', 'media/pano/p.jpg']);
    req.flush({ open: true, title: 'Loose' });
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/edit']);
  });

  it('walks a dropped folder through its entries', async () => {
    await mount([]);

    await drop(
      entryTransfer([
        fileEntry('tour.json'),
        dirEntry('media', [dirEntry('pano', [fileEntry('p.jpg')]), fileEntry('court.jpg')]),
      ]),
    );

    const req = http.expectOne('/api/session/import-files');
    const names = (req.request.body as FormData).getAll('files').map((f) => (f as File).name);
    expect(names).toEqual(['tour.json', 'media/pano/p.jpg', 'media/court.jpg']);
  });

  it('files a loose media file that was dropped on its own under media/', async () => {
    await mount([]);

    await drop(fileTransfer([new File(['{}'], 'tour.json'), new File(['x'], 'court.jpg')]));

    const req = http.expectOne('/api/session/import-files');
    const names = (req.request.body as FormData).getAll('files').map((f) => (f as File).name);
    expect(names).toEqual(['tour.json', 'media/court.jpg']);
  });

  it('skips files that are not image or audio and names them', async () => {
    // The manifest.json landmine, in the UI this time. `cp content/media/*`
    // sweeps in manifest.json, and the loose-file route refuses it outright
    // — correctly, it is the backend's defence in depth — so the filter has
    // to run here, before the post, or the author gets a refusal instead of
    // a notice and the whole drop is lost.
    await mount([]);

    await drop(
      fileTransfer([filed('tour.json'), filed('media/court.jpg'), filed('media/manifest.json')]),
    );

    const req = http.expectOne('/api/session/import-files');
    const names = (req.request.body as FormData).getAll('files').map((f) => (f as File).name);
    expect(names).toEqual(['tour.json', 'media/court.jpg']);
    expect(q('[data-skipped]')?.textContent).toContain('media/manifest.json');
    expect(q('[data-error]')).toBeNull();

    req.flush({ open: true, title: 'Loose' });
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/edit']);
  });

  it('posts nothing when every dropped file was skipped', async () => {
    await mount([]);

    await drop(fileTransfer([filed('manifest.json')]));

    // An empty multipart would come back as "the drop has no tour.json",
    // which is true but unhelpful: nothing was sent at all.
    http.expectNone('/api/session/import-files');
    expect(q('[data-skipped]')?.textContent).toContain('manifest.json');
    expect(q('[data-error]')?.textContent).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('sends files chosen through the browse link', async () => {
    await mount([]);
    const input = q('[data-picker]') as HTMLInputElement;
    const clicked = vi.spyOn(input, 'click');

    q('[data-browse]')!.click();
    expect(clicked).toHaveBeenCalled();

    // jsdom's FileList is read-only, so the files are defined onto the input
    // the way the browser would have filled them in.
    Object.defineProperty(input, 'files', { value: [filed('tour.json')], writable: true });
    input.dispatchEvent(new Event('change'));
    await settle();

    http.expectOne('/api/session/import-files').flush({ open: true });
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/edit']);
  });

  it('keeps nested media paths when a folder is chosen rather than dragged', async () => {
    // The author browses instead of dragging. A plain file input hands back
    // a flat list with no paths, so the six panoramas in the repository's own
    // media/pano/ would be filed directly under media/ and the import would
    // refuse the drop for media the author believed they had supplied —
    // which is why there is a directory picker as well as a file picker.
    await mount([]);
    const input = q('[data-picker-folder]') as HTMLInputElement;
    const clicked = vi.spyOn(input, 'click');

    q('[data-browse-folder]')!.click();
    expect(clicked).toHaveBeenCalled();

    // What a directory picker gives back: every file's webkitRelativePath
    // starts with the chosen folder's own name.
    Object.defineProperty(input, 'files', {
      writable: true,
      value: [filed('fairfax/tour.json'), filed('fairfax/media/pano/p.jpg')],
    });
    input.dispatchEvent(new Event('change'));
    await settle();

    const req = http.expectOne('/api/session/import-files');
    const names = (req.request.body as FormData).getAll('files').map((f) => (f as File).name);
    expect(names).toEqual(['tour.json', 'media/pano/p.jpg']);
    req.flush({ open: true, title: 'Old Town Fairfax' });
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/edit']);
  });

  it('says so when the tour opened but the editor could not be reached', async () => {
    // The editor is a lazy chunk and the hop to it can fail on a dropped
    // connection. A tour is open by then, so every control here would 409:
    // the author needs to be told what happened, not shown the browser's
    // own "Failed to fetch dynamically imported module".
    navigate.mockRejectedValue(new Error('Failed to fetch dynamically imported module'));
    await mount([]);

    q('[data-new-tour]')!.click();
    await settle();
    http.expectOne('/api/session/new').flush({ open: true, title: 'Untitled tour' });
    await settle();

    expect(q('[data-error]')?.textContent).toMatch(/editor could not be loaded/i);
    expect(q('[data-error]')?.textContent).toMatch(/reload/i);
    // And nothing here can be used against the session that now has a tour
    // in it, nor does a progress note contradict the explanation.
    expect((q('[data-new-tour]') as HTMLButtonElement).disabled).toBe(true);
    expect((q('[data-browse]') as HTMLButtonElement).disabled).toBe(true);
    expect(q('[data-working]')).toBeNull();
  });

  it('skips a dot-prefixed sidecar instead of posting it', async () => {
    // macOS writes an AppleDouble `._court.jpg` beside the real one whenever
    // the media has been on exFAT, FAT or SMB — which is how a historian
    // moves photographs between machines. It has a .jpg extension, so an
    // extension-only filter posts it, and `loose_import._media_name` then
    // refuses THE WHOLE DROP with "a hidden file cannot be part of a tour".
    // Same failure as manifest.json, different filename.
    await mount([]);

    await drop(
      fileTransfer([filed('tour.json'), filed('media/court.jpg'), filed('media/._court.jpg')]),
    );

    const req = http.expectOne('/api/session/import-files');
    const names = (req.request.body as FormData).getAll('files').map((f) => (f as File).name);
    expect(names).toEqual(['tour.json', 'media/court.jpg']);
    expect(q('[data-skipped]')?.textContent).toContain('media/._court.jpg');
    expect(q('[data-error]')).toBeNull();
    req.flush({ open: true, title: 'Old Town Fairfax' });
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/edit']);
  });

  it('skips a file inside a dot-prefixed directory', async () => {
    await mount([]);

    await drop(
      fileTransfer([
        filed('tour.json'),
        filed('media/court.jpg'),
        filed('media/.thumbs/court.jpg'),
      ]),
    );

    const req = http.expectOne('/api/session/import-files');
    const names = (req.request.body as FormData).getAll('files').map((f) => (f as File).name);
    expect(names).toEqual(['tour.json', 'media/court.jpg']);
    expect(q('[data-skipped]')?.textContent).toContain('media/.thumbs/court.jpg');
  });

  it('refuses a drop holding two tours rather than letting the server refuse it', async () => {
    await mount([]);

    await drop(
      fileTransfer([
        filed('clifton/tour.json'),
        filed('fairfax/tour.json'),
        filed('fairfax/media/court.jpg'),
      ]),
    );

    http.expectNone('/api/session/import-files');
    expect(q('[data-error]')?.textContent).toMatch(/more than one tour\.json/i);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('refuses a drop in which two files would be the same media file', async () => {
    // `media/` dragged along with its parent: both halves map to the same
    // place in the bundle, and `stage_loose_bundle` refuses the lot.
    await mount([]);

    await drop(
      fileTransfer([
        filed('tour.json'),
        filed('media/court.jpg'),
        filed('fairfax/media/court.jpg'),
      ]),
    );

    http.expectNone('/api/session/import-files');
    expect(q('[data-error]')?.textContent).toContain('media/court.jpg');
    expect(q('[data-error]')?.textContent).toMatch(/twice/i);
  });

  it('names the document to rename when a drop has no tour.json', async () => {
    // This author's own first use: HANDOFF.md has them rename
    // fairfax-old-town.json to tour.json. Dropped un-renamed, the media
    // alone would post and the server would answer "the drop has no
    // tour.json" — which reads as though it lost the files.
    await mount([]);

    await drop(fileTransfer([filed('fairfax-old-town.json'), filed('media/court.jpg')]));

    http.expectNone('/api/session/import-files');
    expect(q('[data-error]')?.textContent).toContain('fairfax-old-town.json');
    expect(q('[data-error]')?.textContent).toContain('tour.json');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not offer manifest.json as the document to rename', async () => {
    // The media folder dropped on its own. The only .json in it is the
    // pipeline's manifest, which lives INSIDE media/ and is never the tour's
    // document, so telling the author to rename it would send them to make
    // the drop worse.
    await mount([]);

    await drop(fileTransfer([filed('media/court.jpg'), filed('media/manifest.json')]));

    http.expectNone('/api/session/import-files');
    const message = q('[data-error]')?.textContent ?? '';
    expect(message).toMatch(/no tour\.json/i);
    expect(message).not.toContain('manifest.json');
  });

  it('gives up on a folder that contains itself', async () => {
    // A symlink or junction pointing at an ancestor. Without a budget the
    // walk never returns: the tab wedges with the handler pending and the
    // screen simply doing nothing, which is the worst failure on offer.
    await mount([]);
    const loop: Record<string, unknown> = {
      isFile: false,
      isDirectory: true,
      name: 'media',
    };
    loop['createReader'] = () => {
      let next = 0;
      return {
        readEntries: (ok: (entries: unknown[]) => void) => {
          ok(next++ === 0 ? [loop] : []);
        },
      };
    };

    await drop(entryTransfer([loop]));

    http.expectNone('/api/session/import-files');
    expect(q('[data-error]')?.textContent).toMatch(/could not be read/i);
  });

  it('stops a drop that misses the drop zone from navigating away', async () => {
    // Released a few pixels outside the dashed border, Chrome opens the file
    // in place of the app — on the one screen whose job is the first
    // impression. The guard is on the window, so the app survives a near miss.
    await mount([]);

    for (const type of ['dragover', 'drop']) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'dataTransfer', { value: fileTransfer([]) });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
    await settle();

    // Blocked, not silently imported from wherever it landed.
    http.expectNone('/api/session/import-files');
    http.expectNone('/api/session/import');
  });

  it('lets a drag be dropped into the new-tour title box', async () => {
    // The guard above is on the window, so it saw every drag on this screen
    // — including one released into a text field, where the browser's
    // default IS the wanted behaviour and `preventDefault` silently takes
    // away a thing every other text box on the machine does.
    await mount([]);
    const title = q('[data-new-title]')!;

    for (const type of ['dragover', 'drop']) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'dataTransfer', { value: textTransfer() });
      title.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }
  });

  it('still blocks a FILE dropped on the new-tour title box', async () => {
    // The exemption above must not cost the guarantee the guard exists for.
    // A `.zip` released on the title box is still a navigation if nothing
    // answers it — the app replaced by a download, on the one screen whose
    // job is a first impression — and the exact default for a file dropped
    // on a text input is browser-dependent. This branch has never run in a
    // browser, so it is defended by construction and not by a default.
    await mount([]);
    const title = q('[data-new-title]')!;

    for (const type of ['dragover', 'drop']) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'dataTransfer', {
        value: fileTransfer([new File(['z'], 'tour.zip')]),
      });
      title.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
  });

  it('does not offer the whole page as a drop target for a drag of text', async () => {
    // Answering `dragover` is what tells the browser "you may drop here",
    // and the browser shows the cursor to match. Answering it for a drag
    // that carries no files made the entire page look droppable, which is
    // precisely what the dashed border is there to deny.
    await mount([]);

    const over = new Event('dragover', { bubbles: true, cancelable: true });
    Object.defineProperty(over, 'dataTransfer', { value: textTransfer() });
    window.dispatchEvent(over);
    expect(over.defaultPrevented).toBe(false);
  });

  it('tells the author to drop a bundle on its own when one arrives with company', async () => {
    // A `.zip` goes to the bundle route only when the drop is exactly one
    // file, so two bundles, or a bundle with a readme beside it, fell
    // through to the loose-file path — where a `.zip` is not droppable, so
    // it landed in `skipped`, `parts` came out empty, and the author read
    // "Nothing in that drop can be part of a tour" about the single most
    // supported way in.
    await mount([]);

    await drop(fileTransfer([new File(['z'], 'tour.zip'), new File(['r'], 'readme.txt')]));

    http.expectNone('/api/session/import');
    http.expectNone('/api/session/import-files');
    expect(q('[data-error]')?.textContent).toMatch(/on its own/i);
    expect(q('[data-error]')?.textContent).not.toMatch(/nothing in that drop/i);
  });

  it('says the same about a bundle dropped beside loose media', async () => {
    await mount([]);

    await drop(fileTransfer([filed('tour.zip'), filed('media/court.jpg')]));

    http.expectNone('/api/session/import-files');
    expect(q('[data-error]')?.textContent).toMatch(/on its own/i);
  });

  it('still imports a drop that works with a stray export sitting in it', async () => {
    // The flip side, and the reason the bundle advice replaces a refusal
    // rather than becoming one: keeping last week's export beside the
    // working folder is an ordinary thing to do, and that drop imports.
    await mount([]);

    await drop(fileTransfer([filed('tour.json'), filed('media/court.jpg'), filed('backup.zip')]));

    const req = http.expectOne('/api/session/import-files');
    const names = (req.request.body as FormData).getAll('files').map((f) => (f as File).name);
    expect(names).toEqual(['tour.json', 'media/court.jpg']);
    expect(q('[data-skipped]')?.textContent).toContain('backup.zip');
    expect(q('[data-error]')).toBeNull();
  });

  it('does not blame the media allow-list for a file the hidden rule left out', async () => {
    // `belongsInATour` enforces two rules and the notice gave one reason for
    // both. `._court.jpg` IS a .jpg, so an author reading "a tour's media
    // folder may hold only images and audio" about that exact filename was
    // being told something untrue about their own file.
    await mount([]);

    await drop(
      fileTransfer([filed('tour.json'), filed('media/court.jpg'), filed('media/._court.jpg')]),
    );

    http.expectOne('/api/session/import-files');
    const notice = q('[data-skipped]')?.textContent ?? '';
    expect(notice).toContain('media/._court.jpg');
    expect(notice).not.toMatch(/only images and audio/i);
  });

  it('shows the backend message when opening an example conflicts', async () => {
    await mount([FAIRFAX]);

    q('[data-example="fairfax-old-town"]')!.click();
    await settle();
    http
      .expectOne('/api/session/examples/fairfax-old-town')
      .flush(
        { detail: 'a tour is already open; close it first' },
        { status: 409, statusText: 'Conflict' },
      );
    await settle();

    expect(q('[data-error]')?.textContent).toContain('a tour is already open; close it first');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows the backend message when a new tour conflicts', async () => {
    // Another tab opened something between the probe and this click.
    await mount([]);

    q('[data-new-tour]')!.click();
    await settle();
    http
      .expectOne('/api/session/new')
      .flush({ detail: 'a tour is already open' }, { status: 409, statusText: 'Conflict' });
    await settle();

    expect(q('[data-error]')?.textContent).toContain('a tour is already open');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows the backend message when an import is refused', async () => {
    await mount([]);

    await drop(fileTransfer([new File(['z'], 'junk.zip')]));
    http
      .expectOne('/api/session/import')
      .flush({ detail: 'that .zip has no tour.json' }, { status: 400, statusText: 'Bad Request' });
    await settle();

    // Verbatim: three tasks' worth of effort went into these messages, and a
    // generic "import failed" would throw all of it away.
    expect(q('[data-error]')?.textContent).toContain('that .zip has no tour.json');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('links the five guides, in order, each opening in a new tab', async () => {
    await mount([]);

    const links = [...q('[data-guides]')!.querySelectorAll('a')] as HTMLAnchorElement[];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(GUIDES.map((g) => guideHref(g.slug)));
    expect(links.map((a) => a.textContent?.trim())).toEqual(GUIDES.map((g) => g.title));
    for (const a of links) {
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toContain('noopener');
    }
    expect(el.textContent).not.toMatch(/not written yet/i);
  });

  it('leaves a space between guide links, so the line can wrap between them', async () => {
    // Angular drops whitespace-only text between elements, and each link is
    // `nowrap`: without a real space the five run together as one unbreakable
    // word and spill out of the column instead of wrapping.
    await mount([]);
    // Collapsed as the browser collapses it: one space or several reads the same.
    const text = q('[data-guides]')!.textContent!.replace(/\s+/g, ' ');
    for (let i = 1; i < GUIDES.length; i++) {
      expect(text).toContain(`${GUIDES[i - 1].title} ${GUIDES[i].title}`);
    }
  });

  it('is headed by the name and the logo', async () => {
    await mount([]);
    expect(q('h1')?.textContent?.trim()).toBe('Toursprout');
    expect(q('img[data-logo]')?.getAttribute('src')).toBe('favicon.png');
  });

  it('offers a .tsp in the drop zone and never mentions .zip', async () => {
    await mount([]);
    const zone = q('[data-drop-zone]')!.textContent!;
    expect(zone).toContain('.tsp');
    expect(zone).not.toContain('.zip');
  });

  it('puts a tree either side, each with its own order of marks', async () => {
    await mount([]);
    const trees = fixture.debugElement.queryAll(By.directive(SproutTree));
    expect(trees.map((t) => t.nativeElement.getAttribute('data-tree'))).toEqual(['left', 'right']);
    const marks = trees.map((t) => (t.componentInstance as SproutTree).marks());
    expect(marks[0]).toEqual(['text', 'image', 'sound', 'pin']);
    expect(marks[1]).toEqual(['sound', 'pin', 'text', 'image']);
  });

  it('labels the rows, offering a finished tour only when there is one', async () => {
    await mount([FAIRFAX]);
    const labels = () =>
      [...el.querySelectorAll('[data-row-label]')].map((l) => l.textContent?.trim());
    expect(labels()).toEqual(['Start an empty tour', 'Recover a tour', 'See a finished tour']);
    expect(q('[data-example="fairfax-old-town"]')?.textContent).toMatch(
      /Old Town Fairfax\s*Open →/,
    );
  });

  it('leaves the finished-tour row out when there are no examples', async () => {
    await mount([]);
    const labels = [...el.querySelectorAll('[data-row-label]')].map((l) => l.textContent?.trim());
    expect(labels).toEqual(['Start an empty tour', 'Recover a tour']);
    expect(q('[data-new-tour]')).toBeTruthy();
    expect(q('[data-reattach]')).toBeTruthy();
  });

  it('shows an error without re-growing the trees or locking the controls', async () => {
    await mount([]);
    const before = [...el.querySelectorAll('app-sprout-tree')];
    expect(before.length).toBe(2);

    await drop(fileTransfer([new File(['z'], 'junk.zip')]));
    http
      .expectOne('/api/session/import')
      .flush({ detail: 'that .zip has no tour.json' }, { status: 400, statusText: 'Bad Request' });
    await settle();

    expect(q('[data-error]')).toBeTruthy();
    for (const tree of before) expect(tree.isConnected).toBe(true);
    expect([...el.querySelectorAll('app-sprout-tree')]).toEqual(before);
    expect((q('[data-new-tour]') as HTMLButtonElement).disabled).toBe(false);
  });
});
