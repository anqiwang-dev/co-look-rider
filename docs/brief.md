# co-look: desktop web app design brief

**cyclist based oncoming lidar obstacle and overwatch kit**
harvard gsd mde studio project. desktop web app first; mobile later.

---

## amendments (2026-11-09, override the body below)

- **a1. stats screen.** no full-screen gradient. the stats screen is a flat `feature-ground` field (#373377) with the halftone cyclist anchored bottom-left and the title and sourced statements set right in bold lowercase (#f6fcfe, sources in #8bcbf6), after the deck's stats slide. this replaces the stats-screen use of the gradient in 1.1, 9.2 and 13.11. the six-stop ramp appears only as map data (speed along the route, hazard density). it is never a page, screen or section background.
- **a2. contrast.** the light-plate pairs in 9.2 are kept exactly as specified even though four of them fall short of wcag aa (playhead and selected ring #8bcbf6 on #f6fcfe at 1.69:1; inspector text on #597ac1 at 3.80:1 and 4.07:1; the "no video" label at 4.07:1). they are listed in `design-system.md` with the one-token fix for each. revisit before any public release.
- **a3. additions not in the body.** a 1px solid keyboard focus outline (#1d1d44 light, #f6fcfe dark); the dark-plate inspector ground is #373377; on the dark plate the send button inverts to a #f6fcfe fill with #1d1d44 text; `feature-ground`, `on-feature` and `on-feature-muted` tokens for the stats screen.
- **a4. imagery.** six deck images live in `public/imagery/` (halftone cyclist, hardware schematic, rider illustration, cityscape, brakes, 404). rights for the stock photographs (brakes, 404) are unconfirmed.
- **a5. the deck pdf.** its text is inaccurate; use it only for visual and layout reference.
- **a6. map data.** the reference plate is a drawn schematic of back bay. production uses real building footprints (see `build-plan.md`, phase 3).

---

## 0. how to read this brief

sections 1 through 4 explain what the product is, what data it holds, and what the user is trying to do. sections 5 through 10 explain exactly what the screens contain and how they must look. section 11 is a list of things that must not appear. section 12 is a compact prompt that restates the visual rules for a design tool. section 13 lists the screens to produce.

when something here conflicts with a default or a template, this brief wins.

---

## 1. the problem

road cycling in boston is dangerous, and the danger is unevenly distributed and poorly documented. painted bike lanes exist on many streets, but a painted lane is not protection: it fills with parked cars, delivery trucks, potholes, debris, and door zones. cyclists know exactly where the bad spots are. city planners, transportation officials, and councilors do not, because the information lives in riders' heads and in scattered 311 complaints that carry no evidence, no location precision, and no sense of how many people share the problem.

the result: infrastructure money and maintenance attention get allocated on anecdote and squeaky-wheel politics rather than on measured hazard data.

### 1.1 stats by the numbers (sourced, november 2026)

use these on the stats screen or slide. each line is one statement with a date and a source. set them as short paragraphs in bold arial, lowercase, with the source in a lighter weight beneath.

- in 2025, boston's vision zero database (fed by boston ems) recorded 256 crashes that injured a cyclist. no cyclist deaths were recorded that year. source: boston globe, july 2026. https://bostonglobe.com/2026/07/09/metro/pedestrian-struck-killed-in-roxbury-crossing
- in 2024, the same database recorded 366 crashes involving cyclists, alongside 456 pedestrians injured and 12 killed. source: daily free press. https://dailyfreepress.com/?p=215017
- on july 9, 2026, louisa gag, a boston transportation planner and former livablestreets advocate who authored the city's vision zero progress reports, was killed on her bike by a recycling truck leaving a construction site. source: engineering news-record. https://www.enr.com/articles/boston-planners-cycling-death-prompts-city-pledge-to-advance-stalled-safety-projects
- after her death, mayor wu released a street safety plan and committed to monthly updates to the vision zero dashboard. advocates said the plan did not go far enough on speed reduction. source: boston.com, july 29, 2026. https://www.boston.com/news/local-news/2026/07/29/wu-unveiled-a-street-safety-plan-after-a-cyclist-was-killed-transit-advocates-say-it-doesnt-go-far-enough/
- the city's own crash data is inconsistent. boston cyclists union compared the city's vision zero database to massdot's crash database for fatal crashes involving vulnerable road users in boston, 2021 to may 2026: massdot listed 55, vision zero listed 44, and merging them produced 63 distinct fatal crashes. twenty fatal crashes in the state data never appeared in the city data. source: bcu labs crash map, 2026. https://bostoncyclistsunion.org/?p=16482
- boston committed to vision zero in 2015 with a goal of eliminating fatal and serious traffic crashes by 2030. source: boston.com, july 2026 (above).
- boston's low-stress bike network as of 2023: 59 miles of off-street paths, 17.5 miles of separated bike lanes, 8 miles of neighborhood routes. the 2017 go boston 2030 plan called for over 31 miles of priority bikeways plus 62 more miles by 2030. source: kittelson / city of boston. https://kittelson.com/ideas/the-future-of-biking-in-boston-creating-a-network-everyone-wants-to-use and https://mass.streetsblog.org/2022/09/06/mayor-wu-plans-announcement-on-bostons-bike-network/
- as of december 2025 the city said it had surpassed 15 miles of protected bike lanes; mayor wu's july 2026 letter cites nearly 20 miles built in five years, much of it quick-build flex posts. source: streetsblog mass, december 2025. https://mass.streetsblog.org/2025/12/05/boston-data-show-streets-with-new-bike-lanes-successfully-shift-traffic-from-cars-to-bikes and https://media.wbur.org/wp/2026/07/Streets_Letter-1.pdf
- blocked bike lanes are reported through 311, which cyclists describe as cumbersome. a third-party app, bike bureau, logged 570 boston-area blocked-lane reports in july 2026 alone, 330 of them inside boston. the city initially refused the app api access to 311 and says integration will reopen after a technology upgrade at the end of 2026. source: streetsblog mass, august 12, 2026. https://mass.streetsblog.org/2026/08/12/fed-up-with-blocked-bike-lanes-bike-bureau-wants-to-help-you-let-city-hall-know-it
- statewide, massachusetts recorded 354 traffic deaths in 2025; 76 were pedestrians. source: city of boston. https://www.boston.gov/news/ride-your-life

### 1.2 what the stats say about the product

two things matter for design. first, the data the city uses to decide is incomplete and self-contradictory, which is exactly the gap co-look fills: a continuous, geolocated, evidence-backed record collected by riders. second, bike bureau proves demand for one-tap reporting but only covers blocked lanes and only produces a 311 ticket. co-look covers all hazard types, attaches lidar and video, aggregates across riders, and produces a formal report rather than a ticket.

---

## 2. the thesis

put a small sensor on the bike. let it do two things at once:

1. **protect the rider in the moment.** the unit watches the road ahead and around the bike and warns the rider through a buzzer or haptic cue when something is closing fast or sitting in the path: a car pulling alongside, a vehicle drifting in, a pothole, a parked truck in the lane. this is the waze-like part, but it is sensor-driven and local. it does not depend on other users and it does not show the rider anyone else's data.

2. **build an evidence record for the city.** every alert is logged with location, time, video, and lidar geometry. the rider can also press a button on the handlebar to say "yes, this was a real hazard." after the ride, the rider reviews these moments on a desktop web app, tags them, and turns clusters of them into formal reports to the right city office.

the community element lives in the second job. individual rides are private. when many riders independently confirm hazards at the same location, those confirmations aggregate into a single shared hazard record with a count. reports to the city carry that count and can be co-signed. one rider's pothole is an anecdote. forty riders' confirmed pothole, with video, is a dataset.

privacy rule: the user never sees another rider's route, footage, or identity. they see counts and the fact that a hazard is shared.

---

## 3. hardware and data pipeline (context, not a screen)

**bike unit (forward-mounted, handlebar or stem):**
- rplidar c1 (2d 360° lidar, distance and bearing to nearby objects)
- imx500 ai camera (forward video with on-sensor object detection)
- adafruit gps (position, speed, heading)
- bno085 imu (orientation, vibration, impact detection)
- raspberry pi 5
- coin buzzers for rider alerts
- physical confirm button on the bar
- 20,000 mah power brick
- 3d printed enclosure

**flow:** unit streams to the rider's phone over local wireless during the ride. phone uploads the ride when it has connectivity. rider logs into the desktop web app to review.

**two event types, always visually distinct:**
- **system alert**: the unit detected something and buzzed the rider. machine-generated. may be a false positive.
- **rider confirmation**: the rider pressed the button. human-generated. high value. usually follows an alert within a few seconds but can occur alone.

---

## 4. users and jobs

**primary user: the commuting cyclist.** rides the same corridors repeatedly. wants to feel safer and wants the city to fix the specific things that scare them. reviews rides a few times a week. not a gis professional. comfortable with web apps.

**secondary audience: city recipients.** boston transportation department, vision zero team, 311, public works (surface defects), district city councilors. they receive exported reports. they do not log into co-look, so the export format matters.

**jobs, in order of frequency:**
1. look at my last ride and see where the system fired.
2. confirm or dismiss each moment, tag what it actually was.
3. see which hazards on my routes are shared by other riders.
4. build a report from a hazard and send it to the right office.
5. check whether the city responded.
6. read what is happening with cycling policy in my city.

---

## 5. information architecture

three top-level sections. navigation is persistent, minimal, text-only, lowercase bold arial.

```
co-look
├── rides          (default landing)
│   ├── ride list (collapsed left drawer)
│   └── ride detail: map + filmstrip + inspector
├── reports
│   ├── drafts
│   ├── sent
│   └── report composer / detail
└── news
    ├── city and policy
    └── activity on my hazards
```

hazards are an entity, not a section. a hazard is a shared, geolocated record aggregating confirmations across riders and time. hazards appear on the map in rides, are the unit of a report, and generate items in news. a hazard detail panel can open from any section.

---

## 6. section 1: rides

the main screen and the one that must look exceptional. single page: map in the upper portion, filmstrip along the bottom, narrow inspector at the right. no tabs, no toggle between map and video; both are always present and always linked.

### 6.1 layout (desktop, 1440 reference)
- map: roughly 70% of viewport height, full width minus the inspector.
- filmstrip: the lower band, 160 to 200 px tall, full width.
- inspector: right column around 320 px, overlapping the map edge, no border, separated by whitespace and a shift in background tone only.
- ride list: hidden behind a small bold text link at top left ("rides"). opens as a narrow left drawer.

### 6.2 the map
the heart of the product. full specification in section 9. in summary: a cartographic drawing built entirely from the six-stop palette, in the register of an architectural gis plate, not a consumer navigation map.

map contents for a ride:
- the ride route as a single thin continuous line.
- system alert markers along the route.
- rider confirmation markers along the route.
- shared hazard markers: locations where a confirmation on this ride coincides with a hazard record other riders have also confirmed. these carry a count.
- a playhead marker moving along the route as the filmstrip scrubs.
- optional layers toggled by plain lowercase text links (bold when active): lidar sweep at the playhead moment, speed as line weight, heading ticks.

interaction:
- click a marker to jump the filmstrip and video to that moment and populate the inspector.
- click anywhere on the route to scrub to that position.
- hover a shared hazard to see its count and dominant tag.
- scroll and drag for zoom and pan. no zoom buttons. a small text scale bar only.

### 6.3 the filmstrip
a horizontal strip representing the whole ride in time.

- a row of small video thumbnails, evenly spaced in time, ride start at left, end at right. thumbnails are duotoned into the palette (deep stop for shadows, pale stop for highlights) so they never break the monochrome.
- a thin event track above or below the thumbnails: a short hairline tick for every system alert, a heavier and taller tick for every rider confirmation. confirmations that coincide with a shared hazard get a tiny bold numeral beside the tick.
- a playhead line spanning the full strip height, synced with the map.
- sparse time labels in very small type.
- speed as an extremely thin line laid over the thumbnails, nearly invisible until hover.

interaction:
- drag the playhead or click anywhere to scrub; map follows.
- click a tick to snap to that event and open it in the inspector.
- keyboard: left and right arrows step frames, shift+arrow jumps between events, space plays and pauses, j and k step events backward and forward. show a one-line keyboard hint on first use.
- hovering the strip floats a larger preview frame above the hover point.

### 6.4 the video
full playback lives in the inspector when an event is selected, or in a larger floating frame when a thumbnail is clicked. it is not a third pane competing with the map. default duotone, with a text link "true color."

imx500 detection boxes (cars, pedestrians, other cyclists) can be drawn over the video as hairline rectangles in the highlight stop with a one-word lowercase label. off by default.

### 6.5 the inspector
a quiet right column. when nothing is selected it shows the ride summary as a vertical list of small label and value pairs: date, start and end time, distance, duration, average speed, alerts, confirmations, shared hazards touched. labels in a mid stop, values in bold in the deep stop. no boxes.

when an event is selected:
- event type and timestamp.
- the video frame at that moment with a few seconds of scrub either side.
- a tiny lidar sweep thumbnail for that instant.
- sensor readout as small text: speed, closest object distance and bearing, imu jolt magnitude.
- tag chooser: a short vertical list of plain lowercase text options. the chosen one is bold; the others are regular weight in a lighter stop. tag set: pothole or surface defect, debris, vehicle in bike lane, door zone, close pass, blocked or missing lane, dangerous intersection, construction, other. no chips, no pills.
- a free text note as a bare input.
- actions as bold text links: confirm, dismiss as false alert, add to report, mark private.
- if the location matches a shared hazard: "also confirmed by 14 riders" in small type, with the dominant tag and a link to the hazard record.

"dismiss as false alert" hides the event from the ride by default and records it as training feedback for the detector. the ui says so in one quiet line.

### 6.6 ride list drawer
a narrow left panel. one row per ride: date, auto-generated route label (start and end neighborhoods), distance, and two small bold numerals for alerts and confirmations. rows separated by whitespace only. current ride in bold. a text filter at the top for date range and tag.

### 6.7 stat strip
above the map or at the top of the inspector in default state: one line of small numerals for this ride against the user's typical ride: alerts per mile, confirmations per mile, closest pass distance. no chart. just numbers.

---

## 7. section 2: reports

### 7.1 model
a report is attached to one hazard, not one ride. a hazard accumulates confirmations across many rides and riders, so one report carries the whole history. riders who confirmed the hazard can co-sign a report drafted by someone else. co-signing shares only a name or an anonymous "rider in [neighborhood]" label, never rides.

### 7.2 report list
two groups, drafts and sent, as bold lowercase headings with rows beneath. each row: hazard tag, street or intersection, confirmation count, co-signer count, recipient office, date, status word. statuses: draft, sent, acknowledged, in progress, resolved, closed without action. status is a plain word in a lighter stop. nothing colored, nothing badged.

a sort line at the top as text: "by date · by confirmations · by status."

### 7.3 report composer / detail
a single page with generous whitespace, reading like a letter being laid out.

left column (the letter):
- recipient, suggested from tag: surface defects route to public works, lane obstruction and intersection design to boston transportation department, safety patterns to vision zero, anything can also go to the district councilor and 311. editable.
- subject line, auto-drafted from tag and location, editable.
- body text, auto-drafted in neutral civic language from the evidence, fully editable.
- signature and co-signer list.

right column (the evidence packet):
- a small map crop centered on the hazard, same cartographic style.
- one to four duotone video stills with timestamps.
- confirmation dates: yours listed, others as "n additional confirmations between [date] and [date]."
- a lidar geometry snapshot if relevant (how far the obstruction protrudes into the lane).

actions as bold text links: send, save draft, export packet, request co-signers, mark private.

### 7.4 export packet
produces a pdf suitable for a council binder and a geojson of the hazard point and route segments. wireframe needs only a confirmation line and a download link.

### 7.5 response tracking
when a report's status changes, the hazard record updates. if the city marks it resolved, the user is prompted on their next ride past the location to confirm the fix. the report detail shows a before and after pair of stills when both exist.

---

## 8. section 3: news

two streams on one page, plain text lists.

**city and policy:** short items about cycling infrastructure, street redesigns, council hearings, vision zero updates, community meetings, in the user's city. each item: date, source, one-line headline, optional one-line summary. links out. filter by neighborhood as text.

**activity on my hazards:** one-line notifications tied to hazards the user has confirmed or reported. "new confirmation on mass ave at beacon." "btd acknowledged your report." "a co-signer joined your draft." "hazard at comm ave marked resolved; confirm on your next ride?" each opens the hazard or report when clicked.

no cards, no feed layout with avatars. it reads like a dated ledger.

---

## 9. the map: full specification

the map is the single most important visual element. it must not look like apple maps, google maps, mapbox streets, or any default web basemap. it should look like a plate from an architecture or landscape portfolio: oma, snøhetta, mvrdv, field operations. formal, slightly severe, drawn rather than rendered.

### 9.1 register
- figure-ground drawing. building footprints as solid fills. streets as the negative space between them, or as hairlines. water as a flat field. parks as a flat field in an adjacent stop or a very fine hatch.
- no 3d, no shading, no shadows, no satellite imagery, no labels except where the design specifically places them.
- few line weights, each meaningful: one hairline for parcel and street edges, one slightly heavier for the ride route, one heavier still for a selected segment.
- extremely sparse labeling. major street names set very small, tracked out, placed along the street, lowercase bold arial, only at structural streets for the current zoom. neighborhood names in lowercase regular weight, slightly larger.
- a scale bar as a single thin line with a numeral. a north indicator as a single thin line with a lowercase n. both tiny, at a margin.

### 9.2 palette
six stops, dark to light, extracted from the project's own duotone imagery. this is the entire color system for the app. no color outside these six anywhere.

| stop | hex | role in the app |
|---|---|---|
| 0% | #1d1d44 | deepest. building footprints on the light plate; page ground on the dark plate; primary bold text; selected markers on the light plate |
| 20% | #373377 | secondary fills; body text; route line on the light plate; building outlines on the dark plate at hairline |
| 40% | #4c5aa2 | water fields; tertiary text and labels; inactive tag options |
| 60% | #597ac1 | midtone backdrop; parks; hover states; the inspector's tonal shift from the map |
| 80% | #8bcbf6 | highlight. selected markers and route on the dark plate; detection box hairlines; the playhead; active link underline |
| 100% | #f6fcfe | page ground on the light plate; white text on the dark plate; map ground |

the full linear gradient `linear-gradient(90deg, #1d1d44, #373377, #4c5aa2, #597ac1, #8bcbf6, #f6fcfe)` is permitted only as a continuous ramp for speed or density shading along the route or across a hazard heatmap layer (see amendment a1: it is never a background). it is never a decorative background on components, headers, or cards.

two map modes to show in wireframes:
- **light plate**: #f6fcfe ground, #1d1d44 footprints, #4c5aa2 water, #597ac1 parks, route in #373377, markers in #1d1d44, selected marker ringed in #8bcbf6.
- **dark plate**: #1d1d44 ground, hairline #373377 or #4c5aa2 footprint outlines, #373377 water, route in #f6fcfe, markers in #8bcbf6.

severity is never shown by hue. there is no red, orange, yellow, or green. type and severity are shown by size, weight, shape, and position on the six-stop ramp.

### 9.3 markers
- **system alert**: very small open circle, hairline stroke.
- **rider confirmation**: small solid circle.
- **shared hazard**: slightly larger open circle with a tiny bold numeral inside (the confirmation count). grows marginally with count, never into a bubble.
- **playhead / current position**: a short line perpendicular to the route, or a small open triangle on the heading.
- **selected**: a second concentric hairline ring at a fixed offset in #8bcbf6. no glow, no pulse, no shadow.

### 9.4 route
a single continuous line of constant weight. optional speed shading as line weight (thinner fast, heavier slow) or as the six-stop ramp applied along the line. start and end marked with a hairline tick, not a pin.

### 9.5 lidar layer
at the playhead moment, draw the lidar return as a sparse scatter of tiny dots around the bike position at true scale. the closest return connects to the bike by a hairline with a bold distance numeral. this should feel like a measured drawing, not a radar animation.

### 9.6 typography on the map
arial, same as the app. 8 to 10 px equivalent at 1440. street names bold lowercase tracked out along the path. tabular numerals. no halos behind text; placement handles legibility.

### 9.7 what the map must not do
no rounded tiles. no poi icons. no business names. no transit lines unless toggled as a hairline layer. no traffic coloring. no animated markers. no edge fog. no shadow on the map container. the map bleeds to the edges of its region with no frame.

---

## 10. visual system (entire app)

the reference is cargo (cargo.site) and the portfolios built on it: raw, text-forward, small bold arial on a plain ground, almost no interface chrome, hierarchy by weight and spacing alone.

### 10.1 type
- typeface: arial, system default. nothing else. no display face, no serif, no mono except for raw sensor numerals if desired (and even then arial tabular is preferred).
- weights: bold and regular only. bold is the default for anything the user reads first: headings, nav, labels, active states, actions, numerals. regular is for secondary text, descriptions, inactive states.
- case: lowercase as much as possible. headings lowercase. nav lowercase. labels lowercase. button text lowercase. sentence copy lowercase, including the first word. the only capitals are inside proper nouns where lowercase would be unreadable (btd, massdot can stay lowercase; a person's name keeps its capitals).
- size: small. 11 to 13 px for interface text, 9 to 10 px for metadata and map labels, headings 14 to 18 px bold. nothing above 24 px except possibly a single bold title on the stats screen.
- no italics anywhere.
- hierarchy from weight (bold vs regular), tone (position on the six-stop ramp), size in small increments, and whitespace. never from boxes, backgrounds, or borders.

### 10.2 layout
generous margins. strong left alignment with a few deliberate right-aligned blocks, echoing the deck's right-set headings. columns separated by whitespace and tone shifts, never by rules. components sit on the page; they are not placed inside containers. the whole thing should feel like a well-set text document that happens to have a map in it.

### 10.3 controls
all actions are bold lowercase text links in #1d1d44 on the light ground. hover shifts to #4c5aa2 or adds a hairline underline in #8bcbf6. where a true button is unavoidable (send), use bold text on a flat #1d1d44 rectangle with square corners, white text, no radius, no border. no pills. no icon buttons. no toggle switches; layer toggles are text that becomes bold when active. no dropdown chrome; selections are inline text lists. inputs are bare text on the page with a hairline underline on focus only.

### 10.4 imagery
all photography and video thumbnails are duotoned into the palette, deep stop for shadows and pale stop for highlights, matching the deck. true color on explicit click only.

### 10.5 motion
minimal. playhead moves linearly. panels slide with a short ease, no bounce. no spinners; a hairline progress bar at the top edge in #8bcbf6 if needed. no skeleton shimmer.

### 10.6 empty and edge states
empty ride list: one line of small regular text, "no rides yet. your first upload will appear here." empty report list: "no reports. confirm a hazard in a ride to start one." video unavailable: filmstrip frames as flat #597ac1 rectangles with a tiny "no video" label. upload pending: a single line in the ride list, "uploading from phone."

---

## 11. explicit prohibitions

anything on this list is a defect. check against it.

- em dashes in copy. commas or periods instead.
- pill-shaped tags, chips, badges.
- all caps or letterspaced uppercase labels. title case headings.
- italic type of any kind, especially italic serif display faces such as instrument serif.
- any typeface other than arial.
- borders, outlines, stroked containers.
- horizontal rules or divider lines.
- cards, panels with shadows, rounded rectangles as containers.
- rounded corners on anything except circular map markers.
- decorative dots, status dots, bullet dots as ornament.
- dot grid, line grid, or graph paper textures.
- gradients on components, headers, or backgrounds (the ramp is for map data only, amendment a1).
- glassmorphism, blur, translucency.
- any color outside the six stops. no accent. no red for danger. no green for resolved.
- icons as primary ui. text first. icons, if any, hairline and rare.
- toggle switches, segmented controls, tab bars with colored active underlines.
- hero sections, large display headlines, marketing layouts.
- avatars, user photos, profile circles.
- emoji.
- default map tiles from any consumer provider.
- spinners, skeleton shimmers.
- ai assistant chat panels, sparkle iconography.

---

## 12. compact prompt for a design tool

> design a desktop web app called co-look for cyclists who record rides with a handlebar lidar and camera unit, then review, tag, and report road hazards to city officials. three sections: rides (default), reports, news.
>
> rides is one page: a large map on top, a horizontal filmstrip of duotone video frames along the bottom with hairline ticks for system alerts and heavier ticks for rider confirmations, a shared playhead linking map and strip, and a quiet right inspector with event details and a plain lowercase text tag list. reports is a ledger of drafts and sent letters to city offices, each built from one hazard with a small map crop and video stills as evidence. news is two dated text lists: city cycling policy, and activity on hazards i have confirmed.
>
> the palette is exactly six stops and nothing else: #1d1d44, #373377, #4c5aa2, #597ac1, #8bcbf6, #f6fcfe. no accent color, no red, no green, no gray. the map is the centerpiece and must look like a figure-ground plate from an oma or snøhetta portfolio: solid building footprints, hairline streets, flat water, sparse tracked-out lowercase street labels, a single thin route line, open-circle and solid-circle markers, no 3d, no shading, no poi icons, nothing resembling a consumer basemap. show a light plate (#f6fcfe ground, #1d1d44 footprints) and a dark plate (#1d1d44 ground, hairline outlines, route in #f6fcfe).
>
> type is arial only, bold and regular, lowercase everywhere including the first word of sentences, set small (9 to 13 px interface text, headings 14 to 18 px bold). no italics. the feel is cargo.site: raw text-forward layout, hierarchy from weight and whitespace only. all controls are bold lowercase text links. inputs are bare text with a hairline underline on focus. square corners everywhere except circular markers.
>
> do not use: pills, chips, badges, all caps, title case, letterspaced labels, italics, any serif, any typeface but arial, borders, divider lines, cards, shadows, rounded containers, decorative dots, dot or line grid textures, gradients on components, blur, toggle switches, tab bars, icons as primary ui, avatars, emoji, spinners, skeleton shimmers, any color outside the six stops, any default map tiles. the result should feel like a measured architectural drawing that happens to be interactive.

---

## 13. screens to produce

1. rides, default state, light plate, ride loaded, nothing selected.
2. rides, system alert selected, inspector populated, video frame showing.
3. rides, rider confirmation matching a shared hazard, count visible, lidar layer on.
4. rides, dark plate variant of screen 1.
5. rides, ride list drawer open.
6. reports, list view with drafts and sent.
7. reports, composer with letter at left and evidence packet at right.
8. reports, detail of a resolved report with before and after stills.
9. news, both streams.
10. hazard detail panel opened from the map, with confirmation history and existing reports.
11. stats screen: the sourced statements from 1.1 set in bold lowercase arial on the flat feature ground with the halftone cyclist (amendment a1).

---

## 14. open items for the team

- exact recipient routing table for boston offices.
- whether co-signers appear by name or neighborhood label (default to neighborhood label).
- 311 api integration timing (city says end of 2026).
- mobile companion scope (later phase).
