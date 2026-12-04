import { Component, DestroyRef, afterNextRender, computed, inject, input, signal } from '@angular/core';

/** The four marks a leaf can carry: what a tour is made of. */
export type Mark = 'text' | 'image' | 'sound' | 'pin';

/**
 * Whether the trees have already grown in this visit.
 *
 * Module-level on purpose: it outlives any one welcome page, so a page that is
 * torn down and made again without a reload shows grown trees instead of
 * growing them a second time. A full page load starts the module afresh, and
 * that is the one time the growth is meant to play.
 */
let grownThisVisit = false;

/** Clears the once-per-visit flag. Tests only: each wants a fresh visit. */
export function resetGrowthForTests(): void {
  grownThisVisit = false;
}

/**
 * How long the growth lasts, from the first render: the last mark pops at
 * 2.35s for 0.55s, and the right tree runs 0.3s behind (3.2s), plus a margin.
 */
const GROWTH_MS = 3300;

/** Hands each tree on the page its own id prefix. */
let nextTree = 0;

/**
 * One of the two trees beside the welcome page: a bark trunk with three side
 * branches and four leaves, each leaf carrying a white mark. Decoration only,
 * so the host is `aria-hidden` and takes no pointer events.
 *
 * The geometry is copied from the approved mockup
 * (`docs/superpowers/specs/2026-12-03-landing-mockup.html`, its
 * `<template id="tree">` and `<defs>`), and nothing about its proportions is
 * meant to change. The right tree is the same drawing mirrored by CSS, so it
 * grows from the bottom-right corner; its marks are flipped back by a
 * `scale(-1 1)` of their own, because a backwards speaker or pin reads as a
 * mistake rather than a reflection.
 *
 * **Ids.** The marks and the leaf are `<use>`d from a `<defs>` inside each
 * tree's own svg, and every id carries a per-instance suffix. Two trees on one
 * page with the same ids would be invalid, and a `use` would resolve to
 * whichever tree came first in the document — so removing that tree would
 * blank the other one's marks.
 *
 * **Fill.** The leaf `use` and the mark `use`s are coloured through their own
 * classes, never through a descendant selector on the popping group: the
 * mockup's `.lf use { fill: leaf }` caught the marks too and turned them green.
 *
 * **Growth.** It plays once per visit (see `grownThisVisit`), on the trees
 * created in the first render. Both the left and the right tree arrive in
 * that render, so the flag is set only after it, not by whichever tree is
 * constructed first. Without the `grow` class, and under
 * `prefers-reduced-motion: reduce`, the tree is drawn in its final state.
 *
 * `grow` comes off again once the growth is over (`GROWTH_MS`). It has to:
 * below 52rem the panels are `display: none`, which cancels a CSS animation,
 * and showing them again would restart it from nothing — a second growth in
 * the same visit, from nothing more than resizing the window.
 */
@Component({
  selector: 'app-sprout-tree',
  templateUrl: './sprout-tree.html',
  styleUrl: './sprout-tree.css',
  host: {
    'aria-hidden': 'true',
    '[attr.data-tree]': 'side()',
    '[class.mirror]': "side() === 'right'",
    '[class.grow]': 'grow()',
  },
})
export class SproutTree {
  readonly side = input.required<'left' | 'right'>();
  /** One mark per leaf, in slot order a–d. */
  readonly marks = input.required<readonly Mark[]>();

  protected readonly grow = signal(!grownThisVisit);
  private readonly uid = `t${++nextTree}`;
  private readonly destroyRef = inject(DestroyRef);

  /** The un-mirror transform, on the right tree only. */
  protected readonly markTransform = computed(() => (this.side() === 'right' ? 'scale(-1 1)' : null));

  /** Mark positions in the tree's own coordinates, slots a–d, each with the
   * delay of its pop: one per leaf, after the leaves have opened. */
  protected readonly slots = [
    { x: 343, y: 318, delay: '2.05s' },
    { x: 25, y: 250, delay: '2.15s' },
    { x: 194, y: 212, delay: '2.25s' },
    { x: 312, y: 194, delay: '2.35s' },
  ] as const;

  constructor() {
    afterNextRender(() => {
      grownThisVisit = true;
      if (!this.grow()) return;
      const done = setTimeout(() => this.grow.set(false), GROWTH_MS);
      this.destroyRef.onDestroy(() => clearTimeout(done));
    });
  }

  /** This tree's id for a definition, `m-text` becoming `m-text-t1`. */
  protected id(name: string): string {
    return `${name}-${this.uid}`;
  }

  protected ref(name: string): string {
    return `#${this.id(name)}`;
  }
}
