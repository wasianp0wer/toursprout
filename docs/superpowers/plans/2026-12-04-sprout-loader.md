# Sprout and Tour-Icon Loaders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the corner "Loading…" text and the dark in-between screens:
- a growing-sprout loader on white for the authoring screens;
- a ring around the tour's icon, in the tour's own colours, on published sites. Those colours are written into the published page.

**Architecture:**
- Two small standalone Angular components: `SproutLoader` in `core/` and `IconLoader` in `viewer/`. Each is an inline SVG with CSS keyframes, coloured by `--loader-*` custom properties.
- Publishing gains `set_boot_colours`. It writes `--boot-paper`, `--boot-accent` and `--boot-muted` onto the published `<html>` tag. The values come from query parameters that the editor's Publish link computes with the existing `resolveTheme`.

**Tech Stack:** Angular 22 with Vitest (`cd frontend && npx ng test --watch=false`), FastAPI with pytest (`cd backend && uv run pytest -q`) and ruff (`cd backend && uv run ruff check app tests`).

**Spec:** `docs/superpowers/specs/2026-12-04-sprout-loader-design.md`

## Global Constraints

- Authoring colours: bark `#8c5e4b` (stem), leaf `#6cb04a` (decoration only, never text), muted `#6b6a66` (text, 5.41:1 on white), ink `#1d1d1b`, white `#fff`. Font: `'Libre Franklin', system-ui, sans-serif`.
- Query parameter names: `paper`, `accent` and `muted`.
- HTML custom property names: `--boot-paper`, `--boot-accent` and `--boot-muted`.
- Each value must match `^#[0-9a-f]{6}$`. If any value is missing or malformed, none of the three is written.
- Accessibility: the label is `<p role="status">`, and the SVG is `aria-hidden="true"`. Under `@media (prefers-reduced-motion: reduce)`, the sprout is drawn grown and still, and the arc stands still.
- Labels, verbatim:
  - "Opening the editor…" (editor)
  - "Opening…" (welcome deferred placeholder)
  - "Waiting for the tour service…" (entry, after 5s)
  - "Loading the tour…" (viewer)
  - The entry page's probing loader shows no visible label. Its status text is a visually hidden "Loading…".
- Keep every existing `data-*` hook. The publish link keeps `data-publish` and `download`.
- On published pages (`html[data-published]`), `body` keeps the dark fallback: `background: var(--boot-paper, #14161a)`. Everywhere else, `body` is `#fff` with `#1d1d1b` text.
- Comments explain *why*. Update every comment you make stale.

## Review Focus

1. **A malformed or hostile query value reaching the HTML,** for example `paper=red;background:url(x)` or `"><script>`. It must be dropped by the hex check, never escaped-and-written. Task 1 tests this.
2. **An old publish link with no query parameters** must still publish a working site, with no `style` added. Task 1 tests this.
3. **The viewer's own tokens hiding the boot colours.** The viewer sets `--paper` and the other tokens on its host, so the loader must read `--boot-*` first. Task 3 tests that the loader's CSS reads `var(--boot-accent, var(--accent))`.
4. **The probing loader on a fast backend.** It must not block the welcome page or delay the viewer. It sits outside the hidden viewer slot, as `.waiting` does today. Task 2 tests that it disappears once the decision is made.
5. **The theme changing in the editor after load.** The Publish `href` must be computed (a signal or computed value), not captured once. Task 3 tests that a theme change updates the `href`.

---

### Task 1: Write boot colours into the published page (backend) — parallel-safe with Task 2

**Files:**
- `backend/app/publish.py` (new `set_boot_colours`; `build_site` gets `boot_colours: tuple[str, str, str] | None = None`)
- `backend/app/main.py` (`publish_site` reads `paper`, `accent` and `muted` as optional query strings)
- `backend/tests/test_publish.py`
- `backend/tests/test_api.py`, if route tests live there

**Interfaces:**
- Produces `set_boot_colours(html: str, paper: str, accent: str, muted: str) -> str`.
  - It adds `style="--boot-paper: P; --boot-accent: A; --boot-muted: M"` to the first `<html>` tag, appending to an existing `style` if there is one.
  - It returns `html` unchanged if any value fails `^#[0-9a-f]{6}$`. Lowercase input only: do not normalise.
- `GET /api/session/publish?paper=&accent=&muted=` passes the triple through only when all three are present.

- [ ] **Step 1: Write the failing tests.**
  - `test_boot_colours_are_written_onto_the_html_tag`: the three properties appear in the `<html>` tag of the zip's `index.html`, and `data-published` is still there.
  - `test_a_malformed_boot_colour_drops_all_three`, parametrised over `red`, `#FFF`, `#12345g`, `#123456;x:y` and `"><script>`: no `--boot-` text anywhere in `index.html`.
  - `test_publishing_without_boot_colours_adds_no_style`.
  - A route test: a `GET` with the three parameters yields a zip whose `index.html` has them.
- [ ] **Step 2: Run them and confirm they fail.** `cd backend && uv run pytest -q tests/test_publish.py`. Expected: they fail because `set_boot_colours` and the parameter don't exist yet.
- [ ] **Step 3: Implement** in the same style as `set_icon` and `mark_published`, and extend the module docstring ("Publishing reads two fields…") to mention the colours.
- [ ] **Step 4: Run the tests.** The full backend suite (873 tests at baseline) and ruff both pass.
- [ ] **Step 5: Commit.** "Write the tour's boot colours into the published page".

### Task 2: SproutLoader, and the authoring screens — parallel-safe with Task 1

**Files:**
- Create `frontend/src/app/core/sprout-loader.ts`, `.css` and `.spec.ts`. A `.html` file is optional; an inline template is fine.
- Modify:
  - `frontend/src/app/editor/editor-page.html`, `editor-page.css` and `editor-page.spec.ts`
  - `frontend/src/app/entry/entry-page.html`, `entry-page.css`, `entry-page.ts` (imports) and `entry-page.spec.ts`
  - `frontend/src/styles.css`, the `body` rules
  - `frontend/src/app/viewer/viewer-page.spec.ts`, only if its hex-literal count in styles.css changes

**Interfaces:** Produces `SproutLoader`: standalone, selector `app-sprout-loader`, `label = input<string>('')`.
- An empty label renders a visually hidden "Loading…" status.
- Host CSS: `display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.75rem; min-height: 100vh;`.
- Colours: `--loader-stem` (default `#8c5e4b`), `--loader-leaf` (default `#6cb04a`) and `--loader-text` (default `#6b6a66`).
- Mark-up hooks: `data-loader="sprout"` on the host and `data-loader-label` on the `<p>`.

- [ ] **Step 1: Write the failing tests.**
  - `sprout-loader.spec.ts`:
    - the label renders in `p[role=status]`;
    - an empty label gives a visually hidden "Loading…";
    - the svg has `aria-hidden="true"`;
    - the component css (read with `readFileSync`, as `theme-dialog.spec.ts` does) contains `prefers-reduced-motion: reduce`.
  - `editor-page.spec.ts` "shows the loading state": expect `[data-loader="sprout"]` and the text "Opening the editor".
  - `entry-page.spec.ts`:
    - while probing, `[data-loader="sprout"]` is present outside `[data-viewer]`, and is gone once the decision is made;
    - after `WAITING_NOTICE_MS`, `[data-waiting]` carries the loader with "Waiting for the tour service…";
    - the `@defer` placeholder is the loader with "Opening…". Test that only if the existing spec style can reach the placeholder. If not, say so in the report.
  - A styles.css test (put it in `sprout-loader.spec.ts`): `html[data-published] body` uses `var(--boot-paper, #14161a)`, and the unscoped `body` rule has `#fff`.
- [ ] **Step 2: Run them and confirm they fail.**
- [ ] **Step 3: Implement.**
  - The sprout: a bark stem path drawn with `stroke-dasharray`/`stroke-dashoffset`, and two leaf paths that scale up from the stem, the second about 0.15s behind. A cycle of about 1.8s with a hold and a fade, looping.
  - Replace the text loaders in the editor and entry templates, and remove their now-unused `.loading`, `.pending` and `.waiting` colour rules. Keep the `.waiting` fixed positioning and the `[data-waiting]` hook.
  - The entry page's `[data-broken]` text becomes `#b3261e` on white.
  - styles.css: change `body` to `background: #fff; color: #1d1d1b;` and add `html[data-published] body { background: var(--boot-paper, #14161a); color: #ecebe6; }` with a why-comment.
- [ ] **Step 4: Run the tests.** The full frontend suite (1048 at baseline on main) passes.
- [ ] **Step 5: Commit.** "Grow a sprout while the authoring screens load".

### Task 3: IconLoader in the viewer, and the colours on the Publish link — depends on Tasks 1 and 2

**Files:**
- Create `frontend/src/app/viewer/icon-loader.ts`, `.css` and `.spec.ts`.
- Modify:
  - `frontend/src/app/viewer/viewer-page.html`, `viewer-page.css`, `viewer-page.ts` (imports) and `viewer-page.spec.ts`
  - `frontend/src/app/editor/editor-page.ts`, `editor-page.html` and `editor-page.spec.ts`

**Interfaces:**
- Consumes Task 1's parameter names (`paper`, `accent`, `muted`) and CSS names (`--boot-*`).
- Consumes `resolveTheme` from `core/theme.ts`.
- Produces `IconLoader`: selector `app-icon-loader`, `label = input<string>('')`, host `data-loader="icon"`.
  - It reads `document.head.querySelector('link[rel~="icon"]')?.getAttribute('href') ?? 'favicon.png'` once, in the constructor, through `inject(DOCUMENT)`.
  - It renders `<img alt="" data-loader-icon>` at 56px inside an 80px SVG ring: a track circle (`--loader-track`) and an arc (`--loader-ring`) rotating once every 1.2s. Then `p[role=status][data-loader-label]`.

- [ ] **Step 1: Write the failing tests.**
  - `icon-loader.spec.ts`: with a `<link rel="icon" href="tour-data/media/abc">` in the head, the img `src` ends with `tour-data/media/abc`; with no link, it shows `favicon.png`; the label is the status; the svg is aria-hidden; the css has reduced motion.
  - `viewer-page.spec.ts` "shows the loading state": `[data-loader="icon"]` with "Loading the tour", and the viewer css contains `var(--boot-accent, var(--accent))`, `var(--boot-muted, var(--muted))` and `var(--boot-paper, var(--paper))`.
  - `editor-page.spec.ts`:
    - `[data-publish]`'s `href` is `/api/session/publish?paper=…&accent=…&muted=…`, with the draft's `resolveTheme(draft.theme)` values URL-encoded;
    - after `setThemePreset` (or an override) changes the draft, the `href` changes to match.
- [ ] **Step 2: Run them and confirm they fail.**
- [ ] **Step 3: Implement.**
  - Viewer: put the loader in the not-ready branch, in place of `<p class="loading">`, with the `--loader-*` mapping in `viewer-page.css`. While loading, the viewer host's background is `var(--boot-paper, var(--paper))`.
  - Editor: add a `computed` publish href built from `resolveTheme(this.store.draft()?.theme)` with `URLSearchParams`, and bind it with `[href]`.
- [ ] **Step 4: Run the tests.** The full frontend suite passes.
- [ ] **Step 5: Commit.** "Circle the tour's icon while a tour loads, in its own colours".

### Task 4: Browser check (coordinator) — depends on Tasks 1–3

Build the app, then capture each moment with headless Chromium against the server on :8000:
- the probing sprout on `/`;
- "Opening the editor…" on `/edit`;
- `/view` with the ring around the Toursprout logo;
- a published zip of the example tour with an icon set and a light preset. Unzip it, serve it statically, throttle `tour-data/` to see the ring around the icon in the tour's colours, and confirm the `<html>` tag carries the `--boot-*` values.

Record the check in the final commit message.
