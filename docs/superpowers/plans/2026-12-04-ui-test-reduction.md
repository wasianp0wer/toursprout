# UI test reduction: 564 → ≤100 component tests

## Goal

Component tests should check behavior, not copy or styling. Cut the component/DOM specs
from 564 tests to **100 or fewer**. Do this by deleting brittle or low-value tests and merging
tests that cover the same thing. The logic specs are out of scope: document-ops, tour-store,
theme, autosave, footprint, the API clients, geo, arrival, panorama math, real-tour content
checks, etc. Leave them untouched.

## Rules for every task

**Delete:**
- Assertions on exact copy, such as headings, button labels, help text or placeholder wording.
- Assertions on CSS classes, inline styles, colours, sizes, or CSS file contents.
- Assertions on markup structure or element order that a user can't observe as behavior.
- Duplicates: several cases of the same code path, and edge cases that the logic specs already
  cover (document-ops, editor-store, etc.).

**Keep, merging into as few tests as possible:**
- What happens on user interaction: clicks, typing, keyboard, and drag that change store state
  or emit outputs.
- Conditional rendering that depends on state (shown/hidden/disabled).
- Data binding: values from the tour document show up. Matching on the *data* value is fine;
  matching on fixed UI copy is not.
- Accessibility semantics a user depends on: roles, accessible names that exist, focus moves,
  dialog open/close.
- Routing and navigation.

**Selectors:** query by role, aria attribute, form-control name/type, or existing ids and
attributes. Do not query by exact visible copy. **Do not change production code.** Do not
edit shared helpers (`test-builders.ts`, `fake-viewer.ts`, …). If a helper is no longer used,
leave it in place.

A single test may hold several related `expect`s. That is the intended way to merge tests.
Each test still needs a descriptive name that states a behavior.

**Done when:** each file is at or under its budget, the full `make frontend-test` suite is green,
and the logic specs are unchanged.

## Tasks

All five tasks are **parallel-safe**: each owns a disjoint set of spec files, and none touches
shared files. None depends on another. Each one runs in its own worktree and is merged back
one at a time, with the full suite run after each merge.

| Task | Files (current → budget) | Subtotal |
|---|---|---|
| A | `editor/inspector-pane.spec.ts` (96→14) | 14 |
| B | `editor/outline-pane.spec.ts` (65→10), `editor/omeka-panel.spec.ts` (17→3), `editor/close-dialog.spec.ts` (9→3) | 16 |
| C | `editor/edit-panorama-pane.spec.ts` (39→7), `editor/edit-map-pane.spec.ts` (31→6), `editor/media-field.spec.ts` (31→5), `editor/theme-dialog.spec.ts` (39→5), `editor/editor-palette.spec.ts` (17→0, **delete file**: it asserts colours in CSS files) | 23 |
| D | `editor/editor-page.spec.ts` (28→6), `welcome/welcome-page.spec.ts` (45→6), `welcome/sprout-tree.spec.ts` (10→1), `entry/entry-page.spec.ts` (20→4), `guides/guide-page.spec.ts` (9→2), `app.spec.ts` (8→3) | 22 |
| E | `viewer/viewer-page.spec.ts` (30→6), `stop/stop-panel.spec.ts` (25→5), `panorama/panorama-pane.spec.ts` (24→5), `map/map-pane.spec.ts` (9→2), `core/sprout-loader.spec.ts` (7→1, drop the `styles.css` rules block), `viewer/icon-loader.spec.ts` (5→1) | 20 |

Total budget: 95, which leaves 5 tests of slack under 100.

A test-first step doesn't apply here, because this work removes tests and adds no production
code. The checks that replace it are the per-file counts and a green full suite after every merge.
