# Production checklist for the guides (2026-12-03)

Every numbered step of the five guides was followed locally, in Chromium
(Playwright's build 153, headless), against `make serve` with the Mapillary
token from `backend/.env`. The scripts, their output and the screenshots are in
`.superpowers/sdd/2026-12-03-landing-and-guides/browser-check/` (not part of
the test suite).

This file has two parts:

1. **Walk these on production before submitting.** Everything that could not
   be confirmed locally, plus the steps that behave differently on the host.
   The agent did not drive production.
2. **What the local check found**, guide by guide and heading by heading, so
   you can see what each guide's wording rests on.

## 1. Walk these on production

Use Chrome or Edge, in a fresh profile, so the sign-in and the first load are
what a reviewer sees.

### On the host only

- [ ] **Sign-in prompt.** Opening the site asks for the shared username and
      password once, and not again on the guide pages (they are a new tab on
      the same site).
- [ ] **First-load wait.** How long the welcome page takes to appear the first
      time. If it is more than a few seconds, the "Waiting for the tour
      service…" line should show; note what a reviewer sees in the meantime.
- [ ] **Old Town Fairfax is offered.** The welcome page has a "See a finished
      tour" row with *Old Town Fairfax*. Getting started's first section
      depends on it. Production was never checked for it (`docs/DEPLOY.md`
      shows staging serving it). If it is missing, either ship the example or
      reword "Look at a finished tour first".
- [ ] **The `.tsp` download name in Chrome and in Edge.** *Export bundle*
      saves `<tour id>.tsp` and nothing else (not `.tsp.zip`, not unpacked).
      Do the same with the close dialog's *Download tour.tsp*. Locally,
      Chromium saved `fairfax-old-town.tsp` and `tour.tsp`.
- [ ] **The landing page at the reviewer's window size.** Look at it at the
      size the reviewer will use: the growing trees on load, and the page
      after. Below 52rem the side panels go; the narrow layout was seen
      locally at 800px, not at phone width.
- [ ] **Three-month removal.** Publishing your tour, "Keep a copy of your
      tour", says a tour untouched for three months is removed. That is the
      host's retention setting (`session_retention_days_*`); confirm it says
      three months there.

### Getting started

- [ ] **Bring in a tour you already have**, step 2: drag a `.tsp` from the
      Finder onto "Drag a tour here". Locally the drop was a script-built
      `DataTransfer`, not a real drag (UNVERIFIED entry 13).
- [ ] **Bring in a tour you already have**, last paragraph: drag a folder
      holding `tour.json` and `media/` onto the zone (UNVERIFIED entry 14).
      Locally only *choose a folder* was tried, through Playwright's file
      chooser.
- [ ] **Two tabs.** Getting started ("Use one tab for your tour") and "Get
      back to your tour with the key" say that with two tabs open on one
      tour, whichever saves last wins. Not staged locally; open the same tour
      in two tabs on production, edit in both, and check that it holds.
- [ ] **Get back to your tour with the key**: on the host, in a second
      browser, recover with the key. Locally it was a second browser context.

### Stops and narration

- [ ] **Record narration**, step 3: the browser's real microphone prompt, and
      **Allow**. Locally Chromium's fake microphone and an auto-accepted
      prompt were used, so the recording, **Stop and add recording**,
      **Discard** and playback were checked, but not the prompt or a real
      voice (UNVERIFIED entries 7 and 8).
- [ ] **Record narration**, the note about Safari: not seen (Chromium shows no
      such note).
- [ ] **Put the stop in the right place**, *Look up an address*: the address
      search goes through the host to OpenStreetMap's Nominatim. It worked
      locally; check it answers from the host.

### Placing a photograph

- [ ] **Import from Omeka**, from the host. Locally the editor reached the
      demo Omeka site, searched, opened an item and added its image with the
      title, description and credit filled in. The host may be challenged by
      Cloudflare (UNVERIFIED entry 47).
- [ ] **Import from Omeka**, "Some things to know": the API-off message, a
      private item not showing, and the licence box for an item with no
      rights were not met locally (the demo item had rights). **Settings →
      API** is the Omeka admin's own menu and was not opened.
- [ ] **Use a photograph from the Library of Congress**, steps 1 and 2 happen
      on loc.gov and were not followed; step 3 (adding a downloaded JPEG) was.

### Finding panoramas

- [ ] **Choose the street view for a stop**: run one search from the host.
      The search goes from the browser straight to Mapillary
      (UNVERIFIED entry 32).

### Publishing your tour

- [ ] **Publish the site**, step 3: unzip the `-site.zip` and put it on a web
      host. Locally the zip downloaded (`fairfax-old-town-site.zip`, 5.6 MB);
      it was not unzipped or hosted (UNVERIFIED entry 19).
- [ ] **Keep a copy of your tour** and **Close a tour**: the `.tsp` names, as
      in "On the host only" above.

## 2. What the local check found

Pass means the step was done in the browser as written and did what the guide
says. Reworded means the guide was changed to match what the app did.

### The landing page and the guide pages

| Check | Result |
|---|---|
| Animation on load (1440×900) | Pass: logo and text fade in, trees grow; the `grow` class is gone afterwards. Screenshots `landing-growing.png`, `landing-wide.png` |
| Reduced motion (`reducedMotion: 'reduce'`) | Pass: no running animations at 300 ms. `landing-reduced-motion-300ms.png` |
| Narrow window (800px, under 52rem) | Pass: panels hidden, no sideways scroll. `landing-narrow-800.png` |
| Guides line | Pass: five links, `/guides?guide=<slug>`, each in a new tab |
| Guide pages | Pass: each of the five loads on a hard load with its `# Title`; previous/next and links between guides work |
| Guide styling | **Fixed** (commit "Style the guide's own headings, links and code"): the Markdown's headings were sans-serif, its links browser blue and its code unshaded, because the component's styles did not reach `[innerHTML]` |

### Getting started

| Heading | Result |
|---|---|
| Look at a finished tour first | Pass: six stops; a stop shows on the map and street view; **Preview** opens the tour, Back returns |
| Start an empty tour | Pass: one stop, "First stop" |
| Bring in a tour you already have | Pass with a script-built drop and with **choose files** (`.tsp`); **choose a folder** imported 6 stops and 15 media files. Real Finder drags: production checklist |
| Your changes save themselves | **Reworded**: the status goes **Unsaved changes** → **All changes saved**; "Saving…" was too brief to be seen, so the guide no longer promises it |
| Write down your recovery key | Pass: **Copy** → **Copied**, and the clipboard held the key |
| Get back to your tour with the key | Pass, in a second browser context: **Open** reopened the tour with its title and description |
| Use one tab for your tour | Pass for the **Guides** link (new tab, editor left alone). Two tabs saving over each other was not staged |

### Stops and narration

| Heading | Result |
|---|---|
| Find your way around the editor | Pass: the three buttons and the names that appear on pointing. Note: an open row of buttons hangs over the top of the stop list until the pointer leaves it |
| Add a stop | Pass. **Reworded**: added that a new stop shows the previous stop's street view until it has its own |
| Put the stop in the right place | Pass: address lookup ("Moved to …"), dragging the ring, typing a latitude. **Reworded**: choosing an address also starts a panorama search |
| Write the stop's text | Pass: the list follows **Stop title** as you type; **Add text overlay** adds "New note" |
| Put the stops in order | Pass |
| Delete a stop or an item | Pass; deleting the last stop is refused ("a tour must have at least one stop") |
| Say who made your work | Pass: asked on the first add, **Continue** fills the credit |
| Record narration | Pass with the fake microphone, including **Discard** and playback. Real microphone: production checklist |
| Add an audio file | Pass (`.m4a`) |
| Replace a recording | Pass: **Replace file**, **Record new**, **Stop and replace** |

### Placing a photograph

| Heading | Result |
|---|---|
| Add a photograph from your computer | Pass (JPEG); a 65 MB file was refused with "that upload is too large" |
| Use a photograph from the Library of Congress | Step 3 pass; steps 1 and 2 are on loc.gov: production checklist |
| Credit the photograph | Pass |
| Import from Omeka | Pass locally against the demo site (search, item, **Add to this stop**, fields filled, **×** closes). Host and the edge cases: production checklist |
| Set the photograph into the street view | Pass; **inWorld** is greyed out on a stop with no street view. **Reworded**: a *marker* photograph is listed beside the street view in the viewer, not a dot on the map; field names given as on screen |
| Line it up with the street | Pass: dragging the dot, dragging the turning handle ("Manual override"), **Derive heading from panorama**, **Raise**, **Lower**, **Larger**, **Smaller**, the **Opacity** slider. Arrow keys: **fixed** (commit "Turn off the street view's keyboard navigation in the editor"). Before it, an arrow after a click on the street view also stepped the street view to another picture and the editor lost the turning handle and Derive. After it, arrows and z/c/+/− with the street view focused only move the photograph; the handle, the camera dot and Derive stay |

### Finding panoramas

| Heading | Result |
|---|---|
| Choose the street view for a stop | Pass: 16 results with distance, date and 360°/flat; **Use this panorama** changed the panorama number and the street view. **Reworded**: removed "look around by dragging" and stepping along the street (see concerns) |
| 360° or flat | Pass: both kinds offered at the courthouse |
| Know which way a flat picture faces | Pass: the wedge shows for a flat picture (and for a 360° one) |
| When nothing is found | Pass: the courthouse's own address (building centre) found nothing within 50 m; a point at sea found nothing. **Reworded**: what the stop keeps, and that a stop with no street view still works in the viewer (seen in Preview) |

### Publishing your tour

| Heading | Result |
|---|---|
| Two different downloads | Pass: `fairfax-old-town.tsp` and `fairfax-old-town-site.zip` |
| Preview the tour | Pass. **Reworded**: moving between stops is **Next**, **Previous** and the map's numbered pins |
| Keep a copy of your tour | Pass locally; three-month removal: production checklist |
| Publish the site | Steps 1–2 pass; step 3: production checklist |
| Close a tour | Pass: figures, disabled **Close and delete**, **Download tour.tsp** with its size, **Keep working**, landing on the welcome page; the `tour.tsp` re-imported with 6 stops and 15 media files |
