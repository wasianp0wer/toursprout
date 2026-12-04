import { describe, expect, it } from 'vitest';
import { isBundleName, sortDrop } from './dropped-files';

describe('isBundleName', () => {
  it('recognises bundle names by extension, case-insensitively', () => {
    for (const yes of ['tour.tsp', 'Tour.TSP', 'old.zip', 'a/b.Zip']) {
      expect(isBundleName(yes), yes).toBe(true);
    }
    for (const no of ['tour.json', 'tsp', 'x.tsp.json']) {
      expect(isBundleName(no), no).toBe(false);
    }
  });
});

describe('sortDrop', () => {
  const file = (rel: string) => ({ rel, file: new File(['z'], rel) });

  it('names the .tsp when two bundles are dropped together', () => {
    expect(sortDrop([file('a.tsp'), file('b.tsp')]).problem).toBe(
      'A packaged bundle has to be dropped on its own. Drop just the .tsp.',
    );
    expect(sortDrop([file('a.zip'), file('b.zip')]).problem).toBe(
      'A packaged bundle has to be dropped on its own. Drop just the .zip.',
    );
  });

  it('still imports a drop with a stray .tsp export sitting in it', () => {
    const sorted = sortDrop([file('tour.json'), file('media/a.jpg'), file('keep.tsp')]);
    expect(sorted.skipped).toContain('keep.tsp');
    expect(sorted.problem).toBeNull();
    expect(sorted.parts.length).toBe(2);
  });
});
