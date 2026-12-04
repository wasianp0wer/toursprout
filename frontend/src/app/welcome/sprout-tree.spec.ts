import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SproutTree, resetGrowthForTests, type Mark } from './sprout-tree';

/** Mounts one tree on its own, as a fixture of its own. */
async function mountTree(side: 'left' | 'right', marks: readonly Mark[]): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(SproutTree);
  fixture.componentRef.setInput('side', side);
  fixture.componentRef.setInput('marks', marks);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

/** Both trees in one render, the way the welcome page creates them. */
@Component({
  imports: [SproutTree],
  template: `
    <app-sprout-tree side="left" [marks]="['text', 'image', 'sound', 'pin']" />
    <app-sprout-tree side="right" [marks]="['sound', 'pin', 'text', 'image']" />
  `,
})
class BothTrees {}

/** What each mark's `use` points at, in slot order. */
function markHrefs(host: HTMLElement): (string | null)[] {
  return [...host.querySelectorAll('[data-mark] use')].map((u) => u.getAttribute('href'));
}

describe('SproutTree', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    resetGrowthForTests();
    TestBed.configureTestingModule({ imports: [SproutTree, BothTrees] });
  });

  it('draws four leaves and puts the marks on them in slot order', async () => {
    const host = await mountTree('left', ['text', 'image', 'sound', 'pin']);

    expect(host.querySelectorAll('[data-leaf]').length).toBe(4);
    expect(host.querySelectorAll('[data-mark]').length).toBe(4);
    const hrefs = markHrefs(host);
    ['text', 'image', 'sound', 'pin'].forEach((mark, i) => {
      // `#m-<mark>`, suffixed with this tree's own id so that two trees on
      // one page never share (and so never fight over) an element id.
      expect(hrefs[i]).toMatch(new RegExp(`^#m-${mark}-`));
    });
    expect(host.getAttribute('data-tree')).toBe('left');
    expect(host.classList.contains('mirror')).toBe(false);
  });

  it('draws each branch by its real length, not a rescaled one', async () => {
    // `pathLength="1"` made Chrome rescale the dash every frame, and the
    // rounding blinked the growing tip for a single frame at a time. Each
    // branch carries its measured length (Chrome's getTotalLength) instead.
    const host = await mountTree('left', ['text', 'image', 'sound', 'pin']);
    const branches = [...host.querySelectorAll<SVGPathElement>('.branch')];

    expect(branches.length).toBe(4);
    expect(branches.map((b) => b.getAttribute('pathLength'))).toEqual([null, null, null, null]);
    expect(branches.map((b) => b.style.getPropertyValue('--len'))).toEqual(['440', '156', '116', '98']);
  });

  it('points every use at a definition inside its own svg', async () => {
    const host = await mountTree('left', ['text', 'image', 'sound', 'pin']);
    const svg = host.querySelector('svg')!;

    for (const use of svg.querySelectorAll('use')) {
      const id = use.getAttribute('href')!.slice(1);
      expect(svg.querySelector(`[id="${id}"]`), id).toBeTruthy();
    }
  });

  it('mirrors the right tree but turns every mark back the right way round', async () => {
    const host = await mountTree('right', ['sound', 'pin', 'text', 'image']);

    expect(host.classList.contains('mirror')).toBe(true);
    expect(host.getAttribute('data-tree')).toBe('right');
    const marks = [...host.querySelectorAll('[data-mark]')];
    expect(marks.length).toBe(4);
    for (const mark of marks) expect(mark.getAttribute('transform')).toBe('scale(-1 1)');
    expect(markHrefs(host).map((h) => /^#m-(\w+)-/.exec(h!)?.[1]))
      .toEqual(['sound', 'pin', 'text', 'image']);
  });

  it('does not un-mirror the marks on the left tree', async () => {
    const host = await mountTree('left', ['text', 'image', 'sound', 'pin']);
    for (const mark of host.querySelectorAll('[data-mark]')) {
      expect(mark.getAttribute('transform')).toBeNull();
    }
  });

  it('is hidden from assistive technology', async () => {
    const host = await mountTree('left', ['text', 'image', 'sound', 'pin']);
    expect(host.getAttribute('aria-hidden')).toBe('true');
  });

  it('gives two trees on one page ids that do not collide', async () => {
    const fixture = TestBed.createComponent(BothTrees);
    fixture.detectChanges();
    await fixture.whenStable();
    const ids = [...(fixture.nativeElement as HTMLElement).querySelectorAll('[id]')].map((e) => e.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('grows once per visit: the first tree does, a later one does not', async () => {
    const first = await mountTree('left', ['text', 'image', 'sound', 'pin']);
    expect(first.classList.contains('grow')).toBe(true);

    const second = await mountTree('left', ['text', 'image', 'sound', 'pin']);
    expect(second.classList.contains('grow')).toBe(false);
  });

  it('drops grow once the growth is over, so hiding and showing does not replay it', async () => {
    // A panel hidden below 52rem cancels its animations, and they would start
    // again from nothing when it is shown. Without `grow` there is nothing
    // to restart: the finished drawing is all that is left.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const fixture = TestBed.createComponent(BothTrees);
    fixture.detectChanges();
    const trees = [...(fixture.nativeElement as HTMLElement).querySelectorAll('app-sprout-tree')];
    expect(trees.map((t) => t.classList.contains('grow'))).toEqual([true, true]);

    // The left tree's last mark is still popping at 2.9s...
    vi.advanceTimersByTime(2800);
    fixture.detectChanges();
    expect(trees.map((t) => t.classList.contains('grow'))).toEqual([true, true]);

    // ...and the right tree's, 0.3s behind, is done by 3.2s.
    vi.advanceTimersByTime(600);
    fixture.detectChanges();
    expect(trees.map((t) => t.classList.contains('grow'))).toEqual([false, false]);
  });

  it('grows both trees when they arrive in the same render', async () => {
    // The left and right trees are created together on page load, and the
    // right one's growth is the left one's, 0.3s later: "once per visit"
    // must not mean "once per tree".
    const fixture = TestBed.createComponent(BothTrees);
    fixture.detectChanges();
    await fixture.whenStable();
    const trees = [...(fixture.nativeElement as HTMLElement).querySelectorAll('app-sprout-tree')];
    expect(trees.map((t) => t.classList.contains('grow'))).toEqual([true, true]);
  });
});
