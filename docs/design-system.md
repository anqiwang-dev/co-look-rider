# co-look design system

exported from the co-look design system artifact on claude.ai (2026-11-09). component names (`MapPlate`, `Filmstrip` ...) refer to `design/reference/components.js`; their props and guidelines are in `docs/components.md`; token values are in `design/tokens.json` and `design/tokens.css`.

co-look (cyclist based oncoming lidar obstacle and overwatch kit) is a desktop web app where cyclists review rides recorded by a handlebar lidar and camera unit, tag the moments the unit fired, and turn shared hazards into formal reports to boston city offices. the register is a cargo.site portfolio crossed with an architectural gis plate: small bold arial on a plain ground, almost no chrome, and a figure-ground map that looks drawn rather than rendered. the whole thing should read like a well-set text document that happens to have a map in it.

## voice and copy

- write everything lowercase: headings, nav, labels, buttons, sentence copy including the first word. keep capitals only inside a person's name. agency acronyms stay lowercase (btd, massdot, bcu).
- never use em dashes or double hyphens. use a comma or a period.
- write in short, plain, civic sentences. the rider is "you"; other riders are counts, never people. "also confirmed by 14 riders", not "14 people agree with you".
- no exclamation marks, no emoji, no italics, no title case.
- empty states are one line of `ui` in `ink-muted`:
  - ride list: "no rides yet. your first upload will appear here."
  - report list: "no reports. confirm a hazard in a ride to start one."
  - upload pending: "uploading from phone"
  - video unavailable: "no video", in `meta` on a flat `frame-empty` frame.
- notifications read like a ledger: "new confirmation on mass ave at beacon." "btd acknowledged your report." "a co-signer joined your draft." "hazard at comm ave marked resolved; confirm on your next ride?"
- dismissing an event says what it does in one quiet line: "dismissing hides this moment and helps the detector learn what a false alert looks like."
- privacy rule in copy: never show another rider's route, footage or identity. co-signers appear as "rider in back bay" unless they choose to show a name.

## color

the palette is exactly six stops, dark to light, taken from the project's duotone imagery: `stop-0` #1d1d44, `stop-20` #373377, `stop-40` #4c5aa2, `stop-60` #597ac1, `stop-80` #8bcbf6, `stop-100` #f6fcfe. nothing else, anywhere. no accent, no red for danger, no green for resolved, no gray.

- use the semantic tokens, not the stops, in components: `ground`, `ink`, `ink-body`, `ink-muted`, `highlight`, `playhead`, `action-fill`, `on-action`, `inspector-ground`, `inspector-ink`, `inspector-ink-muted`, and the `map-*` family. they flip between the two plates.
- the light plate is the default theme: `stop-100` ground, `stop-0` footprints and text. the dark plate is the second theme: `stop-0` ground, hairline footprints, `stop-100` route and text.
- show severity and type by size, weight, shape and position on the ramp. never by hue.
- the six-stop ramp appears only as data: along the route (speed as a ramp) or across a hazard density layer on the map. never as a page, screen or section background, and never on a component, header or card.
- feature screens (the stats screen) sit on flat `feature-ground` with `on-feature` and `on-feature-muted` text, after the deck's stats slide.

### contrast, as specified

these pairs are kept exactly as the brief specifies and fall short of wcag aa. change the alias on the token to fix one; every component follows.

| pair | ratio | floor | used for |
|---|---|---|---|
| `highlight` / `playhead` on light `ground` | 1.69:1 | 3:1 | playhead, selected ring, link underline, detection boxes, focus underline |
| `inspector-ink` on light `inspector-ground` | 3.80:1 | 4.5:1 | inspector values and chosen tag |
| `inspector-ink-muted` on light `inspector-ground` | 4.07:1 | 4.5:1 | inspector labels and inactive tags |
| `stop-100` label on `frame-empty` | 4.07:1 | 4.5:1 | "no video" |

the in-palette fix, if wanted: point `highlight` at `stop-40` for the light theme (6.16:1) and `inspector-ground` at `stop-100` for the light theme, letting the map's density separate the column. everything on the dark plate passes.

## type

- arial only, bold and regular only, set small. the stack falls back to liberation sans and arimo, which share arial's metrics, where arial is not installed.
- bold is the default for what is read first: `ui-strong` for nav, actions, values, chosen options; `heading` and `subheading` for headings; `small-strong` for numerals. regular is for secondary text: `ui`, `small`, `meta`.
- interface text is 11 to 13px (`ui`, `ui-strong`, `small`), metadata 10px (`meta`), map labels 9px (`map-street`, `map-numeral`), headings 14 to 18px. only `title` (24px) on the stats screen goes larger.
- use tabular numerals everywhere numbers line up.
- build hierarchy from weight, tone (`ink`, `ink-body`, `ink-muted`), small size steps and whitespace. never from boxes, backgrounds or borders.

## layout

- strong left alignment, generous margins (`space-6` gutter at the 1440 reference, `space-8` on letter and news pages), with a few deliberate right-aligned blocks that echo the deck's right-set headings.
- separate columns with whitespace and a tone shift only. components sit on the page; they are never placed inside containers.
- rides is one page: map in the upper ~70%, `Filmstrip` along the bottom (`size-filmstrip`), `Inspector` at the right (`size-inspector`) overlapping the map edge on `inspector-ground`. the ride list hides behind a bold "rides" link at top left and opens as a `size-drawer` drawer.
- reports and news read like a ledger: dated rows, whitespace between them, no rules.

## controls

- every action is a bold lowercase `TextLink` in `ink`. hover moves to `link-hover` and adds a `stroke-hairline` underline in `highlight`.
- the only true button is `Button` (send): `ui-strong` in `on-action` on a flat `action-fill` rectangle, `radius-none`, no border.
- layer toggles, tag choosers and sort lines are `OptionList`: plain text, the chosen one in `ink` bold, the rest regular in `ink-muted`. no switches, chips, pills, segmented controls or dropdown chrome.
- inputs are bare text (`TextInput`); a `stroke-hairline` underline in `highlight` appears on focus only.
- keyboard focus is a 1px solid `focus` outline at a 2px offset (an addition: the brief names none).

## the map

`MapPlate` is the centerpiece. it is a figure-ground plate in the manner of an oma or snøhetta portfolio drawing: solid footprints, streets as negative space, flat water, flat or hatched parks, sparse tracked-out labels. it must never resemble a consumer basemap.

- footprints `map-figure` (dark plate: `map-figure-line` hairline outlines), water `map-water`, parks `map-park` with `map-park-hatch`, route `map-route` at `stroke-route`.
- no 3d, shading, shadows, satellite imagery, poi icons, business names, traffic colour, transit lines, rounded tiles, edge fog or animated markers. the map bleeds to the edges of its region with no frame or shadow.
- labels: `map-street` set along structural streets for the current zoom, `map-place` for neighbourhoods and water, `map-label` on ground and `map-label-on-water` on water. no halos; placement handles legibility.
- scale bar and north indicator are single `map-rule` hairlines with a numeral and a lowercase n, tiny, at the bottom-left margin. no zoom buttons: scroll to zoom, drag to pan.
- the bundled plate is a schematic of back bay drawn for this system (street order and names follow back bay; lots and depths are drawn, not surveyed). pass real footprints as `city` for production.

### markers

one language on the map, the filmstrip and the inspector. use `Marker`.

| event | map | filmstrip tick |
|---|---|---|
| system alert (machine, may be false) | open circle, `size-marker`, `stroke-hairline` | `size-tick-alert`, `stroke-hairline` |
| rider confirmation (human, high value) | solid circle, `size-marker` | `size-tick-confirm`, `stroke-confirm` |
| shared hazard (a confirmation others share) | open circle `size-hazard` with the count in `map-numeral`; grows a pixel per doubling | the count in `small-strong` beside the tick |
| playhead | short line across the route in `playhead` at `stroke-selected` | full-height line in `playhead` |
| selected | second ring at `size-ring-offset` in `highlight`, `stroke-hairline` | the tick turns `ink` |

no glow, pulse or shadow on any marker. all marker fills and strokes are `map-marker`.

### lidar

`LidarSweep` draws a scan as a sparse scatter of tiny dots at true scale around the bike; the closest return connects to the bike with a hairline and a bold distance numeral. it should feel like a measured drawing, not a radar animation: no sweeping arm, no range rings, no fade.

## filmstrip and video

- `Filmstrip` is the whole ride in time: duotone thumbnails left to right, an event track of ticks above them, a shared playhead, sparse `meta` time labels, and speed as a near-invisible line that firms up on hover.
- keyboard: ← → step a second, shift + ← → jump between events, j and k step events, space plays and pauses. show the one-line `KeyHint` on first use.
- full video lives in the inspector when an event is selected. it never becomes a third pane. imx500 detection boxes are `stroke-hairline` rectangles in `highlight` with a one-word lowercase label, off by default.
- `PlaceholderFrame` stands in for forward-camera frames until real footage exists. it is drawn in the six stops so it never breaks the monochrome.

## imagery

- duotone every photograph and video frame into the palette with `Duotone`: `stop-0` in the shadows through the ramp to `stop-100` in the highlights. offer "true color" as a text link; never show true colour by default.
- the deck's photographs are already duotoned and several are halftoned; show them as supplied. the halftone dot is part of the imagery, never a ui texture.
- the imagery group lists each file and where it belongs: the halftone cyclist on the stats screen, the hardware schematic on hardware pages, the three shouting riders on the 404 page.

## motion and loading

- minimal. the playhead moves linearly. panels slide in about 160ms with a plain ease-out, no bounce.
- no spinners and no skeleton shimmer. if something loads, use `ProgressLine`: a hairline in `highlight` along the top edge.

## iconography

there is none. text first, always. the only drawn marks are the map markers, the playhead, the lidar scatter and the scale and north hairlines. arrows in key hints are typed characters (← →), not icons. no avatars, profile circles or sparkle iconography.

## never

each of these is a defect: em dashes; pills, chips, badges; all caps, letterspaced uppercase, title case; italics of any kind; any typeface but arial; borders, outlines, stroked containers; horizontal rules or dividers; cards, shadowed panels, rounded rectangles; rounded corners on anything but circular markers; decorative or status dots; dot or line grid textures; gradient backgrounds of any kind (the ramp is for map data only); glassmorphism, blur, translucency; any colour outside the six stops; icons as primary ui; toggle switches, segmented controls, tab bars with coloured underlines; hero sections and large display headlines; avatars; emoji; default map tiles; spinners and skeleton shimmers; ai chat panels.

## which component for which screen

- rides: `Nav`, `MapPlate`, `Filmstrip`, `Inspector` holding `RideSummary` (nothing selected) or `EventInspector` (an event selected), `RideList` in the drawer, `StatStrip`, `KeyHint`. see the `RidesScreen` pattern.
- hazard detail: `HazardRecord`, opened from any marker, report or news line.
- reports: `ReportList` (drafts and sent), a letter laid out with `TextInput` at left and a `MapPlate` crop (`focus`), `PlaceholderFrame` stills and `SummaryList` at right; `Button` to send.
- news: `NewsItem` for city and policy, `ActivityItem` for activity on your hazards.
- stats: `StatsField` with `Statement`s on `feature-ground`, the halftone cyclist anchored bottom-left.
- everywhere: `EmptyLine`, `ProgressLine`.

## imagery files (public/imagery/)

images from the co-look deck, supplied by the team. most are already duotoned into the six stops; show them as supplied, or through `Duotone` if a file arrives in true colour. the halftone dot belongs to the image, never to the interface.

- `halftone-cyclist.png`: halftone rider on a transparent ground. the stats screen figure, anchored bottom-left on `feature-ground`.
- `schematic.png`: hand sketch of the bike unit (rplidar c1, imx500 camera, raspberry pi 5, bno085 imu, adafruit gps, coin buzzers, power brick, phone link), white line on transparent. place it on `feature-ground` or `stop-0`, never on the light ground, where it disappears.
- `illustration.png`: ink line drawing of a rider with a `stop-60` fill on white. onboarding and empty states with room for it.
- `cityscape.png`: halftone duotone of a street corner, the deck's title image. title and about pages, full-bleed; never as an app hero.
- `brakes.png`: a gloved hand on a brake lever, duotone. editorial pages only.
- `404.png`: three riders shouting, duotone. the 404 and error page.

there is no logo file; set "co-look" in arial bold. confirm rights for the stock photographs (`brakes.png`, `404.png`) before anything leaves the studio.
