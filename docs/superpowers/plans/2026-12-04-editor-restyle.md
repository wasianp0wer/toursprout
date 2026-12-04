# Editor Light Restyle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the editor from the dark amber workspace to the landing page's light look (white, leaf green, bark, EB Garamond + Libre Franklin), using colour names defined once.

**Architecture:** Define the palette as `--ed-*` custom properties on `app-editor-page` in `frontend/src/styles.css`. Replace every hard-coded colour in the editor stylesheets with `var(--ed-*)`. A new file-reading spec guards that no editor stylesheet keeps an old dark colour and that every `--ed-*` read is defined.

**Tech Stack:** Angular 22, plain component CSS, Vitest via `npx ng test --watch=false` (run from `frontend/`).

**Spec:** `docs/superpowers/specs/2026-12-04-editor-restyle-design.md`

## Global Constraints

- Palette, with exact values: `--ed-bg #fff`, `--ed-raised #faf9f6`, `--ed-ink #1d1d1b`, `--ed-muted #6b6a66`, `--ed-line #dedbd2`, `--ed-field-edge #8a877f`, `--ed-leaf #6cb04a` (decoration only, never text), `--ed-leaf-text #3f7a27`, `--ed-leaf-pale #eef5e8`, `--ed-bark #8c5e4b`, `--ed-error #b3261e`.
- Scrim: `rgba(29, 29, 27, 0.45)`. `color-scheme: light`.
- Type: Libre Franklin (`'Libre Franklin', system-ui, sans-serif`) for the interface. EB Garamond 600 (`'EB Garamond', Georgia, serif`) for the tour title and dialog `h2`s.
- No markup, layout or behaviour changes; every `data-*` hook stays. Do not touch `welcome/`, `guides/`, `entry/`, `viewer/`, `map/map-pane.css`, `panorama/panorama-pane.css`, `theme-preview.css`, or `core/theme.ts` (those are the published viewer and tour themes, where `#e8b04b` is legitimately the Nocturne accent).
- Text/background pairs must meet 4.5:1, and control edges 3:1. Use only the pairs listed in the spec's palette table.
- Comments in this codebase explain *why*. When a comment cites an old colour or "dark", update it rather than leaving it stale.

## Review Focus

1. **Global button rules beating pane rules:** the shared `:where()` block in `styles.css` has specificity notes. Recolouring must keep the hover/disabled/focus states visible on white (the hover border can't stay `#9aa0ab`-ish grey on white; use `--ed-leaf-text`). This is checked in the Task 4 browser pass.
2. **Selected outline row:** `--ed-leaf-pale` background with `--ed-leaf-text` text (4.69:1). Task 1's guard covers the colours; Task 4 checks it by eye.
3. **The address dropdown and Omeka panel float over content:** they need the raised surface, a `--ed-line` border and a light shadow (`rgba(29,29,27,0.12)`), not the 0.5 black shadow. This is in Task 1.
4. **Map overlays on light OSM tiles:** the selected marker, footprint and rotation handle must stay findable. Task 3 states the values; Task 4 checks them in the running app.
5. **Old colours hiding in `rgba()`:** `rgba(15, 17, 20, …)` and `rgba(10, 12, 15, …)` are the old near-black. The guard test forbids them too.

---

### Task 1: Palette, shared controls, header and sidebar

**Files:**
- Create: `frontend/src/app/editor/editor-palette.spec.ts`
- Modify: `frontend/src/styles.css` (the editor block starting "Editor form controls, shared by…", about line 125 to the end)
- Modify: `frontend/src/app/editor/editor-page.css`, `outline-pane.css`, `inspector-pane.css`, `omeka-panel.css`, `media-field.css`

**Interfaces:**
- Produces: the `--ed-*` custom properties (names above) declared in one rule `app-editor-page { … }` in `styles.css`, and `editor-palette.spec.ts` with an exported-in-file `const RESTYLED: string[]` list of stylesheet paths that Tasks 2 and 3 append to.

- [ ] **Step 1: Write the failing test** `editor-palette.spec.ts`, reading files with `readFileSync(join(process.cwd(), f), 'utf8')` as `theme-dialog.spec.ts` does.
  - `RESTYLED = ['src/app/editor/editor-page.css', 'src/app/editor/outline-pane.css', 'src/app/editor/inspector-pane.css', 'src/app/editor/omeka-panel.css', 'src/app/editor/media-field.css']`
  - `OLD = ['#0f1114','#e8b04b','#c9ccd3','#1c2026','#343a44','#171a1f','#9aa0ab','#e8825b','#15181d','#2a2f38','#3a3f48','#1b1e24','#ecebe6','#5c3a30','#7fb069','rgba(15, 17, 20','rgba(10, 12, 15','rgba(0, 0, 0, 0.5)']`
  - `it.each(RESTYLED)('%s keeps none of the dark palette')`: lowercase the file and expect it not to contain each entry of `OLD`.
  - `it('defines the editor palette in styles.css')`: extract the `app-editor-page {…}` rule body from `src/styles.css` and expect each `--ed-name: value` pair from Global Constraints to be present.
  - `it('editor stylesheets read only defined --ed- names')`: every `var(--ed-…)` in `RESTYLED` and in the `styles.css` editor block is one of the 11 defined names.
  - `it('the shared editor controls are light')`: the `styles.css` text from "Editor form controls" to the end contains `color-scheme: light`, does not contain `color-scheme: dark`, and contains none of `OLD`.
- [ ] **Step 2: Run it.** `npx ng test --watch=false --include src/app/editor/editor-palette.spec.ts`. Expected: FAIL. The palette rule is missing, and the old hexes are found in each file.
- [ ] **Step 3: Implement.** Add the palette rule. Recolour the shared block: inputs on `--ed-bg` with a `--ed-field-edge` border and `--ed-ink` text; labels `--ed-muted`; buttons on `--ed-bg` with a `--ed-field-edge` border and `--ed-ink` text; hover border `--ed-leaf-text`; focus ring `--ed-leaf-text`. In `editor-page.css`: host `--ed-bg`/`--ed-ink`, Libre Franklin; tour title in EB Garamond 600 with `--ed-ink`; description `--ed-muted`; header links and close-tour `--ed-leaf-text`; autosave status `--ed-bark`; fatal `--ed-error`; hover/focus edge on the title inputs `--ed-line`. In the outline: options row background `--ed-bg`; tooltip `--ed-raised` with a `--ed-line` border; the selected row as above; disabled border `--ed-line`; `.defaults` box `--ed-raised` with a `--ed-line` border. In the inspector: dropdown per Review Focus 3; hover row `--ed-leaf-pale` with `--ed-leaf-text`; `.override` `--ed-bark`. Omeka panel: `--ed-raised` with a `--ed-line` border. Notes are `--ed-muted` and errors `--ed-error` everywhere.
- [ ] **Step 4: Run the new spec and the full suite.** Both PASS (baseline 1031 tests).
- [ ] **Step 5: Commit** "Give the editor the landing page's palette: header and sidebar".

### Task 2: The two dialogs

**Files:** Modify `frontend/src/app/editor/close-dialog.css`, `theme-dialog.css`, and `editor-palette.spec.ts` (append both paths to `RESTYLED`).

**Interfaces:** Consumes Task 1's `--ed-*` names and `RESTYLED`.

- [ ] **Step 1:** Append the two paths to `RESTYLED`. Run the spec. Expected: FAIL on those two files.
- [ ] **Step 2: Implement.** Scrim `rgba(29, 29, 27, 0.45)`. Panels `--ed-bg` with a `--ed-line` border, `--ed-ink` text, and a soft shadow. `h2` in EB Garamond 600 `--ed-ink`. Lead and acknowledge text `--ed-muted`. `.primary` is `--ed-leaf-text` background with `#fff` text. `.kept` `--ed-leaf-text`. `.failed` `--ed-error`. `.quiet` has an `--ed-field-edge` border and `--ed-ink` text. `.danger` has `--ed-error` text and border. Theme-dialog surfaces follow the same mapping. The miniature (`theme-preview.css`) stays as it is.
- [ ] **Step 3:** Run the spec and the full suite. Both PASS.
- [ ] **Step 4: Commit** "Light dialogs for theme and closing".

### Task 3: Map and panorama panes

**Files:** Modify `frontend/src/app/editor/edit-map-pane.css`, `edit-panorama-pane.css`, and `editor-palette.spec.ts` (append both).

**Interfaces:** Consumes Task 1's `--ed-*` names and `RESTYLED`.

- [ ] **Step 1:** Append the paths. Run the spec. Expected: FAIL.
- [ ] **Step 2: Implement.**
  - Empty pane backgrounds: `--ed-raised`, with a `--ed-line` border.
  - Attribution: `rgba(255, 255, 255, 0.8)` background, `--ed-muted` text.
  - Selected marker: `--ed-leaf-text`. The unselected marker stays `#2f7fd4` with a white ring.
  - Footprint stroke: `--ed-bark`.
  - Rotation handle: `--ed-error` border on white.
  - Stop-location ring: `--ed-ink` 3px border, `rgba(29, 29, 27, 0.15)` fill, and a `#fff` 1px halo instead of the black one.
  - Pano dot: `#5bc98a` with a `#fff` ring. The wedge stays `#5bc98a`. (These greens aren't in the forbidden list. They're map markers, not text.)
  - Panorama controls: `rgba(255, 255, 255, 0.95)` background, `--ed-line` border, `--ed-ink` text, `.keys` `--ed-muted`, buttons `--ed-leaf-text` with `#fff` text, range accent `--ed-leaf-text`. Errors and empty text use `--ed-error` and `--ed-muted` on a `rgba(255, 255, 255, 0.9)` chip so they read over imagery.
- [ ] **Step 3:** Run the spec and the full suite. Both PASS.
- [ ] **Step 4: Commit** "Recolour the editor's map and street-view overlays for the light editor".

### Task 4: Browser check (coordinator)

Depends on Tasks 1–3. Run the app (the `run` skill, or `npm start` with the backend), open a tour in the editor, and screenshot and check: the header; the outline with a selected stop; the open toolbar menu and tooltip; the inspector with the address dropdown open; the Omeka panel; the media field; the theme dialog; the close dialog; the map with a selected stop, footprint and rotation handle on OSM tiles; the panorama with its controls. Fix anything unreadable or lost on the imagery (with a test first if it's a colour in a guarded file). Record the check and the contrast list in the final commit message, as `6c1eb01` did.
