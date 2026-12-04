import { describe, expect, it, beforeEach } from 'vitest';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SproutTree, resetGrowthForTests } from './sprout-tree';

/** Both trees in one render, the way the welcome page creates them. */
@Component({
  imports: [SproutTree],
  template: `
    <app-sprout-tree side="left" [marks]="['text', 'image', 'sound', 'pin']" />
    <app-sprout-tree side="right" [marks]="['sound', 'pin', 'text', 'image']" />
  `,
})
class BothTrees {}

describe('SproutTree', () => {
  beforeEach(() => {
    resetGrowthForTests();
    TestBed.configureTestingModule({ imports: [BothTrees] });
  });

  it('is hidden from assistive technology, and two trees on a page resolve every mark within their own svg', async () => {
    const fixture = TestBed.createComponent(BothTrees);
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const trees = [...host.querySelectorAll('app-sprout-tree')];
    expect(trees.length).toBe(2);

    for (const tree of trees) {
      expect(tree.getAttribute('aria-hidden')).toBe('true');
      const svg = tree.querySelector('svg')!;
      expect(svg.querySelectorAll('[data-mark] use').length).toBe(4);
      for (const use of svg.querySelectorAll('use')) {
        const id = use.getAttribute('href')!.slice(1);
        expect(svg.querySelector(`[id="${id}"]`), id).toBeTruthy();
      }
    }
    // Ids that collided would let one tree's marks point into the other.
    const ids = [...host.querySelectorAll('[id]')].map((e) => e.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
