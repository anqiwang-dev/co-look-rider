# build plan

one phase at a time. each phase ends with `npm run check:brand` passing, playwright screenshots at 1440x900 in both plates, and a short summary of what changed and what is still fixture data. screen numbers refer to `brief.md` section 13.

## phase 0. scaffold

- vite + react 18 + typescript in this folder, without touching `docs/`, `design/`, `public/imagery/`, `scripts/`.
- import `design/tokens.css` and a ported `src/styles/base.css` (from `design/reference/bundle.css`) at the root.
- react-router with `/rides`, `/rides/:rideId`, `/reports`, `/reports/:reportId`, `/news`, `/stats`, `/hazards/:hazardId` (panel over the current page), `/lab`.
- `Nav` on every page; a plate switch that sets `data-theme` on `<html>` (kept for the studio; may move to settings later).
- npm scripts: `dev`, `build`, `test`, `check:brand` (`node scripts/check-brand.mjs src`), `shots` (playwright).
- done when: the app runs, nav works, `check:brand` passes on the empty app.

## phase 1. primitives and the lab

- port to `src/components/`: `TextLink`, `Button`, `TextInput`, `OptionList`, `SummaryList`, `StatStrip`, `Nav`, `KeyHint`, `EmptyLine`, `ProgressLine`, `Marker`.
- `/lab` renders each component in the states shown in `design/reference/lab/`.
- done when: each lab section matches its reference page side by side in both plates.

## phase 2. ride data

- types from `docs/data-contract.md` in `src/data/types.ts`.
- `src/data/fixtures/` from `design/reference/sample-data.json` (one ride, the back bay plate) plus the sample rides, reports, hazard, news and activity in the reference `SAMPLE` object.
- port `rideKit` (time to position, nearest point, clock, scan at time, heading) with vitest tests.
- done when: tests cover time to position at the start, middle and end of a ride, and event jumping.

## phase 3. the map

- port `MapPlate` (figure-ground layers, route, markers, playhead, labels with route avoidance, lidar layer, speed as weight or ramp, heading ticks, scale and north notch, wheel zoom, drag pan, click to scrub).
- real footprints: `scripts/build-plate.mjs` fetches building footprints, water and parks for a bounding box (openstreetmap via overpass, or city of boston open data), projects to local metres (massachusetts state plane, epsg:26986, or an equirectangular projection centred on the box), simplifies, and writes `public/plates/<name>.json` in the `City` shape. keep openstreetmap attribution in the map's bottom-left notch if osm data is used.
- build plates for the corridors the team actually rides.
- done when: screens 1, 3 and 4 render on a real plate; the map never shows tiles, poi or business names.

## phase 4. the rides screen

- port `Filmstrip` (thumbnails, event track, playhead, hover preview, keyboard), `Inspector`, `RideSummary`, `EventInspector`, `LidarSweep`, `SensorReadout`, `PlaceholderFrame`, `Duotone`, `RideList`.
- one playhead in a ride store shared by map, filmstrip and inspector.
- done when: screens 1 to 5 work end to end with the fixture ride, including keyboard control and the drawer.

## phase 5. hazards

- hazard records aggregated from confirmations (fixture riders are fine for the studio); `HazardRecord` panel from any marker, report or news line (screen 10).
- privacy: counts only, never another rider's route, footage or name.

## phase 6. reports

- `ReportList` (screen 6); composer with the letter at left and the evidence packet at right (map crop via `MapPlate focus`, stills, confirmation dates, lidar snapshot) (screen 7); resolved detail with before and after stills (screen 8).
- recipient suggested from tag (open item: the routing table in brief section 14).
- export packet: pdf for a council binder (print stylesheet or a pdf library) and geojson of the hazard point and route segments.

## phase 7. news and stats

- news: two dated ledgers from static json (screen 9).
- stats: `StatsField` on `feature-ground` with the halftone cyclist and the sourced statements from brief 1.1 (screen 11).

## phase 8. real rides from the bike

- a parser from the pi logger's output to the `Ride` contract (see `data-contract.md`), run locally or as an upload step.
- video: real frames replace `PlaceholderFrame`, shown through `Duotone`.
- done when: a ride recorded on the unit opens in the rides screen with its own route, events, scans and video.

## later

- backend for accounts, multi-rider aggregation and report status (choose when phase 8 works; supabase or similar is enough for a studio).
- mobile companion.
- 311 integration once the city reopens api access (brief 1.1).
