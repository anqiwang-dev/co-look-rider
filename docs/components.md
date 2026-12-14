# components

props and guidelines for each component in `design/reference/components.js`. live examples: `design/reference/lab/index.html`. types: `design/reference/index.d.ts`.

## TextLink

every action in co-look is a bold lowercase text link; reach for it before anything else.

- renders an `<a>` when given `href`, otherwise a `<button>`. children are the label; keep it lowercase and verb first ("add to report", "mark private").
- `active` underlines it in `highlight` (nav, the open section). `quiet` drops to regular weight in `ink-muted` for secondary actions such as "true color" or scrub steps.
- inside `Inspector` it picks up the inspector's ink automatically.
- do: one row of links separated by whitespace. don't: add icons, boxes, pills or uppercase.

## Button

the one true button: send. a flat `action-fill` rectangle with `on-action` text, square corners, no border.

- use it once per page, for the act that leaves co-look (sending a report to a city office). everything else is a `TextLink`.
- props: `children`, `onClick`, `disabled`, `type`.
- on the dark plate the rectangle inverts to `stop-100` so it stays visible.

## OptionList

inline text choices: the tag chooser, map layer toggles and sort lines. the chosen option is bold in `ink`; the rest are regular in `ink-muted`.

- props: `options` (strings or `{value, label}`), `value`, `onChange`, `multiple` (layer toggles), `direction` (`column` for tags, `row` for layers and sorts), `size` (`small` for sort lines), `separator` (use `·` for sort lines), `label` (accessible name).
- replaces chips, pills, toggle switches, segmented controls and dropdowns. never wrap options in boxes.

## TextInput

bare text on the page. a `stroke-hairline` underline in `highlight` appears on focus only.

- props: `label` (small, `ink-muted`), `value` or `defaultValue`, `onChange(value)`, `placeholder`, `multiline`, `rows`.
- use for notes in the inspector, the filter in the ride list, and the subject and body of a report letter.
- don't: draw a box, background or permanent underline.

## Nav

the persistent top line: the co-look wordmark set in type, then rides, reports, news as bold lowercase links.

- props: `active`, `onNavigate(section)`, `items` (defaults to the three sections), `right` (a short line of text at the far right, such as the rider's name).
- the open section is `ink` with a `highlight` underline; the others are `ink-muted`.
- there is no logo file; the name is set in arial bold.

## KeyHint

the one-line keyboard hint shown under the filmstrip on first use, in `meta` and `ink-muted`.

- default text lists the filmstrip keys. pass `children` to replace it.
- arrows are typed characters, not icons. it hides itself once the rider presses a key.

## SummaryList

small label and value pairs: labels regular in `ink-muted`, values bold in `ink`, tabular numerals, no boxes.

- props: `items` as `[{label, value}]`.
- used for the ride summary, sensor readouts and evidence details in a report.

## StatStrip

one line of small numerals comparing this ride with the rider's typical ride. no chart, just numbers.

- props: `items` as `[{label, value, typical}]`.
- sits above the map or at the top of the inspector's default state.

## MapPlate

the figure-ground plate: solid footprints, streets as negative space, flat water, parks flat (light plate) or hatched (dark plate), a single thin route, markers, playhead, and sparse tracked-out labels.

- props: `city` (geometry: `buildings`, `parks`, `water`, `bridges` as svg path data in metres, `streets`, `places`; defaults to the bundled back bay schematic), `ride` (route, timing, events, lidar scans; `null` for a plain plate), `time` (seconds, the shared playhead), `onScrub(seconds)`, `selectedId`, `onSelect(event)`, `layers` (`{lidar, speed, heading}`), `speedMode` (`weight` or `ramp`), `focus` (`{x, y, zoom}` for a crop such as a report's evidence map), `insetRight` (px hidden under the inspector), `plate` (`light` or `dark` to force a plate; omit to follow the page theme), `height`, `interactive`, `labels`.
- scroll to zoom, drag to pan, click the route to scrub, click a marker to select. no zoom buttons.
- turning lidar on zooms to true scale around the playhead (about 10 px per metre).
- the consumer provides the container width; the plate bleeds to its edges with no frame. the scale bar, north and hover line sit in a ground notch at the bottom-left margin.
- the bundled geometry is drawn, not surveyed. for production pass boston building footprints (city of boston open data or openstreetmap, with attribution) projected to metres.

## Marker

the event language, drawn in svg at a fixed screen size: open circle for a system alert, solid circle for a rider confirmation, a larger open circle with its count for a shared hazard, a short line across the route for the playhead, and a second `highlight` ring for the selected marker.

- props: `kind` (`alert`, `confirm`, `hazard`, `playhead`), `x`, `y` (screen px), `count` (hazard), `selected`, `angle` (route direction in radians, for the playhead), `onClick`, `title`.
- the hazard circle grows a pixel per doubling of its count and never past `size-hazard` plus 6px.
- render inside an `<svg>`. no glow, pulse, shadow or colour coding.

## LidarSweep

one lidar scan as a measured drawing: tiny dots at true scale around a small open triangle (the bike, heading up), a hairline to the closest return with its distance in bold, and a 2 m scale.

- props: `scan` (distances in decimetres, one per ray; 0 means no return), `rays` (120), `range` (12 m, the rplidar c1), `viewRange` (metres drawn; 7 by default so returns in the door zone read at thumbnail size), `heading` (degrees in the scan's frame, so the bike points up), `size` (px), `closest`, `scaleMeters`.
- used as the inspector thumbnail. on the map, `MapPlate` draws the same scan in place when the lidar layer is on.
- no sweeping arm, range rings or fades.

## Filmstrip

the whole ride in time: duotone thumbnails left to right, an event track of ticks above them (hairline for alerts, heavier and taller for confirmations, a bold count beside shared ones), a shared playhead, sparse time labels, and speed as a near-invisible line that firms up on hover. hovering floats a larger frame above the pointer.

- props: `ride`, `time` (seconds), `onScrub(seconds)`, `selectedId`, `onSelect(event)`, `noVideo` (flat frames), `hint`, `thumbHeight` (72).
- keyboard when focused: ← → one second, shift ← → previous and next event, j and k the same, space play and pause.
- give it the full width of the band (`size-filmstrip` tall) and about 150px of free space above for the hover frame.
- thumbnails are `PlaceholderFrame`s until real footage exists.

## PlaceholderFrame

a stand-in forward-camera frame drawn in the six stops: sky, facades with window rhythm, road, bike lane stripe, parked cars, sometimes a vehicle ahead.

- props: `seed` (deterministic layout), `width`, `height`, `vehicle` (`near`, `ahead`, or omit for random), `detections` (imx500 boxes as `highlight` hairlines with a one-word label), `noVideo` (a flat `frame-empty` rectangle labelled "no video").
- replace with `Duotone` frames from real footage. never show a placeholder in a city-facing export.

## Duotone

maps any photograph or video frame onto the six-stop ramp: `stop-0` in the shadows through to `stop-100` in the highlights, so imagery never breaks the monochrome.

- props: `src`, `alt`, `width`, `height`, `toggle` (show the "true color" link, default on), `trueColor` and `onToggle` to control it, or `defaultTrueColor`.
- true colour only on an explicit click.
- the filter's six values are fixed in the component; if a stop changes in `tokens.json`, update `RAMP` in the bundle source too.

## Inspector

the quiet right column (`size-inspector`) on `inspector-ground`, separated from the map by a shift in tone, never a border. text tokens inside it re-point to `inspector-ink` and `inspector-ink-muted`.

- props: `children`, `style`. place it over the right edge of the map and pass the same width to `MapPlate` as `insetRight`.
- children: `RideSummary` when nothing is selected, `EventInspector` when an event is.
- on the light plate this ground holds text at 3.80:1 and 4.07:1 (see contrast, as specified, in the brand book).

## RideSummary

the inspector's default state: route label, then date, time, distance, duration, average speed, alerts, confirmations and shared hazards touched, then the `StatStrip` against the rider's typical ride.

- props: `ride`, `typical` (`{alertsPerMi, confirmsPerMi, closest}`).

## EventInspector

the inspector with one moment selected: event type and time, place, the video frame with second-steps either side and a detections toggle, the lidar thumbnail beside the sensor readout, the tag chooser, a bare note, actions, and the shared-hazard line.

- props: `event`, `ride`, `tag` and `onTagChange(tag, event)` (or let it hold its own), `note`, `onNoteChange`, `onAction(action, event)`, `onScrub(seconds)`, `onOpenHazard(event)`.
- alerts offer confirm, dismiss as false alert, add to report, mark private, plus the one-line note on what dismissing does. confirmations offer add to report, mark private, remove confirmation.
- the shared line names a count and the dominant tag only, never other riders.

## SensorReadout

speed, closest object distance, bearing and imu jolt at one instant, as a tight `SummaryList` at 11px.

- props: `readout` as `{speed, closest, bearing, jolt}`.

## RideList

the narrow drawer behind the "rides" link: a filter, an optional "uploading from phone" line, then one row per ride with date, two bold numerals (alerts, confirmations), and the route label with distance. rows separate by whitespace only; the current ride's date is bold.

- props: `rides` as `[{id, date, label, distanceKm, alerts, confirms}]`, `currentId`, `onSelect(ride)`, `uploading`, `filter`, `onFilterChange`.
- empty: "no rides yet. your first upload will appear here."

## ReportList

the reports ledger: a sort line, then drafts and sent as bold lowercase headings with `ReportRow`s beneath.

- props: `drafts`, `sent` (arrays of reports), `sort` and `onSort`, `onOpen(report)`.
- empty group: "no reports. confirm a hazard in a ride to start one."

## ReportRow

one report on one line: hazard tag (bold), street or intersection, confirmations, co-signers, recipient office, date, and a status word in `ink-muted`.

- props: `report` as `{id, tag, place, confirmations, cosigners, recipient, date, status}`, `onClick`.
- statuses: draft, sent, acknowledged, in progress, resolved, closed without action. a plain word; nothing coloured or badged.

## HazardRecord

the shared hazard as an entity: tag, place, count of confirmations and riders across a date range, the confirmation history (yours by date, others aggregated), and existing reports.

- props: `hazard` as `{tag, place, count, riders, first, last, history: [{date, text}], reports}`, `onOpenReport`.
- opens from a map marker, a report or a news line. never lists another rider's route, footage or name.

## NewsItem

a city and policy line: date, source, a bold one-line headline (a link out when `href` is given), and an optional one-line summary.

- props: `date`, `source`, `headline`, `summary`, `href`.
- stack them with whitespace only; no cards, thumbnails or avatars. it reads like a dated ledger.

## ActivityItem

a one-line notification about a hazard you confirmed or reported. clicking opens the hazard or report.

- props: `date`, `children` (the sentence), `onClick`.

## StatsField

the stats screen: a flat `feature-ground` field with sourced statements set right in bold lowercase, after the deck's stats slide.

- props: `title`, `statements` (array of `{text, source}`), `image` and `imageAlt` (a halftone figure anchored bottom-left, such as `halftone-cyclist.png` from the imagery group).
- title in `title`, statements in `heading`, both in `on-feature`; sources in `small` in `on-feature-muted`.
- no gradient behind it, ever. every statement carries a date and a source.

## Statement

one sourced statement: a short bold paragraph in `heading`, the source beneath in `small` regular.

- props: `text`, `source`.

## EmptyLine

an empty or pending state as one line of regular text in `ink-muted`. no illustration, no icon.

- props: `children`.

## ProgressLine

the only loading signal: a 1px `highlight` hairline along the top edge. pass `value` (0 to 1) when known; omit it for a linear indeterminate run.

- on the light plate the hairline is 1.69:1 against the ground (kept per brief).
