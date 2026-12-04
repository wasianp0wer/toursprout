# Sprout loader — design (short)

## Intent

The landing page and the editor now share the light Toursprout look. The
moments in between still look like the old app: a blank dark page while `/`
decides what to show, grey "Opening…" and "Waiting for the tour service…" on
dark, and a plain "Loading…" line in the top-left corner of the editor and
the viewer. The author wants those moments to match the new look and to have
a real loader instead of a line of text.

## Goals

- One loader, a **growing sprout**, centred on the screen with a short line
  of text under it. A bark stem rises, two leaf-green leaves unfold, then it
  fades and repeats.
- The authoring screens (`/` while deciding, the welcome page's own loading
  moment, the editor) show it on white in the Toursprout colours.
- The viewer (`/view` and published sites) shows a different loader, chosen
  by the author: an **animated ring around the tour's icon**. The ring is an
  accent-coloured arc circling the icon, with the label under it, all on the
  tour's page colour. The icon is whatever the page's `<link rel="icon">`
  names: the author's icon on a published site that has one, otherwise the
  Toursprout logo (`favicon.png`). This matches the "Powered by TourSprout"
  line already in the published footer.
- A published site shows its loader in **the tour's own colours from the
  first frame**. Publishing writes the tour's resolved page, accent and muted
  colours into the published `index.html`, the way it already writes the
  icon and the title.
- The page background behind authoring screens is white, so there is no
  dark flash.

## Non-goals

- No change to the welcome page's trees, the editor's layout, or any
  progress text inside the editor (Uploading…, Searching…, Building tour.tsp…).
- No loader in `index.html` before the app's code arrives (approach 3 below,
  not picked).

## Anti-goals

- A white flash before a dark published tour.
- Motion for people who have asked for less: under
  `prefers-reduced-motion: reduce` the sprout is drawn grown and still.
- A loader that screen readers can't hear. The text line is the
  `role="status"` and the drawing is `aria-hidden`.

## Approaches

1. **One shared `SproutLoader` component (picked).** It holds an inline SVG
   with CSS keyframes, coloured through three custom properties with brand
   defaults. The viewer overrides them with its theme tokens.
2. Shared CSS, with the drawing copied into each template: four copies that
   drift apart.
3. Approach 1, plus a still copy in `index.html` for the moment before
   bootstrap: one more copy, hidden on published sites.

The user picked 1.

## Design

- `frontend/src/app/core/sprout-loader.ts`: the component, selector
  `app-sprout-loader`, with one input, `label: string`.
  - The host is a centred column that fills its container (min-height
    100vh).
  - Inside: an `aria-hidden` SVG of roughly 64px, then
    `<p role="status">{{ label }}</p>`.
  - Colours: `--loader-stem` (default `#8c5e4b` bark),
    `--loader-leaf` (default `#6cb04a` leaf, decoration only),
    `--loader-text` (default `#6b6a66` muted, 5.41:1 on white).
  - Text font: Libre Franklin.
  - The cycle is about 1.8s: the stem draws for about 0.6s, each leaf
    unfolds for about 0.4s with the second slightly behind, a short hold,
    then it fades. It loops.
- Each loading moment, and the label it shows:
  - Editor: "Opening the editor…"
  - Entry page, the `@defer` placeholder: "Opening…"
  - Entry page, the 5s "Waiting for the tour service…" notice: becomes the
    loader with that label, over the hidden viewer as now.
  - Entry page while probing, before 5s: the loader with no visible label
    and a visually hidden "Loading…".
  - Viewer: "Loading the tour…", with the loader's colours set from the
    tour tokens.
  - The entry page's "broken" error message stays text but takes the light
    colours (`#b3261e` error red on white).
- `frontend/src/app/viewer/icon-loader.ts`: the published loader, selector
  `app-icon-loader`, with one input, `label`.
  - It reads the icon's `href` from `document.head`'s `link[rel~="icon"]`
    once, when it is created. That is before the viewer's favicon binding
    could change it, and on a published site it is already the author's
    icon.
  - It draws the icon at about 56px inside an SVG ring of about 80px. The
    ring is a faint full circle (`--loader-track`) with an arc
    (`--loader-ring`) turning once every 1.2s. The label sits under it in
    `--loader-text`. Same accessibility and reduced-motion rules as the
    sprout; reduced motion shows the arc still.
  - The viewer's loading state uses it with
    `--loader-ring: var(--boot-accent, var(--accent))`,
    `--loader-text: var(--boot-muted, var(--muted))` and the page colour
    `var(--boot-paper, var(--paper))`.
- **The colours written in at publish time.** The tour's theme is resolved
  by `resolveTheme` in `frontend/src/app/core/theme.ts`, through presets,
  overrides and derived values. It has no Python twin, and writing one would
  create two resolvers to drift apart. So the editor, which already resolves
  the theme, adds the three colours to the Publish link:
  `/api/session/publish?paper=%23…&accent=%23…&muted=%23…`. The link's
  `href` is computed from the draft's theme, and `data-publish` stays.
  - `publish_site` in `backend/app/main.py` passes them to `build_site`.
  - `publish.py` gets `set_boot_colours(html, paper, accent, muted)`, which
    writes `--boot-paper`, `--boot-accent` and `--boot-muted` as a
    `style` attribute on the `<html>` tag. Each value must match
    `^#[0-9a-f]{6}$`, or all three are left out.
  - A publish without them, such as an old bookmark or a hand-typed URL,
    still works and falls back to the viewer's tokens.
  - The viewer sets its own `--paper` and related tokens on its host, so the
    `--boot-*` names are kept separate on purpose: the viewer's Nocturne
    defaults would otherwise hide them during loading.
- Page background:
  - On published pages, `body` is `var(--boot-paper, #14161a)`, so a
    light-themed tour never flashes dark.
  - Elsewhere it is white with ink text. On a published page `/` is the
    viewer, which paints its own `--paper` once ready.
  - `/view` on the authoring host has no `--boot-*` values. It shows the ring
    around the Toursprout logo in the viewer's tokens (Nocturne until the
    tour arrives).
- Tests:
  - The existing "shows the loading state" tests in `editor-page.spec.ts`
    and `viewer-page.spec.ts` keep passing on the new labels and assert the
    loader element is present.
  - A `sprout-loader.spec.ts` checks the label is a status, the SVG is
    hidden from assistive technology, and the reduced-motion rule exists.
  - A test checks the body background rule is scoped to published pages.
  - `icon-loader.spec.ts` checks it shows the head's icon `href` and the
    label as a status.
  - The editor spec checks the Publish `href` carries the draft's resolved
    paper, accent and muted colours.
  - `backend/tests/test_publish.py` checks the `<html>` tag gets the three
    `--boot-*` values, that one malformed value drops all three, and that a
    publish without them still works.

## Left to the builder

- The exact SVG paths and timings, within the shape above.
- Whether the entry page's probing loader appears immediately or after a
  short delay (say 300ms), so a fast probe never flashes it.
- A browser check of each moment, recorded in the final commit.
