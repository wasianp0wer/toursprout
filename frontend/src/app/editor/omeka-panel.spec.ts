import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { OmekaPanel, type OmekaAdded } from './omeka-panel';
import { ToolsApi, type OmekaFile, type OmekaItem, type OmekaSearch } from '../core/tools-api';

/**
 * A fresh in-memory Storage per test. The ambient one can't be trusted: Node 25's built-in
 * `localStorage` (no --localstorage-file) shadows jsdom's and has no setItem.
 */
function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, String(v)); },
    removeItem: (k: string) => { data.delete(k); },
    clear: () => data.clear(),
  };
}
const site = { base: 'https://omeka.madelynharrington.net', title: "Madelyn's Interests and Exhibits" };

/** Shapes as the backend returns them for the live demo site (backend/tests/fixtures/omeka). */
function item(itemId: number, over: Partial<OmekaItem> = {}): OmekaItem {
  return {
    itemId, itemUrl: `${site.base}/items/show/${itemId}`, title: `Item ${itemId}`,
    description: null, creator: null, date: null, rights: null, fileCount: 1, ...over,
  };
}
const fifi = item(2, {
  title: 'John Moisant and Mademoiselle Fifi', description: 'Aviation pioneer John Moisant and his cat',
  creator: 'Unknown', date: 'August 31, 1910', rights: 'Public Domain', fileCount: 2,
});
const cats = item(3, { title: 'Medieval Cats', description: 'Medieval cats doing their jobs', creator: 'unknown' });

const jpeg: OmekaFile = {
  fileId: 2, kind: 'image', filename: 'fifi-and-moisant.jpg', thumbUrl: `${site.base}/files/thumbnails/2.jpg`,
  importable: true, reason: null, title: null, creator: null, rights: null,
};
const pdf: OmekaFile = {
  fileId: 9, kind: null, filename: 'handbill.pdf', thumbUrl: null,
  importable: false, reason: "PDF files can't be added to a tour.", title: null, creator: null, rights: null,
};
const png: OmekaFile = { ...jpeg, fileId: 3, filename: 'Screenshot 2026-09-21 200951.png' };

const page = (results: OmekaItem[], total = results.length, n = 1, rawCount = results.length): OmekaSearch =>
  ({ site, total, page: n, rawCount, results });

describe('OmekaPanel', () => {
  let tools: { omekaSearch: ReturnType<typeof vi.fn>; omekaFiles: ReturnType<typeof vi.fn>; omekaImport: ReturnType<typeof vi.fn> };
  let fixture: ReturnType<typeof TestBed.createComponent<OmekaPanel>>;
  let el: HTMLElement;
  let emitted: OmekaAdded[];

  const q = (sel: string) => el.querySelector(sel) as HTMLElement | null;
  const all = (sel: string) => Array.from(el.querySelectorAll(sel)) as HTMLElement[];
  /** Handlers are async; let their awaited promises resolve before looking. */
  const settle = async () => {
    for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 0));
    fixture.detectChanges();
  };
  const type = (sel: string, value: string) => {
    const input = q(sel) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const click = async (sel: string) => { (q(sel) as HTMLElement).click(); await settle(); };

  const create = (stopId = 'a') => {
    fixture = TestBed.createComponent(OmekaPanel);
    fixture.componentRef.setInput('stopId', stopId);
    emitted = [];
    fixture.componentInstance.added.subscribe((e) => emitted.push(e));
    el = fixture.nativeElement;
    fixture.detectChanges();
  };
  const search = async (siteUrl = 'omeka.madelynharrington.net', query = 'cat') => {
    type('[data-omeka-site]', siteUrl);
    type('[data-omeka-query]', query);
    await click('[data-omeka-search]');
  };

  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    tools = {
      omekaSearch: vi.fn().mockResolvedValue(page([fifi, cats])),
      omekaFiles: vi.fn().mockImplementation(async (_s: string, id: number) => (id === 2 ? [jpeg, pdf] : [png])),
      omekaImport: vi.fn().mockResolvedValue('fifi-abc123.jpg'),
    };
    TestBed.configureTestingModule({ imports: [OmekaPanel], providers: [{ provide: ToolsApi, useValue: tools }] });
    create();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('searches, pages through results, remembers the site, and closes on request', async () => {
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    type('[data-omeka-site]', 'omeka.madelynharrington.net');
    type('[data-omeka-query]', '   ');
    expect((q('[data-omeka-search]') as HTMLButtonElement).disabled).toBe(true);
    (q('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await settle();
    expect(tools.omekaSearch).not.toHaveBeenCalled();

    // Omeka counts 3 items; one has no files, so only 2 rows ever show.
    tools.omekaSearch
      .mockResolvedValueOnce(page([fifi], 3, 1, 2))
      .mockResolvedValueOnce(page([cats], 3, 2, 1));
    type('[data-omeka-query]', 'cat');
    await click('[data-omeka-search]');
    expect(tools.omekaSearch).toHaveBeenCalledWith('omeka.madelynharrington.net', 'cat', 1);
    expect(q('[data-omeka-item="2"]')?.textContent).toContain(fifi.title);
    await click('[data-omeka-more]');
    expect(tools.omekaSearch).toHaveBeenLastCalledWith('omeka.madelynharrington.net', 'cat', 2);
    expect(all('[data-omeka-item]').map((n) => n.getAttribute('data-omeka-item'))).toEqual(['2', '3']);
    expect(q('[data-omeka-more]')).toBeNull();

    await click('[data-omeka-close]');
    expect(closed).toBe(1);
    create();
    expect((q('[data-omeka-site]') as HTMLInputElement).value).toBe('omeka.madelynharrington.net');
  });

  it('opens an item and adds an importable file, once, for the stop current when Add was pressed', async () => {
    let resolve!: (id: string) => void;
    tools.omekaImport.mockReturnValue(new Promise<string>((r) => { resolve = r; }));
    await search();
    await click('[data-omeka-item="2"]');
    expect(tools.omekaFiles).toHaveBeenCalledWith('omeka.madelynharrington.net', 2);
    expect(q('[data-omeka-file="2"]')?.textContent).toContain(jpeg.filename);
    expect(q('[data-omeka-file="9"] [data-omeka-add]')).toBeNull();
    expect(q('[data-omeka-file="2"] [data-omeka-license]')).toBeNull();

    const add = q('[data-omeka-file="2"] [data-omeka-add]') as HTMLButtonElement;
    add.click();
    add.click();  // straight through, even if the disabled state has not rendered yet
    await settle();
    expect(add.disabled).toBe(true);
    fixture.componentRef.setInput('stopId', 'b');
    fixture.detectChanges();
    resolve('fifi-abc123.jpg');
    await settle();
    expect(tools.omekaImport).toHaveBeenCalledTimes(1);
    expect(tools.omekaImport).toHaveBeenCalledWith('omeka.madelynharrington.net', 2, 2, fifi.title);
    expect(emitted).toEqual([{
      stopId: 'a', kind: 'image', mediaId: 'fifi-abc123.jpg',
      title: fifi.title, body: fifi.description,
      credit: {
        type: 'sourced', source: site.title, url: `${site.base}/items/show/2`,
        license: 'Public Domain', creator: 'Unknown',
      },
    }]);
  });

  it('requires a licence for unrighted files and reports failures without emitting', async () => {
    tools.omekaImport.mockRejectedValueOnce(new Error('That file is larger than 25 MB, so it cannot be added.'));
    await search();
    await click('[data-omeka-item="3"]');
    const add = () => q('[data-omeka-file="3"] [data-omeka-add]') as HTMLButtonElement;
    expect(add().disabled).toBe(true);
    type('[data-omeka-file="3"] [data-omeka-license]', '   ');
    expect(add().disabled).toBe(true);
    type('[data-omeka-file="3"] [data-omeka-license]', 'CC BY 4.0');
    expect(add().disabled).toBe(false);

    await click('[data-omeka-file="3"] [data-omeka-add]');
    expect(emitted).toEqual([]);
    expect(q('[data-omeka-error]')?.textContent).toContain('larger than 25 MB');
    expect(add().disabled).toBe(false);
    await click('[data-omeka-file="3"] [data-omeka-add]');
    expect(emitted.map((e) => e.credit)).toEqual([expect.objectContaining({ license: 'CC BY 4.0' })]);

    tools.omekaSearch.mockRejectedValue(new Error('The Omeka site has its API turned off.'));
    await search('omeka.example', 'cat');
    expect(q('[data-omeka-error]')?.textContent).toContain('API turned off');
  });
});
