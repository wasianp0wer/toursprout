# Landing Page, Guides and `.tsp` Bundles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A logo-styled welcome page with growing trees, five in-app Markdown guides reachable from the landing page and the editor, and tour bundles exported as `.tsp`.

**Architecture:** Guides are `.md` files under `frontend/src/guides/`, imported as text through an esbuild loader and rendered with `marked` on a lazy `/guides/:slug` route that published sites cannot match. The welcome page is restyled in place. The trees are a small standalone SVG component, so the page's behaviour and its test hooks stay where they are. The `.tsp` change is a rename at the edges: the export filename and content type, the close dialog's filename, and the drop routing. The archive format does not change.

**Tech Stack:** Angular 22 (standalone, signals), Vitest via `@angular/build:unit-test`, FastAPI + pytest, `marked`, Playwright (browser check only).

**Spec:** `docs/superpowers/specs/2026-12-03-landing-and-guides-design.md`. The visual reference is `docs/superpowers/specs/2026-12-03-landing-mockup.html`.

## Global Constraints

- **Test-first:** every task starts with a failing spec and runs it red before writing code.
- **Done means:** `make check` is green before a task is marked done.
- **Test hooks stay** on the welcome page: `data-drop-zone`, `data-browse`, `data-browse-folder`, `data-picker`, `data-picker-folder`, `data-new-title`, `data-new-tour`, `data-recovery-key-input`, `data-reattach`, `data-example="<id>"`, `data-working`, `data-skipped`, `data-error`, `data-guides`.
- **Colours:**
  - leaf `#6cb04a` and bark `#8c5e4b` are for decoration only;
  - the pale panel is `#eef5e8`;
  - text, link and button-fill colours reach **WCAG AA 4.5:1 on white**, using a darker leaf around `#3f7a27`.
- **Fonts:** EB Garamond and Libre Franklin, already self-hosted in `frontend/src/styles.css`. No outside font requests.
- **Guide order and slugs:** `getting-started`, `stops-and-narration`, `placing-a-photograph`, `finding-panoramas`, `publishing-your-tour`.
- **Guide titles:** "Getting started", "Stops and narration", "Placing a photograph", "Finding panoramas", "Publishing your tour".
- **Guides open in a new tab** (`target="_blank" rel="noopener"`), from both the landing page and the editor.
- **Bundle name:** the export is `<tour id>.tsp`, sent as `application/octet-stream`. Publish stays `<tour id>-site.zip`.
- **`.zip` in the interface:** the interface never shows `.zip` for a bundle. A dropped `.zip` still imports.
- **Toolchain:** run everything through `make`, which pins Node 24. Ambient `node` is v25 and Angular rejects it.
- **Before every dispatch and every commit,** check the branch with `git branch --show-current`. The work belongs on `feature/landing-and-guides`, or on a task worktree branched from it.

## Review Focus

1. **An upper-case or mixed-case `Tour.TSP` / `old.ZIP` dropped alone.** Expected: imports as a bundle. Test in Task 2.
2. **A `.tsp` dropped beside other files, or two bundles together.** Expected: the refusal names the extension actually dropped ("Drop just the .tsp.") and never says ".zip" for a `.tsp`. Test in Task 2.
3. **`/guides`, `/guides/` or `/guides/nope`.** Expected: the list of guides, not a blank page or the viewer. Test in Task 3.
4. **`/guides/getting-started` on a published site (`<html data-published>`).** Expected: the viewer, not the guides. Test in Task 3.
5. **An error message appearing while the trees animate, or the welcome page mounted a second time in one visit.** Expected: the trees don't replay. The controls are never disabled, hidden, or covered by the art during the animation. Test in Task 4.

---

## Task order and parallelism

| Task | Depends on | Files (summary) | Parallel-safe with |
|---|---|---|---|
| 1 `.tsp` export | none | `backend/app/main.py`, `backend/tests/test_session_api.py`, `editor/close-dialog.ts(.spec)` | 2, 3 |
| 2 `.tsp` drop routing | none | `welcome/welcome-page.ts`, `welcome/dropped-files.ts`, their specs | 1, 3 |
| 3 Guides infrastructure + editor link | none | `package.json`, `package-lock.json`, `angular.json`, `app.routes.ts`, `guides/*`, `editor/editor-page.html(.spec)` | 1, 2 |
| 4 Landing redesign | 2, 3 | `welcome/welcome-page.{html,css,ts,spec.ts}`, `welcome/sprout-tree.ts(.spec)` | none |
| 5 Guide content, browser check, docs | 1–4 | `frontend/src/guides/*.md`, `docs/*.md`, small fixes the check turns up | none |

- **Tasks 1–3** run at the same time, each in its own worktree branched from `feature/landing-and-guides`, and merge back one at a time with `make check` after each merge.
- **Only Task 3** touches the lockfile and `angular.json`.
- **Task 1** touches `close-dialog.ts`; **Task 3** touches `editor-page.html`. These are different files.

---

### Task 1: Export bundles as `.tsp`

**Files:**
- Modify: `backend/app/main.py:874-881` (export route: filename, media type)
- Modify: `backend/tests/test_session_api.py:210-224` (`test_export_then_import_round_trips`)
- Modify: `frontend/src/app/editor/close-dialog.ts:8,25` (`BUNDLE_NAME`, docstring)
- Modify: `frontend/src/app/editor/close-dialog.spec.ts:100`

**Interfaces:** Produces nothing other tasks consume. Task 5's guides describe the `.tsp` file.

- [ ] **Step 1: Write the failing backend tests** in `test_session_api.py`:
  - `test_export_then_import_round_trips` now asserts:
    - `blob.headers["content-type"] == "application/octet-stream"`;
    - `'filename="' in blob.headers["content-disposition"]` and the header ends with `.tsp"`;
    - the import posts `files={"file": ("t.tsp", blob.content, "application/octet-stream")}` and gets 200.
  - New `test_a_zip_named_bundle_still_imports`: the same export, posted as `("old.zip", blob.content, "application/zip")` with `force=true`, gets 200 and the title round-trips.
- [ ] **Step 2: Run them and confirm they fail.** Run `cd backend && uv run pytest -q tests/test_session_api.py -k "round_trips or zip_named"`. Expected: FAIL on the content-type assertion. The `.zip` test may already pass, which is fine: it pins backward compatibility.
- [ ] **Step 3: Change the export route** so the file is named `f"{session.tour().id}.tsp"` with `media_type="application/octet-stream"`. Update its comment to say the archive is a zip and the name is `.tsp` so it isn't confused with *Publish site*. Leave the import route alone unless the test shows it rejects `.tsp`.
- [ ] **Step 4: Write the failing frontend test.** In `close-dialog.spec.ts:100`, expect `download: 'tour.tsp'`. Also assert the button text contains `Download tour.tsp`.
- [ ] **Step 5: Run it and confirm it fails.** Run `make frontend-test`. Expected: FAIL, `'tour.zip'` received.
- [ ] **Step 6: Set `BUNDLE_NAME = 'tour.tsp'`** and fix the docstring's *Download tour.zip*.
- [ ] **Step 7: Run `make check`.** Expected: all green.
- [ ] **Step 8: Commit** with the message "Export tour bundles as .tsp".

### Task 2: Route a dropped `.tsp` (or `.zip`) to the bundle import

**Files:**
- Modify: `frontend/src/app/welcome/welcome-page.ts:191-199` (`ingest`)
- Modify: `frontend/src/app/welcome/dropped-files.ts:111-123` (`problemWith`)
- Test: `frontend/src/app/welcome/welcome-page.spec.ts`, plus `dropped-files.spec.ts` if one exists (otherwise test through `sortDrop` in the welcome spec, following the file's existing pattern)

**Interfaces:**
- Produces: `export function isBundleName(rel: string): boolean` in `dropped-files.ts`. It is true for a name ending in `.tsp` or `.zip`, case-insensitively. Task 4 doesn't need it; `ingest` and `problemWith` both use it.

- [ ] **Step 1: Write the failing tests:**
  - `isBundleName`: `'tour.tsp'`, `'Tour.TSP'`, `'old.zip'` and `'a/b.Zip'` are true; `'tour.json'`, `'tsp'` and `'x.tsp.json'` are false.
  - In the welcome spec, dropping a single `Tour.TSP` calls `importBundle` with that file, mirroring the existing single-`.zip` test.
  - `problemWith` / `sortDrop`, with `tour.json` + `media/a.jpg` + `keep.tsp`:
    - the skipped notice lists `keep.tsp`;
    - the drop still imports, as the existing `.zip` case does;
    - with only `a.tsp` + `b.tsp`, the message is exactly `'A packaged bundle has to be dropped on its own. Drop just the .tsp.'`.
  - The same two-bundle case with `.zip` files keeps `Drop just the .zip.`
- [ ] **Step 2: Run them and confirm they fail.** Run `make frontend-test`. Expected: FAIL, `isBundleName` not exported and the `.TSP` drop not routed.
- [ ] **Step 3: Implement `isBundleName`** and use it in `ingest` and `problemWith`. The message names the extension of the first skipped bundle, lower-cased. Update the comments that say "A single `.zip`" to say "a single bundle (`.tsp`, or an older `.zip`)".
- [ ] **Step 4: Run `make check`.** Expected: green.
- [ ] **Step 5: Commit** with the message "Accept .tsp bundles on the welcome screen".

### Task 3: Guides route, renderer, registry, and the editor's Guides link

**Files:**
- Modify: `frontend/package.json`, `frontend/package-lock.json` (add `marked` as a dependency, via `cd frontend && npm install marked` under the Makefile's Node; run with `PATH` set as in the `Makefile`)
- Modify: `frontend/angular.json` (add `"loader": { ".md": "text" }` to the application builder's `options`)
- Create: `frontend/src/guides/{getting-started,stops-and-narration,placing-a-photograph,finding-panoramas,publishing-your-tour}.md`, each a placeholder of `# <Title>` plus one line "Coming soon." (Task 5 writes them)
- Create: `frontend/src/app/guides/guides.ts` (registry), `frontend/src/app/guides/md.d.ts` (`declare module '*.md' { const text: string; export default text; }`)
- Create: `frontend/src/app/guides/guide-page.ts`, `.html`, `.css`, `.spec.ts`
- Modify: `frontend/src/app/app.routes.ts` (two routes before `**`, plus the published guard), `frontend/src/app/app.spec.ts` or a routes spec, following the existing pattern
- Modify: `frontend/src/app/editor/editor-page.html:19-21`, `editor-page.spec.ts`

**Interfaces:**
- Produces, in `guides/guides.ts`:
  ```ts
  export interface Guide { readonly slug: string; readonly title: string; readonly markdown: string }
  export const GUIDES: readonly Guide[];          // the five, in the Global Constraints order
  export function guideBySlug(slug: string | null | undefined): Guide | undefined;
  ```
- Produces the routes `guides` and `guides/:slug`, both `loadComponent` → `GuidePage`, both with `canMatch: [() => !isPublishedPage(inject(DOCUMENT))]`.
- Produces the GuidePage hooks:
  - `data-guide-body`: the rendered Markdown;
  - `data-guide-nav`: the list of all five, with the current one carrying `aria-current="page"`;
  - `data-guide-prev`, `data-guide-next`: absent at the ends;
  - `data-guide-index`: the list shown for no slug or an unknown slug.
- Produces the editor hook `data-guides-link`.

- [ ] **Step 1: Write the failing registry test** in `guides/guides.spec.ts`:
  - the slugs equal the Global Constraints order exactly, and so do the titles;
  - each `markdown` starts with `# ` followed by its title;
  - `guideBySlug('finding-panoramas')?.title === 'Finding panoramas'`;
  - `guideBySlug('nope')`, `guideBySlug('')` and `guideBySlug(null)` are all `undefined`.
- [ ] **Step 2: Run it and confirm it fails,** then implement the registry, the loader entry, `md.d.ts` and the placeholder files, and get it green.
  - **If `ng test` does not honour the loader:** the unit-test builder is expected to inherit the build target's options. If it doesn't, say so in the task report and add the loader to the `test` target's options. Do not stub the guides.
- [ ] **Step 3: Write the failing GuidePage tests:**
  - with route param `stops-and-narration`, `[data-guide-body] h1` reads "Stops and narration";
  - `[data-guide-nav] [aria-current="page"]` is that guide;
  - prev links to `/guides/getting-started` and next to `/guides/placing-a-photograph`;
  - the first guide has no `[data-guide-prev]` and the last has no `[data-guide-next]`;
  - with no param, or `nope`, `[data-guide-index]` lists five links in order and `[data-guide-body]` is absent;
  - Markdown with a list, a link, `**bold**` and inline code renders as `ul`, `a[href]`, `strong` and `code`. Use a fixture string passed through the same render function. Export it as `renderGuide(markdown: string): string` from `guide-page.ts`.
- [ ] **Step 4: Run them and confirm they fail,** then build `GuidePage` and get them green.
  - It reads `slug` with `inject(ActivatedRoute)` and `toSignal(paramMap)`, and binds `[innerHTML]` to `renderGuide(...)`, with Angular's normal sanitizing and no bypass.
  - **Header:** the logo `favicon.png` at 32px and the word "Toursprout". It is not a link.
  - **Look:** white page, reading width about `40rem`, EB Garamond headings, Libre Franklin body, darker leaf links. On wide windows the nav sits beside the text; below `52rem` it sits above.
- [ ] **Step 5: Write the failing routing tests,** using the existing route-spec pattern with `provideRouter(routes)` and `RouterTestingHarness`:
  - `/guides/getting-started` activates `GuidePage`;
  - `/guides` activates `GuidePage`;
  - with `document.documentElement.dataset.published = ''` set before navigation (and removed in `afterEach`), `/guides/getting-started` activates `ViewerPage`.
- [ ] **Step 6: Run them and confirm they fail,** then add the routes after `edit` and before `**`, extend the routes docstring with one paragraph on why the guard exists (published sites carry the whole `dist`), and get them green.
- [ ] **Step 7: Write the failing editor test.** `[data-guides-link]` exists in the header, has `href="/guides/getting-started"`, `target="_blank"`, `rel` containing `noopener`, and the text "Guides".
- [ ] **Step 8: Run it and confirm it fails,** then add the link after *Publish site*, with a one-line comment on why it opens a new tab (the editor's state stays put).
- [ ] **Step 9: Run `make check`.** Expected: green, including `ng build`. Check that the build output has a separate lazy chunk containing the guides, and that the initial bundle didn't grow by `marked`.
- [ ] **Step 10: Commit** with the message "Add in-app guides route and the editor's Guides link".

### Task 4: The new landing page

**Files:**
- Create: `frontend/src/app/welcome/sprout-tree.ts`, `sprout-tree.spec.ts`
- Modify: `frontend/src/app/welcome/welcome-page.html`, `welcome-page.css`, `welcome-page.ts` (replace `GUIDE_TITLES` with `GUIDES` from Task 3, and update the docstring)
- Modify: `frontend/src/app/welcome/welcome-page.spec.ts` (including the test at `:678`)

**Interfaces:**
- Consumes `GUIDES` from `guides/guides.ts` (Task 3) and the `.tsp` routing from Task 2.
- Produces `SproutTree`, a standalone component with selector `app-sprout-tree` and inputs:
  - `side: 'left' | 'right'` (required);
  - `marks: readonly ('text'|'image'|'sound'|'pin')[]` of length 4, in slot order a–d.

  Its host carries `aria-hidden="true"`, `data-tree="<side>"`, and the class `grow` only while the growth animation is to play.

- [ ] **Step 1: Write the failing `SproutTree` tests:**
  - rendering `side="left"` with marks `['text','image','sound','pin']` gives 4 leaves and 4 marks, each mark's `use` pointing at `#m-<mark>` in slot order;
  - `side="right"` with `['sound','pin','text','image']` gives a host with the mirror class, and every mark group carries the un-mirror transform;
  - the host has `aria-hidden="true"`;
  - **once per visit:** the first instance created gets the class `grow`. A second instance created afterwards in the same test module does not. Export `resetGrowthForTests()` to clear the module-level flag in `beforeEach`.
- [ ] **Step 2: Run them and confirm they fail,** then implement `SproutTree`. Copy the SVG geometry from the mockup's `<template id="tree">` and `<defs>`:
  - leaf path, four branch paths, four leaf transforms, mark positions `(343 318)`, `(25 250)`, `(194 212)`, `(312 194)`;
  - `viewBox="0 120 410 460"` with `preserveAspectRatio="xMinYMax meet"`;
  - the timings in the spec's animation table, with the right tree +0.3s;
  - `@media (prefers-reduced-motion: reduce)` removes every animation and shows the final state;
  - mark ids must be unique per instance, or shared through one hidden `<defs>`. Pick one, and keep the leaf fill from catching the marks (the bug the mockup hit: `.lf use` coloured them green).
- [ ] **Step 3: Write the failing welcome-page tests:**
  - `[data-guides] a` gives five links in `GUIDES` order, `href` `/guides/<slug>`, `target="_blank"`, and text equal to each title. This replaces the inert-guides test at `:678`, and "not written yet" no longer appears;
  - `h1` reads "Toursprout", and an `img` with the logo is present;
  - the drop zone text contains `.tsp` and does not contain `.zip`;
  - there are two `app-sprout-tree` elements, with `data-tree` `left` and `right`, and the right one gets marks `['sound','pin','text','image']`;
  - the rows' labels read "Start an empty tour", "Recover a tour", and, only when examples exist, "See a finished tour";
  - with no examples, that row is absent and the other rows are present;
  - every existing hook still exists, so the existing tests pass unchanged except the guides one;
  - **Review Focus 5:** trigger an error (the existing failing-import test setup). The `[data-error]` element is rendered, no tree element was re-created (keep a reference before and assert `isConnected`), and `[data-new-tour]` is not disabled unless `busy()` is set.
- [ ] **Step 4: Run them and confirm they fail,** then rebuild the template and CSS following the spec's "The landing page, as decided":
  - the `27% 1fr 27%` grid;
  - each panel holds an `::before` ellipse (`top:-25%; bottom:-25%; left:-75%; right:0; border-radius:50%`, mirrored on the right) behind `app-sprout-tree`;
  - the column is at most `520px` wide;
  - the blocks are, in order: logo (64px), `h1`, description line, drop zone, rows, then notes and guides line;
  - the `fadeup` on blocks uses opacity and transform only, never `pointer-events` or `visibility`;
  - below `52rem` the panels are `display: none`;
  - every control keeps a visible focus outline.

  Leave every behaviour comment in `welcome-page.ts` and `.html` that still describes the code. Update the ones about the guides and `.zip`.
- [ ] **Step 5: Run `make check`.** Expected: green.
- [ ] **Step 6: Check the contrast** of the chosen link and button colours against white, with a quick script or a known calculator formula. Record the ratios in the commit message body. Expected: ≥ 4.5:1.
- [ ] **Step 7: Commit** with the message "Restyle the welcome page from the logo".

### Task 5: Write the guides, check them in a browser, and update the docs

**Files:**
- Modify: the five `frontend/src/guides/*.md`
- Modify: `docs/FOR-HISTORIANS.md`, `docs/HANDOFF.md` (~249, plus any description of exported `.zip` bundles), `docs/UNVERIFIED.md` (entry 1 wording; close entries the check settles), `docs/CHANGING-THINGS.md` (new entry "Edit or add a guide")
- Modify: app code only for small, plainly-a-bug fixes found by the check, each with its own failing test first
- Create: `docs/superpowers/reviews/2026-12-03-production-checklist.md`

**Interfaces:**
- Consumes everything from Tasks 1–4.

- [ ] **Step 1: Draft the five guides** from the spec's content table and tone rules:
  - the starting material is `FOR-HISTORIANS.md`'s sections;
  - each guide begins with `# <exact title>` (the Task 3 registry test enforces this);
  - `##` headings name tasks;
  - procedures use numbered steps;
  - button labels appear in **bold**, exactly as on screen;
  - there are no "never tried in a browser" notes;
  - Getting started and Publishing your tour explain `.tsp` versus *Publish site* once each.
- [ ] **Step 2: Run the app** with `make serve` (built frontend at `http://localhost:8000`). **Chromium can't run inside the Claude Code sandbox** (`docs/ENVIRONMENT.md`), so the browser check runs with the sandbox disabled, or the coordinator asks the author to run it.
- [ ] **Step 3: Follow every numbered step of every guide in Chromium**, with a Playwright script or by hand.
  - The landing page's animation is seen once, along with its reduced-motion rendering (Playwright `reducedMotion: 'reduce'`) and its narrow window (≤ 52rem).
  - The Export bundle download is saved as `<id>.tsp`.
  - That `.tsp` dropped on the welcome page re-imports.
  - For each step, record pass, fail, or can't check locally (with the reason) in the production checklist file as you go.
- [ ] **Step 4: Resolve each failure:**
  - if it's a small bug, write a failing test, fix it, and commit separately;
  - otherwise reword the guide to match the app, if the app's behaviour is acceptable;
  - otherwise stop and report it to the coordinator.
  - Steps that can't be checked locally stay in the guide and on the checklist.
- [ ] **Step 5: Finish the production checklist**, grouped by guide and heading. Add the host-only checks:
  - sign-in prompt;
  - first-load wait;
  - Old Town Fairfax offered;
  - `.tsp` download name in Chrome and Edge;
  - the landing page's look at the reviewer's window size.
- [ ] **Step 6: Update the docs:**
  - `FOR-HISTORIANS.md` shrinks to the URL, sign-in, the recovery-key warning, report-a-problem, and one line pointing to the in-app guides. "Sending your tour back" says `.tsp`.
  - `HANDOFF.md`, `CHANGING-THINGS.md` and `UNVERIFIED.md` as listed in the spec's "Other files this touches".
- [ ] **Step 7: Run `make check`.** Expected: green.
- [ ] **Step 8: Commit** with the message "Write the guides and check them against the running app".
