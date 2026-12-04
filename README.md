# Toursprout

Toursprout is a digital-humanities framework for building historical walking
tours on top of real street-level imagery. A tour is a sequence of stops, each
with text, archival photographs and narration placed in the world and shown
over 360° panoramas or flat street photos.

The repository includes a six-stop sample tour of Old Town Fairfax, Virginia.

Toursprout has three parts:

- **A tour format.** A tour is a `tour.json` file plus a `media/` folder, and
  can be exported as a single `.tsp` file.
- **An editor** at `/edit` for creating and changing tours in the browser.
- **A viewer** that can be published as a static site with no backend.

It can run on a single machine or be hosted so that several authors each work
in their own browser.

## Features

- **Walk the tour.** Arrows in the panorama lead toward the next stop, and the
  tour advances automatically when you get within 30 m of it. `Next` and
  `Previous` skip ahead or back without walking.
- **Compare then and now.** Archival photographs are placed where they were
  taken, each with a slider that fades between the photograph and the present
  view. The sample tour shows this at the Fairfax County Historic Courthouse
  with photographs from 1863 and about 1918.
- **Align photographs.** The editor places a photograph on the map, works out
  its heading from the panorama, and lets you set every value by hand.
- **Add media.** Upload images and audio, or record narration from the
  microphone.
- **Search.** Find Mapillary imagery near a location (panoramas, plus flat and
  fisheye images where no panorama exists) and find places through
  OpenStreetMap.
- **Autosave.** Edits are saved shortly after each change.

## Built with

| Layer | Technology |
| --- | --- |
| Maps and places | OpenStreetMap (Overpass API, raster tiles) |
| Street-level imagery | Mapillary (CC-BY-SA 4.0) |
| Archival photography | Library of Congress (public domain) |
| Backend | Python 3.12+, FastAPI, pydantic |
| Frontend | Angular 22, Leaflet 1.9, mapillary-js 4 |

## Getting started

### Requirements

- **Node.js 24.** Angular 22 does not support Node 25.
- **Python 3.12 or newer.**
- **[uv](https://docs.astral.sh/uv/)** for the Python environment.
- **A Mapillary access token** (optional). Needed for the editor's imagery
  search and for regenerating content. The sample tour runs without it.

### Setup

1. Clone the repository and install the frontend dependencies:

   ```sh
   cd frontend
   npm ci
   ```

   The backend dependencies are installed automatically by `uv` the first
   time you run a `make` target.

2. If you have a Mapillary token, add it to `backend/.env`:

   ```sh
   MAPILLARY_TOKEN=MLY|...
   ```

3. Point the Makefile at your Node 24 installation. The Makefile sets
   `NODE_BIN` to a fixed path; override it on the command line with the
   directory that contains your Node 24 `node` binary:

   ```sh
   make serve NODE_BIN="$(dirname "$(which node)")"
   ```

See `docs/ENVIRONMENT.md` if you run into setup problems.

### Running

```sh
make serve
```

This builds the frontend and serves the app at <http://localhost:8000>.
FastAPI serves both the API and the built frontend, so there is only one
process to run.

- `/` shows a welcome screen. From there you can open the sample Old Town
  Fairfax tour, or drop in a `.tsp` file or a `tour.json` with its media
  folder.
- `/edit` opens the editor for the current tour.
- `/view` shows the tour in the viewer.

Each browser gets its own session, so a second browser or a private window
starts with no tour open. Sessions are stored in `~/.clio-wired/sessions` by
default; set `SESSIONS_DIR` in `backend/.env` to change this.

`docs/HANDOFF.md` covers exporting, publishing a static site, and using the
API from the command line.

## Development

### Common commands

| Command | What it does |
| --- | --- |
| `make serve` | Build the frontend and run the server on port 8000 |
| `make check` | Lint, run backend and frontend tests, and build |
| `make e2e` | Run the Playwright browser tests |
| `make content` | Regenerate the sample tour content |
| `make clean` | Remove build and test output |

### Tests

Run `make check` before opening a pull request. CI runs the same checks on
every push and pull request.

The end-to-end tests in `frontend/tests/e2e/` need a browser. Install one once
with `cd frontend && npx playwright install chromium`, then run `make e2e`.

### Regenerating content

`make content` rebuilds `content/tours/fairfax-old-town.json` from
`content/source/stops.json`: it checks Mapillary coverage, downloads
panoramas and archival images, generates narration, and validates the result
against the schema.

**Running it overwrites hand-made changes to the tour JSON**, including the
photograph alignment. Read the "Outstanding" section of `docs/HANDOFF.md`
before running it.

### Contributing

1. Create a branch from `main`.
2. Make your change, with tests where it makes sense.
3. Run `make check`.
4. Open a pull request against `main`.

Start with `docs/ARCHITECTURE.md` to see how the parts fit together, and
`docs/CHANGING-THINGS.md` to find where a particular change belongs. Larger
design choices are recorded in `docs/decisions/`.

Deployment is done by hand; see `docs/DEPLOY.md`.

## Content and credits

Every overlay must include a credit, which the schema enforces:

- **Sourced** material names its source, URL and licence.
- **Original** material, such as an author's own recordings or photographs,
  names its creator and licence.

Mapillary imagery is credited in the interface. The narration in the sample
tour was generated with text-to-speech and is labelled as such.

The historical text in the sample tour has not yet been reviewed. It lives in
`content/source/stops.json` and can be corrected without changing any code.

## Documentation

| Document | Contents |
| --- | --- |
| `docs/ARCHITECTURE.md` | How the system fits together |
| `docs/CHANGING-THINGS.md` | Where to make a given kind of change |
| `docs/ENVIRONMENT.md` | Environment requirements and known issues |
| `docs/HANDOFF.md` | Current state, operations and open questions |
| `docs/UNVERIFIED.md` | Features not yet tested in a browser, and how to test them |
| `docs/DEPLOY.md` | Deploying to the hosted server |
| `docs/FOR-HISTORIANS.md` | Guide for historians authoring tours |
| `docs/decisions/` | Design decision records |
