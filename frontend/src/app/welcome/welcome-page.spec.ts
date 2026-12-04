import { describe, expect, it, beforeEach, vi, type MockInstance } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { WelcomePage } from './welcome-page';
import type { ExampleSummary } from '../core/session-api';
import { GUIDES, guideHref } from '../guides/guides';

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
 * so a reader that calls it once silently sees only the first page.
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

/** A DataTransfer offering `items` with entries (a real folder drag). */
function entryTransfer(entries: unknown[]): unknown {
  return {
    items: entries.map((e) => ({ webkitGetAsEntry: () => e })),
    files: [],
    types: ['Files'],
  };
}

/** A DataTransfer with files only — a browser without entry support, and
 * what an `<input type="file">` produces. `types` is what the window-level
 * guard reads: a real file drag always advertises 'Files'. */
function fileTransfer(files: File[]): unknown {
  return { items: [], files, types: ['Files'] };
}

/** A drag of selected text. No files, so nothing for this screen to import. */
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

  function type(selector: string, value: string): void {
    const input = q(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  function postedNames(url: string): { names: string[]; req: ReturnType<HttpTestingController['expectOne']> } {
    const req = http.expectOne(url);
    const names = (req.request.body as FormData).getAll('files').map((f) => (f as File).name);
    return { names, req };
  }

  const FAIRFAX: ExampleSummary = {
    id: 'fairfax-old-town',
    title: 'Old Town Fairfax',
    description: 'Six stops',
  };

  it('opens an example, starts a new tour, or reattaches by recovery key, and goes to the editor', async () => {
    // No examples configured: no example button, the other ways in remain.
    await mount([]);
    expect(el.querySelectorAll('[data-example]').length).toBe(0);
    expect(q('[data-new-tour]')).toBeTruthy();
    expect(q('[data-reattach]')).toBeTruthy();
    // The guides open in a new tab, so this screen stays where it is.
    const guides = [...q('[data-guides]')!.querySelectorAll('a')];
    expect(guides.map((a) => a.getAttribute('href'))).toEqual(GUIDES.map((g) => guideHref(g.slug)));
    for (const a of guides) expect(a.getAttribute('target')).toBe('_blank');

    // An empty recovery key is not sent.
    q('[data-reattach]')!.click();
    await settle();
    http.expectNone('/api/session/reattach');

    // New tour: the title is trimmed before it is slugged into an id.
    type('[data-new-title]', '  Clifton  ');
    q('[data-new-tour]')!.click();
    await settle();
    const created = http.expectOne('/api/session/new');
    expect(created.request.method).toBe('POST');
    expect(created.request.body).toEqual({ title: 'Clifton' });
    created.flush({ open: true, title: 'Clifton' });
    await settle();
    expect(navigate).toHaveBeenLastCalledWith(['/edit']);

    // Reattach: typed the way it is copied off paper, spaces and capitals.
    navigate.mockClear();
    await mount([]);
    type('[data-recovery-key-input]', '  0123456789ABCDEF ');
    q('[data-reattach]')!.click();
    await settle();
    const reattach = http.expectOne('/api/session/reattach');
    expect(reattach.request.body).toEqual({ key: '0123456789abcdef' });
    reattach.flush({ open: true, title: 'Lost', recoveryKey: '0123456789abcdef' });
    await settle();
    expect(navigate).toHaveBeenLastCalledWith(['/edit']);

    // Example.
    navigate.mockClear();
    await mount([FAIRFAX]);
    q('[data-example="fairfax-old-town"]')!.click();
    await settle();
    const example = http.expectOne('/api/session/examples/fairfax-old-town');
    expect(example.request.method).toBe('POST');
    example.flush({ open: true, title: 'Old Town Fairfax', stopCount: 6 });
    await settle();
    expect(navigate).toHaveBeenLastCalledWith(['/edit']);
  });

  it("shows the backend's refusal verbatim, stays put, and leaves the controls usable", async () => {
    const refusals: [string, () => Promise<void>, string, string][] = [
      ['example', async () => {
        q('[data-example="fairfax-old-town"]')!.click();
      }, '/api/session/examples/fairfax-old-town', 'a tour is already open; close it first'],
      ['new tour', async () => {
        q('[data-new-tour]')!.click();
      }, '/api/session/new', 'a tour is already open'],
      ['reattach', async () => {
        type('[data-recovery-key-input]', '0123456789abcdef');
        q('[data-reattach]')!.click();
      }, '/api/session/reattach', 'there is no tour with that recovery key'],
      ['import', async () => {
        await drop(fileTransfer([new File(['z'], 'junk.zip')]));
      }, '/api/session/import', 'that .zip has no tour.json'],
    ];
    for (const [name, act, url, detail] of refusals) {
      await mount([FAIRFAX]);
      const trees = [...el.querySelectorAll('app-sprout-tree')];
      await act();
      await settle();
      http.expectOne(url).flush({ detail }, { status: 409, statusText: 'Conflict' });
      await settle();

      expect(q('[data-error]')?.textContent, name).toContain(detail);
      expect((q('[data-new-tour]') as HTMLButtonElement).disabled, name).toBe(false);
      expect((q('[data-reattach]') as HTMLButtonElement).disabled, name).toBe(false);
      // The error does not re-grow the trees.
      expect([...el.querySelectorAll('app-sprout-tree')], name).toEqual(trees);
    }
    expect(navigate).not.toHaveBeenCalled();

    // The tour opened but the editor chunk would not load: a tour is open
    // now, so every control here would 409. Say so and lock them.
    navigate.mockRejectedValue(new Error('Failed to fetch dynamically imported module'));
    await mount([]);
    q('[data-new-tour]')!.click();
    await settle();
    http.expectOne('/api/session/new').flush({ open: true, title: 'Untitled tour' });
    await settle();
    expect(q('[data-error]')).toBeTruthy();
    expect((q('[data-new-tour]') as HTMLButtonElement).disabled).toBe(true);
    expect((q('[data-browse]') as HTMLButtonElement).disabled).toBe(true);
    expect(q('[data-working]')).toBeNull();
  });

  it('imports a dropped bundle, dropped loose files, a dropped folder, and picked files or folders', async () => {
    // A single .tsp or .zip goes to the bundle route, case-insensitively.
    for (const name of ['Tour.TSP', 'tour.zip']) {
      navigate.mockClear();
      await mount([]);
      await drop(fileTransfer([new File(['z'], name)]));
      const req = http.expectOne('/api/session/import');
      expect(((req.request.body as FormData).get('file') as File).name).toBe(name);
      req.flush({ open: true, title: 'Imported' });
      await settle();
      expect(navigate).toHaveBeenCalledWith(['/edit']);
    }

    // Loose files keep their relative paths: media/pano/ survives.
    navigate.mockClear();
    await mount([]);
    await drop(fileTransfer([filed('tour.json'), filed('media/pano/p.jpg')]));
    let sent = postedNames('/api/session/import-files');
    expect(sent.names).toEqual(['tour.json', 'media/pano/p.jpg']);
    sent.req.flush({ open: true, title: 'Loose' });
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/edit']);

    // A lone media file dropped beside tour.json is filed under media/.
    await mount([]);
    await drop(fileTransfer([new File(['{}'], 'tour.json'), new File(['x'], 'court.jpg')]));
    expect(postedNames('/api/session/import-files').names).toEqual(['tour.json', 'media/court.jpg']);

    // A dropped folder is walked through every page of its entries.
    await mount([]);
    await drop(
      entryTransfer([
        fileEntry('tour.json'),
        dirEntry('media', [dirEntry('pano', [fileEntry('p.jpg')]), fileEntry('court.jpg')]),
      ]),
    );
    expect(postedNames('/api/session/import-files').names)
      .toEqual(['tour.json', 'media/pano/p.jpg', 'media/court.jpg']);

    // The browse buttons open their pickers, and what they hand back is sent;
    // a picked folder loses its own name but keeps its nested media paths.
    for (const [button, picker, files, expected] of [
      ['[data-browse]', '[data-picker]', [filed('tour.json')], ['tour.json']],
      ['[data-browse-folder]', '[data-picker-folder]',
        [filed('fairfax/tour.json'), filed('fairfax/media/pano/p.jpg')],
        ['tour.json', 'media/pano/p.jpg']],
    ] as const) {
      navigate.mockClear();
      await mount([]);
      const input = q(picker) as HTMLInputElement;
      const clicked = vi.spyOn(input, 'click');
      q(button)!.click();
      expect(clicked, button).toHaveBeenCalled();
      // jsdom's FileList is read-only, so the files are defined onto the input.
      Object.defineProperty(input, 'files', { value: files, writable: true });
      input.dispatchEvent(new Event('change'));
      await settle();
      sent = postedNames('/api/session/import-files');
      expect(sent.names, button).toEqual(expected);
      sent.req.flush({ open: true });
      await settle();
      expect(navigate, button).toHaveBeenCalledWith(['/edit']);
    }
  });

  it('leaves out files that cannot be part of a tour, names them, and still imports the rest', async () => {
    // manifest.json is swept in by `cp content/media/*`; `._court.jpg` is a
    // macOS sidecar; `.thumbs/` is hidden; `backup.zip` is a stray export.
    // Posting any of them would get the whole drop refused by the backend.
    await mount([]);
    const left = ['media/manifest.json', 'media/._court.jpg', 'media/.thumbs/court.jpg', 'backup.zip'];
    await drop(fileTransfer([filed('tour.json'), filed('media/court.jpg'), ...left.map((p) => filed(p))]));

    const sent = postedNames('/api/session/import-files');
    expect(sent.names).toEqual(['tour.json', 'media/court.jpg']);
    const notice = q('[data-skipped]')?.textContent ?? '';
    for (const path of left) expect(notice).toContain(path);
    expect(q('[data-error]')).toBeNull();
    sent.req.flush({ open: true, title: 'Old Town Fairfax' });
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/edit']);
  });

  it('refuses a drop it can already tell will fail, without posting it', async () => {
    // A folder that contains itself (a symlink to an ancestor) must not hang.
    const loop: Record<string, unknown> = { isFile: false, isDirectory: true, name: 'media' };
    loop['createReader'] = () => {
      let next = 0;
      return {
        readEntries: (ok: (entries: unknown[]) => void) => ok(next++ === 0 ? [loop] : []),
      };
    };

    const drops: [string, unknown, string[]][] = [
      ['every file skipped', fileTransfer([filed('manifest.json')]), ['manifest.json']],
      ['two tours', fileTransfer([
        filed('clifton/tour.json'), filed('fairfax/tour.json'), filed('fairfax/media/court.jpg'),
      ]), []],
      ['the same media file twice', fileTransfer([
        filed('tour.json'), filed('media/court.jpg'), filed('fairfax/media/court.jpg'),
      ]), ['media/court.jpg']],
      // Names the un-renamed document so the author knows what to rename.
      ['no tour.json', fileTransfer([filed('fairfax-old-town.json'), filed('media/court.jpg')]),
        ['fairfax-old-town.json']],
      ['a bundle with company', fileTransfer([new File(['z'], 'tour.zip'), new File(['r'], 'readme.txt')]), []],
      ['a bundle beside loose media', fileTransfer([filed('tour.zip'), filed('media/court.jpg')]), []],
      ['a folder that contains itself', entryTransfer([loop]), []],
    ];
    for (const [name, transfer, named] of drops) {
      await mount([]);
      await drop(transfer);
      http.expectNone('/api/session/import-files');
      http.expectNone('/api/session/import');
      const message = q('[data-error]')?.textContent ?? '';
      expect(message, name).toBeTruthy();
      // Each named file shows up in the error or the skipped-files notice.
      const shown = message + (q('[data-skipped]')?.textContent ?? '');
      for (const n of named) expect(shown, name).toContain(n);
    }

    // The media folder on its own: manifest.json is never the document to rename.
    await mount([]);
    await drop(fileTransfer([filed('media/court.jpg'), filed('media/manifest.json')]));
    http.expectNone('/api/session/import-files');
    expect(q('[data-error]')?.textContent).toBeTruthy();
    expect(q('[data-error]')?.textContent).not.toContain('manifest.json');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('stops a file drop that misses the drop zone from navigating away, but lets text drags through', async () => {
    await mount([]);
    const title = q('[data-new-title]')!;
    const dispatch = (target: EventTarget, eventType: string, transfer: unknown): boolean => {
      const event = new Event(eventType, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'dataTransfer', { value: transfer });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };

    for (const eventType of ['dragover', 'drop']) {
      // A near miss with files is blocked on the window...
      expect(dispatch(window, eventType, fileTransfer([])), eventType).toBe(true);
      // ...and so is a file released on the title box.
      expect(dispatch(title, eventType, fileTransfer([new File(['z'], 'tour.zip')])), eventType).toBe(true);
      // Text may still be dropped into the title box.
      expect(dispatch(title, eventType, textTransfer()), eventType).toBe(false);
    }
    // A text drag does not make the whole page look droppable.
    expect(dispatch(window, 'dragover', textTransfer())).toBe(false);
    await settle();
    // Blocked, not silently imported from wherever it landed.
    http.expectNone('/api/session/import-files');
    http.expectNone('/api/session/import');
  });
});
