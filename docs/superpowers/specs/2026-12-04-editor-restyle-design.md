# Editor restyle from the logo — design (short)

## Intent

The landing page was restyled from the Toursprout name and logo (white, leaf
green, bark brown, EB Garamond and Libre Franklin; see
`2026-12-03-landing-and-guides-design.md`). The editor is still the old dark
workspace with amber accents and Georgia type, so going from the landing page
into the editor feels like going into a different app. The editor should look
like the same app.

## Goals

- The editor is light, like the landing page: white surfaces, leaf-green
  links, buttons, selection and focus ring, ink text, warm grey rules.
- Type matches the landing page: Libre Franklin for the interface, EB Garamond
  600 for the tour title and dialog headings.
- Every text/background pair meets WCAG AA (4.5:1 text, 3:1 control edges).

## Non-goals

- No change to the landing page (`welcome/`), the guides, the entry page or
  the published viewer.
- No change to the theme preview's colours (`theme-preview.css`): it shows the
  tour's own published theme, not the editor's look.
- No layout, behaviour or markup change. Every test hook stays as it is.
- No decorative trees or curved panels in the editor: the workspace is dense,
  and the logo and Garamond title carry the brand (the model's call).

## Anti-goals

- A light theme where the map overlays (selected pin, footprint, handles,
  panorama dot and wedge) stop standing out against map tiles or street-view
  photos.
- Contrast regressions: text that passed on dark failing on light.

## Approaches

1. **Named editor colours (picked).** Define the palette once as custom
   properties on `app-editor-page` in `frontend/src/styles.css`, and replace
   each hard-coded colour in the editor stylesheets with those names.
   Retheming later happens in one place.
2. **Swap hex values per file.** Faster now, but the next restyle means
   going through ~90 places again.
3. **App-wide shared colours.** Option 1 plus switching the landing page to
   the shared names. Cleanest, but it reworks the finished landing page and
   touches a file with uncommitted edits.

The user picked option 1.

## The palette

These are the landing page's values, plus one raised surface. All ratios
were computed with the WCAG formula.

| Name | Value | Use | Contrast |
|---|---|---|---|
| `--ed-bg` | `#fff` | page | — |
| `--ed-raised` | `#faf9f6` | Omeka panel, dropdowns, defaults box, empty panes, tooltips (dialogs are white `--ed-bg`) | leaf text 4.96, muted 5.14 |
| `--ed-ink` | `#1d1d1b` | body text | 15+ |
| `--ed-muted` | `#6b6a66` | notes, labels, status | 5.41 on white, 4.86 on pale leaf |
| `--ed-line` | `#dedbd2` | dividers, pane borders (decorative) | — |
| `--ed-field-edge` | `#8a877f` | input and button borders | 3.59 on white, 3.41 on raised |
| `--ed-leaf` | `#6cb04a` | decoration only, never text | — |
| `--ed-leaf-text` | `#3f7a27` | links, primary buttons, focus ring, selected row text, tour title accent | 5.22 on white, 4.69 on pale leaf |
| `--ed-leaf-pale` | `#eef5e8` | selected outline row, hover backgrounds | ink 15.16 |
| `--ed-bark` | `#8c5e4b` | small accents (e.g. autosave status, Omeka "override" note) | 5.5 on white |
| `--ed-error` | `#b3261e` | errors, danger button | 6.21 on raised |

- The scrims behind the theme and close dialogs become a light ink wash
  (`rgba(29, 29, 27, 0.45)`).
- `color-scheme: dark` on the editor becomes `light`.
- The close dialog's primary button goes from amber to leaf text on white
  (5.22). "Kept" text goes leaf text, and the danger button goes error red.

## Map and panorama overlays

These sit on imagery, so they change colour, but each must still stand out on
both OSM tiles and photos. The builder checks each one in the running app:

- selected marker: bark `#8c5e4b` with its white ring (unselected stays blue
  `#2f7fd4`). Leaf text was tried first, but in the browser check it read as
  the same family as the green panorama dot and wedge
- footprint stroke: bark `#8c5e4b`, or leaf text if bark disappears on the
  tiles
- rotation handle: error red border on white
- panorama dot and view wedge: keep the green family, with a white ring
  instead of a near-black one
- empty map/panorama background: `--ed-raised`
- panorama controls box: white at 0.95 opacity, `--ed-line` border, ink text,
  leaf-text buttons with white text, range `accent-color` leaf text
- Leaflet attribution: light background, ink text (the text is 0.62rem and tiles can be dark)

## Files

`frontend/src/styles.css` (palette plus the shared editor control block),
`editor/editor-page.css`, `outline-pane.css`, `inspector-pane.css`,
`omeka-panel.css`, `media-field.css`, `close-dialog.css`, `theme-dialog.css`,
`edit-map-pane.css`, `edit-panorama-pane.css`.

## Left to the builder

- Exact hover, disabled and border shades within the palette.
- Whether any spec that asserts a colour (`theme-dialog.spec.ts`) needs an
  update. Those assertions are about the tour theme and should not change.
- How to test: at least one test that fails while the editor is still dark
  (for example, the editor host's computed background is white and the
  focus-ring/accent token is `#3f7a27`), plus a browser check of every pane,
  both dialogs, the address dropdown, the Omeka panel and the toolbar menus,
  recorded in the commit message the way the landing commit recorded its
  contrast checks.
