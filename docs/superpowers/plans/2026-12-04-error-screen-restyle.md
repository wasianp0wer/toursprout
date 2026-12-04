# Error screens in the new look, plus audit fixes

## Why

The landing page, guides and editor were restyled from the logo (white, leaf
green, bark, EB Garamond and Libre Franklin). The error screens were not.
`/view` with no tour open still shows the old dark charcoal page with orange
Georgia text and a 16px white strip above it. The other two authoring error
screens (`/` when `/api/session` answers 5xx, and the editor's load failure)
are bare paragraphs, one of them in Georgia.

## Audit (2026-12-04, screenshots of every route and error state)

| Screen | State |
|---|---|
| Welcome `/`, guides, editor shell, dialogs, sprout loader | New look. OK |
| Published viewer and `/view` with a tour open | The tour's own theme, by design. OK |
| `/view` with no tour / tour-data unreachable | **Old look**: Nocturne charcoal, orange Georgia |
| `/` when the service answers 5xx (`data-broken`) | Red **Georgia** on white, bare |
| `/edit` load failure (`data-error`) | Palette OK, bare paragraph, no way back |
| `body` default font (`styles.css`) | **Georgia** on every authoring screen that sets no font of its own |
| Editor panorama overlay markers | **Nocturne amber** `#e8b04b` for the selected marker (`mapillary-viewer.ts` default; the editor never sets colours). Not seen on screen: Mapillary was stubbed |

## Decisions (the user's)

- One shared **error card** for all three authoring error screens: white page,
  small logo, EB Garamond heading, the message in Libre Franklin, and a
  leaf-green "Go to the start screen" link where that is the remedy.
- **Published sites keep the tour's own colours** for the viewer error. No
  Toursprout branding on someone else's tour.
- Also fix: the default body font, and the editor's panorama marker colours.
- Not fixing: nothing else found.

## Design

- `core/error-card.ts` (+ `.css`): standalone, small (it is in the eager main
  chunk with the viewer). Inputs: `heading`, `message`. Projects optional
  action content (`<ng-content />`). `role="alert"`. Centred column, max width
  ~32rem, logo `favicon.png` (`alt=""`), heading EB Garamond 600, message
  Libre Franklin ink, actions as leaf-text links.
- Palette: add `app-error-card` to the selector that defines the `--ed-*`
  tokens in `styles.css`, so the card reads the same names as the editor.
- Viewer: on an unmarked page (`!isPublishedPage(document)`), the error renders
  the card with a `routerLink="/"` "Go to the start screen" link. On a
  published page, the existing `<p class="fatal" data-error>` stays as is.
  Headings: 404 → "No tour is open"; otherwise → "Can't reach the tour service".
  Message copy may drop "at /" now that a link is there.
- Entry `broken`: the card, heading "The tour service has a problem", no link
  (the start screen is this page; the message says to reload).
- Editor fatal: the card with the `routerLink="/"` link. Heading "This tour is
  closed" for the closed case, "The editor couldn't open this tour" otherwise.
  The in-shell autosave error is not a screen and is unchanged.
- Test hooks `data-error` and `data-broken` stay, on the element that carries
  the message.
- Markers: export `EDITOR_MARKER_COLOURS` (accent = bark `#8c5e4b`, matching
  the selected map marker; wayfinding `#2f7fd4` and destination `#5fd08a`
  unchanged) and have `EditPanoramaPane` call `viewer.setMarkerColours` with it
  when it attaches.
- `styles.css`: the unmarked-page rule also sets
  `font-family: 'Libre Franklin', system-ui, sans-serif`. The published
  default stays Georgia (the viewer sets its own pairing anyway).

## Tests

The component budget is ≤100 (95 used). **Add no new `it` blocks**: fold the
new `expect`s into the existing tests named below. Behavior only: roles,
links, attributes. No copy, class or style assertions.

## Tasks

| Task | Files | Depends on | Parallel-safe |
|---|---|---|---|
| 1. Error card and its three uses, body font | `core/error-card.ts`, `core/error-card.css` (new); `viewer/viewer-page.{ts,html,css,spec.ts}`; `entry/entry-page.{html,css,spec.ts}`; `editor/editor-page.{ts,html,css,spec.ts}`; `styles.css` | — | with 2 |
| 2. Editor panorama marker colours | `editor/edit-panorama-pane.{ts,spec.ts}` | — | with 1 |
| 3. Docs and browser check | `docs/ARCHITECTURE.md` or `CHANGING-THINGS.md` if they describe the error screens | 1, 2 | — |

Tests for task 1 go in `viewer-page.spec.ts` "reports an unreachable backend
and a missing tour as different errors" (authoring: a link to `/`; published:
no such link), `entry-page.spec.ts` "reports a broken service…" (an alert is
shown), and `editor-page.spec.ts` "distinguishes an unreachable backend…" (a
link to `/`). Task 2 goes in `edit-panorama-pane.spec.ts` "attaches without its
own keyboard navigation…" (markers are drawn with `EDITOR_MARKER_COLOURS`).
