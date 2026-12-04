# Landing page and guides: making the front door ready for review

Written 2026-12-03. The approved visual reference is
`docs/superpowers/specs/2026-12-03-landing-mockup.html`. Open it in a
browser; the logo appears only when the file is served from the app's
`public/` folder, and everything else renders as it will look.

## Why

Toursprout is going to production: the author is submitting it to a
professor for a **usability review**. The professor will sit down and use
the app. Their first screen is the welcome page, and it currently works
against the review in two ways:

1. **It doesn't look like the product.** The welcome page is dark charcoal
   with amber accents (`welcome-page.css`). The logo (`frontend/public/favicon.png`)
   is a white circle with a brown tree whose green leaves carry picture,
   sound and text marks. The author wants a landing page built from the
   logo's look.
2. **It points at guides that don't exist.** The right-hand column lists five
   guide titles under "These are not written yet". That was a deliberate
   placeholder (welcome-screen spec, 2026-10-26). In a usability review it
   reads as unfinished.

The author's wider aim for this round is to "clean up the landing and
experience". This document covers the two parts that have been designed:
the landing page and the guides.

## Who the guides are for

These are the author's three readers:

1. **A historian building their first tour.** They read the guides in order.
2. **Someone partway through and stuck on one step.** They jump straight to
   the relevant page.
3. **Someone deciding whether Toursprout is right for them.** That includes
   the usability reviewer. They skim, and may never build anything.

## Goals

- The landing page looks like the logo: white, leaf green, bark brown, the
  app's own serif. A short animation plays on load: branches grow up from both
  sides and put out leaves.
- Every way into a tour that the welcome page has today still works, with
  the same behaviour: drop a bundle or a loose `tour.json` with media, choose
  files, choose a folder, start an empty tour, recover with a key, and open
  an example.
- The five guides exist, open from the landing page, and are written as
  Markdown files in the repository, so the author can edit them as easily as
  any other text file.
- **Every step a guide describes has been done in the running app.** A
  usability reviewer is hurt more by a guide that describes a button wrongly
  than by a missing guide.
- `docs/FOR-HISTORIANS.md` (the tester handout) stops being a second,
  diverging copy of the same instructions.

## Non-goals

- **Restyling the editor or the viewer.** The editor gains one link (below)
  and otherwise keeps its current dark look this round. Going from a light landing page into a dark editor is a
  known seam, accepted for now (*the model's call*: the author asked about the
  landing page, and the editor is a much larger surface).
- **New authoring features.** Nothing here changes what a tour can contain,
  the schema, or the publish output. The one backend change is the export
  file name (`.tsp`, below).
- **Screenshots in the guides.** The text describes the screen; there are no
  images. The UI will likely change after the review, and screenshots go stale
  silently (*the model's call*; the author can add images later, and the
  rendering supports them).
- **A search box, a table of contents widget, or versioned docs.** There are
  five short pages.

## Anti-goals: what would make this a failure even if it works

- A guide tells the reader to click something that isn't there, or that
  behaves differently from what the guide says.
- The animation gets in the way: it delays the controls, replays when the
  user comes back to the page, or runs for someone who has asked their system
  for reduced motion.
- The redesign loses a way in, a test hook, an error message, or the
  "Left out, because these cannot be part of a tour" notice that the current
  page has.
- The guides need a developer to edit them: anything beyond editing a `.md`
  file, saving, and rebuilding.

## Constraints

- **Angular 22**, standalone components and signals, as the rest of
  `frontend/`. Tests are Vitest/jsdom specs alongside the components;
  `make check` must stay green.
- **Test-first** (the author's standing rule): each unit of work starts from a
  failing spec.
- **The existing test hooks on the welcome page stay:** `data-drop-zone`,
  `data-browse`, `data-browse-folder`, `data-picker`, `data-picker-folder`,
  `data-new-title`, `data-new-tour`, `data-recovery-key-input`,
  `data-reattach`, `data-example="<id>"`, `data-working`, `data-skipped`,
  `data-error`, and `data-guides` (now on the guides line).
- **Fonts are already self-hosted** in `frontend/src/styles.css` (EB Garamond,
  Libre Franklin). Use them; add no font requests to outside servers.
- **Deploys are manual** (`deploy/deploy.sh`, run by the author). Nothing in
  this round changes deployment. Guides are part of the front-end build, so
  they ship with it.
- **Examples are a generic facility.** No examples configured is a normal
  state. The "See a finished tour" row appears only when the backend lists at
  least one example, with one entry per example, and the page must read
  correctly without it.

## Approaches considered for the guides

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Markdown files in the repo, imported as text at build time and rendered on a lazily loaded `/guides/:slug` page inside the app | One small dependency (`marked`). Plain-text editing, versioned with the code, styled to match the landing page, and the reviewer never leaves the app |
| B | Each guide written as an Angular template | No dependency, but prose mixed with markup makes every wording change a code edit |
| C | Guides kept outside the app (a hosted document) | Fastest, but the reader leaves the app, the guides look unrelated, and they drift out of step with the code. Works against a usability review |

The author picked **A**, "so I can edit them more easily".

## The landing page, as decided

The author chose this layout from a series of mockups (directions A–F, then
four edge treatments). The reference file reproduces the final choice exactly.

### Layout

Three columns across the full window:

```
┌──────────────┬───────────────────────────┬──────────────┐
│   green      │        [logo 64px]        │      green   │
│   panel,   ) │        Toursprout         │ (   panel,   │
│   curved   ) │  Build a walking tour: …  │ (   curved   │
│   edge     ) │ ┌───────────────────────┐ │ (   edge     │
│            ) │ │   Drag a tour here    │ │ (            │
│   tree     ) │ └───────────────────────┘ │ (    tree    │
│  (marks)   ) │ Start an empty tour [__][Start]  (mirrored)│
│            ) │ Recover a tour      [__][Open]  (         │
│            ) │ See a finished tour  Old Town Fairfax open→│
│            ) │ Guides: Getting started · Stops & …        │
└──────────────┴───────────────────────────┴──────────────┘
```

- **Columns:** `27% 1fr 27%`. The middle column is centered, with a
  `max-width` of about 520px and centered text above the rows.
- **The green panels have a curved inner edge.** The panel itself is
  transparent. A pale green (`#eef5e8`) ellipse sits behind it and bulges
  toward the middle: `top: -25%; bottom: -25%; left: -75%; right: 0;
  border-radius: 50%` on the left, mirrored on the right. The window clips the
  top and bottom of the ellipse, so the edge reads as one long curve. The page
  itself is white.
- **The middle column, top to bottom:**
  1. the logo, 64px;
  2. **"Toursprout"** in EB Garamond 600, about 2rem, as the page's `h1`;
  3. one line of description: "Build a walking tour: stops on a map, with
     street views, old photographs and narration."
  4. the drop zone: a white box with a pale green dashed border, both browse
     buttons as today, and the `.tsp` wording given under "Tour bundles become
     `.tsp` files";
  5. three compact rows divided by thin lines, each with a label on the left
     and its control on the right: **Start an empty tour** (title field +
     Start), **Recover a tour** (key field + Open), **See a finished tour**
     (one link-style button per example: title, then "open →");
  6. the working, skipped and error notes, in the same order and with the same
     conditions as today;
  7. a single **Guides:** line of five links, which wraps between links on
     narrow columns.

### The trees

- Each panel holds one tree drawn as inline SVG. The geometry (paths, leaf
  shape, leaf positions, mark positions) is in the reference file's
  `<template id="tree">` and `<defs>`, and the builder copies it.
- **The left tree** grows from the bottom-left corner: a thick bark-brown
  trunk (`#8c5e4b`) with three side branches and four leaf-green (`#6cb04a`)
  leaves.
- **The right tree** is the same tree mirrored, so it grows from the
  bottom-right corner.
- **Every leaf carries one white mark.** There are four marks: picture, sound,
  text, and a **map pin** (new, added for location). No mark repeats within a
  tree, and the two trees use different orders:
  - left, in slot order a, b, c, d: text, picture, sound, pin;
  - right: sound, pin, text, picture.
- **Marks are never mirrored.** On the right tree each mark is flipped back,
  so the speaker and the pin face the normal way.
- **The tree is scaled to fit its panel** (`viewBox="0 120 410 460"`,
  `preserveAspectRatio="xMinYMax meet"`). The author has seen this size.
  Enlarging the marks by about a third is acceptable if they read as too
  small, but nothing else about the tree's proportions changes.
- The trees are decoration: `aria-hidden="true"`, with no pointer events.

### The animation

It plays **once, when the welcome page loads**:

| Time | What happens |
|---|---|
| 0.1–1.4s | trunk draws upward (stroke-dashoffset), side branches follow at 0.75, 0.9 and 1.05s |
| 1.3–1.8s | leaves pop open from their base, one after another (slight overshoot) |
| 2.05–2.35s | marks pop in, one per leaf |
| 0.1–0.7s | the column's blocks fade up (logo, title, drop zone, rows, guides) |
| | the right tree runs the same sequence 0.3s later |

- **The controls are usable immediately.** The fade must never block input
  or delay focus; the drop zone accepts a drop at t=0.
- **Reduced motion:** under `prefers-reduced-motion: reduce` there is no
  animation at all, and the page renders in its final state.
- **No replay** when the page re-renders inside the same visit (an error
  message appearing, for example). A full page load replays it.

### Colours and legibility

These are *the model's calls*, made because the reviewer is judging usability.

- **Text and link colours meet WCAG AA (4.5:1) on white.** The mockup's link
  green (`#4f8f33`) and white-on-`#6cb04a` buttons fall short.
- **Links and button fills use a darker leaf** (around `#3f7a27`) that passes.
  The builder picks the exact value and checks it.
- **The leaf green `#6cb04a` stays for the trees and decoration only.**
- **Focus outlines stay visible** on every control.

### Narrow windows

*The model's call.* Below 52rem (the breakpoint the page already uses), the
panels are hidden and the column takes the full width with ordinary side
padding, and the animation is limited to the column fade. The author has not
seen a narrow mockup, and **this is flagged for the author to look at** once
it runs.

## The guides, as decided

### Files and pages

- **Each guide is a Markdown file** in `frontend/src/guides/`, one per guide:

  | File | Title (link text on the landing page) |
  |---|---|
  | `getting-started.md` | Getting started |
  | `stops-and-narration.md` | Stops and narration |
  | `placing-a-photograph.md` | Placing a photograph |
  | `finding-panoramas.md` | Finding panoramas |
  | `publishing-your-tour.md` | Publishing your tour |

  Each file's first line is its `# Title`. The page takes its heading from
  that line, so renaming a guide means editing the file.
- **The order of the guides** comes from a single list in code (slug, file).
  Adding a sixth guide means a new file plus one entry in that list.
- **The route** is `/guides/:slug`, lazily loaded. It is registered before the
  `**` catch-all in `app.routes.ts`. `/guides` with no slug, or an unknown
  slug, shows the list of guides; there is no error page.
- **Not on published sites.** `build_site` (`backend/app/publish.py`) zips the
  whole `dist`, so the guide route and its chunk travel into every published
  tour. On a published page (the existing `isPublishedPage` check in
  `entry-page.ts`), `/guides/...` must not show the guides: it falls through
  to the viewer, as any other unknown path does there. The chunk shipping
  inertly is accepted; the backend is not changed (*the model's call*).
- **Rendering.** `angular.json` gets a `"loader": { ".md": "text" }` entry, so
  the build imports `.md` files as strings, and `marked` turns them into HTML.
  Guides are trusted repository content, but the HTML still goes through
  Angular's normal sanitizer via `[innerHTML]`. If something legitimate gets
  stripped, the builder fixes that in the Markdown, not by bypassing the
  sanitizer.
- **The guide page's look** matches the landing page: white, EB Garamond
  headings, Libre Franklin body, a reading width of about 40rem, and the same
  link green. It has:
  - a small header with the logo and "Toursprout" (not a link: see below);
  - a list of all five guides with the current one marked, beside the text on
    wide windows and above it on narrow ones;
  - **Previous / next links** at the bottom, so reading in order (reader 1)
    is one click per page.
- **Guides open in a new tab**, from the landing page and from the editor
  (*the model's call*, replacing an earlier same-tab idea). Coming back to `/`
  re-runs `EntryPage`'s `/api/session` probe, which takes seconds on the host,
  and a reviewer moving between guides and the landing page would wait for
  it every time. A new tab keeps the landing page or the editor exactly where
  it was, and needs no change to `EntryPage`. For the same reason the guide
  page has no link back to `/`; closing the tab is the way back.
- **A Guides link in the editor** (the author's decision). It goes in the
  editor's top bar beside *Preview* and *Export bundle*
  (`editor/editor-page.html`), opens `/guides/getting-started` in a new tab,
  and carries the hook `data-guides-link`. This is how reader 2, who is stuck
  inside the editor, reaches the guides: the welcome page shows only when no
  tour is open. Nothing else about the editor changes.

### Content

**Each guide stands on its own:**
- it opens with one or two sentences on what the reader will be able to do;
- it uses numbered steps for procedures;
- its `##` headings name tasks ("Record narration"), so someone stuck can
  scan for theirs.

Read in order, the five guides make a full walkthrough from the welcome page
to a published tour.

| Guide | Covers | Starting material |
|---|---|---|
| Getting started | What Toursprout makes, in one paragraph, for the reader deciding whether to use it; opening the Old Town Fairfax example to see a finished tour; starting an empty tour; bringing in a tour you already have; that changes save themselves; the recovery key and how to use it; one tab per tour | `FOR-HISTORIANS.md` §§ "Your recovery key", "Starting" |
| Stops and narration | Adding, placing, reordering and writing stops; recording narration; adding an audio file | § "Recording narration"; the editor itself |
| Placing a photograph | Adding an image (upload, Library of Congress by hand, Omeka import); citing it; placing and aligning it in the street view | §§ "Using a photograph from the Library of Congress", "Cite it by hand", "Importing from Omeka"; the editor itself |
| Finding panoramas | Finding street-level imagery near a stop; 360° versus flat; the camera-direction wedge; what to do where there is no coverage | § "Choosing the street view for a stop" |
| Publishing your tour | Previewing; exporting the bundle; publishing the site; what closing a tour does (it deletes, no undo) | § "Sending your tour back"; the editor itself |

- **Tone:** plain, second person, the same voice as `FOR-HISTORIANS.md`. Write
  for a historian, not a developer.
- **No developer terms** where the screen has its own words: use the button
  labels as they appear, in bold.
- **The test-period notes go.** The handout's lines saying a feature "has
  never been tried in a real browser" are dropped from the guides. If the
  feature works when checked, the guide simply describes it. If it doesn't,
  see the next section.

### Checking the guides against the app

This is the part the author's review depends on.

The author's decision: **check locally, and the author does the production
pass.**

- **Every step is done in the app running locally** (`make serve`, or the dev
  server), in a real Chromium-family browser, by following the guide as
  written. An agent can do this by driving Playwright: it is already a dev
  dependency, and a Chromium build exists on the workstation.
  `backend/.env` has a Mapillary token, so panorama search works locally.
- **A step that doesn't work as written is either fixed in the app** (if the
  fix is small and plainly a bug), **or reported to the author** before the
  guide describes it. It is never described from the spec or the code alone.
- **Steps that can't be checked locally stay in the guides,** written from the
  closest evidence available. Examples: a reachable Omeka site, a real
  microphone, behaviour that only the host shows. Each one goes on a
  **production checklist** for the author.
- **The production checklist** is delivered at the end of the round, as a
  short section of the handover. Every step not confirmed locally is on it,
  with the guide and heading it belongs to, plus the steps that differ on the
  host: sign-in, the slower first load, and whether the Old Town Fairfax
  example is offered there. `docs/DEPLOY.md` shows staging serving it, but
  production was not checked. The author walks the list on production before
  submitting and decides what stays. **The agent does not drive production.**
- **What a check settles is closed in `docs/UNVERIFIED.md`**, the same way
  other entries are closed. For example, entry 1 (the front door) and
  entry 13 (a real `.zip` drop).

### The tester handout

- `docs/FOR-HISTORIANS.md` shrinks to what only testers need: the URL,
  sign-in, the report-a-problem section, and the recovery-key warning (kept,
  because losing a tour is the costly mistake).
- Everything else becomes one line pointing at the guides inside the app.

## Tour bundles become `.tsp` files

### Why

Testers have found it confusing that two buttons in the editor's top bar both
download a `.zip`:
- **Export bundle** gives the tour itself, to keep or bring back in.
- **Publish site** gives a website to put online.

They are different kinds of thing that look identical in a downloads folder.
The author's decision: **the tour bundle gets its own extension, `.tsp`
(Toursprout).** The welcome page offers `.tsp` and nothing else, but still
quietly accepts a `.zip`. All the current testers are finishing their
projects, so the change reaches few people mid-project. Accepting `.zip`
covers anyone holding an older export.

### What changes

- **Inside, a `.tsp` is exactly today's bundle zip.** Only the name changes.
  The archive format, its layout and the import validation stay the same.
- **Exporting** (`GET /api/session/export`, `backend/app/main.py` ~877)
  names the file `<tour id>.tsp`.
  - The response stops calling itself `application/zip`; it uses
    `application/octet-stream` (*the model's call*).
  - The reason is that a browser that sees a zip type may treat the file as a
    zip. Safari, for example, opens "safe" downloads and would unpack it.
  - **Acceptance:** in Chrome and Edge (the browsers testers are told to use)
    the saved file ends in `.tsp` and nothing else, checked in the running
    app as part of the browser check.
- **The close dialog** (`editor/close-dialog.ts`, `BUNDLE_NAME = 'tour.zip'`)
  saves `tour.tsp`, and its button reads *Download tour.tsp*. Using the tour
  id, to match the top-bar export, is the builder's choice.
- **Publish site is unchanged.** It still downloads `<tour id>-site.zip`. A
  website really is a zip someone unpacks and uploads.
- **The drop zone's text** offers only the new kind:
  > **Drag a tour here**
  > A Toursprout file (`.tsp`), or a `tour.json` with its `media` folder
- **The drop logic** sends a single dropped `.tsp` **or** `.zip` to the bundle
  import, matched case-insensitively. That logic lives in
  `welcome-page.ts` ~197 (`endsWith('.zip')`) and `dropped-files.ts` ~121.
  - The message for a bundle dropped together with other files names
    whichever extension was actually dropped ("Drop just the .tsp.").
  - **`.zip` is never mentioned in the interface**, but it still works.
- **The browse buttons** take a `.tsp` the same way they take a `.zip` today.
  - Adding `accept` filters to the file picker is optional. If the builder adds
    one, it must still allow the loose-files path, which needs `tour.json` and
    media files.
- **The backend import route** already reads the upload as a zip whatever its
  name (it stages to a temp file of its own). The builder confirms with a
  test that a `.tsp` upload imports, and changes nothing there unless the
  test says otherwise.
- **Words everywhere follow:**
  - the guides (Getting started, Publishing your tour) say `.tsp`, and
    explain once that it is the file to keep and to bring back in, while
    *Publish site* makes the website;
  - `FOR-HISTORIANS.md` "Sending your tour back" says to email the `.tsp`;
  - `HANDOFF.md`, `CHANGING-THINGS.md` and the in-code comments that describe
    the *exported bundle* as a `.zip` are updated where they describe what the
    author gets. Comments about the archive's *format* (it is a zip) stay
    true and stay as they are.

## Other files this touches

- **`welcome-page.ts`:** `GUIDE_TITLES` becomes the shared guide list (slug +
  title), and its docstring stops calling the guides inert.
- **`welcome-page.spec.ts:678`:** this test currently asserts the guides are
  inert text. It is rewritten to assert five links to `/guides/<slug>` in the
  chosen order.
- **`docs/HANDOFF.md` (around line 249) and `docs/UNVERIFIED.md` entry 1:**
  their "the guide titles do nothing" wording is updated.
- **`editor/editor-page.html` (and its spec):** the Guides link above.
- **`app.routes.ts`:** the `/guides` route, and the published-page guard.
- **`docs/CHANGING-THINGS.md`:** gains an entry, "Edit or add a guide", that
  points at `frontend/src/guides/` and the guide list.
- **The logo is used on the page** from `frontend/public/favicon.png`. A
  separate copy or an SVG version of the logo is the builder's choice.

## Left to the builder

- **Component structure:** whether the trees are their own component, and how
  the SVG is held (inline template or asset).
- **The exact accessible colours,** within "darker leaf, passes AA".
- **Spec structure and test names.**
- **`marked` configuration,** as long as headings, lists, emphasis, links,
  code and images work.
- **Exact wording** of the guides, within the table above and the tone rule.
- **Tooling for the browser check,** as long as every step is actually
  performed in a browser.

## The model's calls, for the author to check

1. Accessible link and button green, darker than the mockup's.
2. The editor keeps its dark look this round.
3. No screenshots in the guides.
4. Narrow windows drop the panels.
5. Guides open in a new tab, so returning never re-runs the slow session
   probe, and the guide page has no link back to `/`.
6. Published tour sites don't show the guides. The route is guarded, and the
   backend is not changed.
7. The `.tsp` download is sent as `application/octet-stream`, so browsers
   don't treat it as a zip.
8. The interface calls it "a Toursprout file (`.tsp`)".
