# data contract (v0, draft)

the shapes the bike unit, the phone upload and the web app agree on. v0 matches what the reference components consume (`design/reference/index.d.ts`) so the app can be built before the logger is final. change it here first, then in both places.

## a ride as stored (what the logger should produce)

one folder per ride:

```
ride-2026-11-06T07-42-00/
  ride.json        metadata, gps track, events (below)
  scans.bin        lidar scans (or scans.jsonl while prototyping)
  video.mp4        forward camera, h.264, timestamps aligned to ride.json
  detections.jsonl optional imx500 boxes, one line per frame with detections
```

### ride.json

```json
{
  "id": "r-2026-11-06-am",
  "unit": "colook-01",
  "startedAt": "2026-11-06T07:42:00-05:00",
  "track": [{ "t": 0.0, "lat": 42.35201, "lon": -71.07093, "speed": 5.8, "heading": 291.0 }],
  "events": [{ "id": "e1", "kind": "alert", "t": 31.4, "cause": "closing", "closest": 1.4, "bearing": -57, "jolt": 0.31 }],
  "imu": { "rate": 50, "file": "imu.csv" },
  "video": { "file": "video.mp4", "offset": 0.0 }
}
```

- `t` is seconds since `startedAt` everywhere (track, events, scans, video frames). the unit's clock is disciplined by gps time.
- `track`: 1 to 5 hz gps fixes. `lat`/`lon` wgs84, `speed` m/s, `heading` degrees clockwise from true north.
- `events.kind`: `alert` (the unit buzzed) or `confirm` (the rider pressed the bar button). a confirm that follows an alert within a few seconds keeps its own entry; the app links them.
- `closest` metres, `bearing` degrees relative to heading (negative left, positive right), `jolt` g from the imu.

### scans

rplidar c1 at about 10 hz. store full scans; the app downsamples to 120 rays (3°) for display. each scan: `t`, then `[angle_deg, distance_mm, quality]` triples, angle relative to the unit's forward axis. record the unit's mounting yaw once per ride so scans can be rotated to the bike heading.

## a ride as the app uses it (`Ride` in the reference)

the app projects the track to local metres for drawing and resamples it.

| field | meaning |
|---|---|
| `route` | `[x, y]` in plate metres (y down, north up) |
| `cum` | cumulative distance per route point, metres |
| `speed` | km/h per route point |
| `t` | seconds since start per route point |
| `events[]` | `{id, kind, t, x, y, place, tag, shared, readout, scan}` |
| `scans[]` | 101 evenly spaced scans along the ride for the map's lidar layer, decimetres per ray, 0 for no return |
| `rays`, `range` | 120 rays, 12 m (rplidar c1) |
| `gridAngle` | only for the schematic plate; real plates use 0 and absolute bearings |

`place` ("comm ave at gloucester st") comes from snapping the event to the nearest street pair in the plate data. `tag` is the rider's choice from the nine tags in the brief (6.5). `shared` is filled from the hazard store, never from other riders' raw data.

## hazard

```json
{ "id": "h-mass-marlborough-pothole", "lat": 42.3502, "lon": -71.0880, "tag": "pothole or surface defect",
  "place": "mass ave at marlborough st", "count": 41, "riders": 23, "first": "2026-08-14", "last": "2026-11-06",
  "status": "acknowledged", "reports": ["p3"] }
```

a confirmation joins a hazard when it falls within a radius (start at 15 m) and shares the tag, or the tag is unset. counts are per confirmation; `riders` is distinct riders. the app never exposes which riders.

## report

```json
{ "id": "p3", "hazard": "h-mass-marlborough-pothole", "recipient": "public works", "subject": "...", "body": "...",
  "cosigners": [{ "label": "rider in back bay" }], "status": "acknowledged", "sentAt": "2026-10-28", "stills": ["e11@t"] }
```

statuses: draft, sent, acknowledged, in progress, resolved, closed without action.

## open questions for the hardware side

- does the pi run detection and buzz locally only, or also mark which sensor triggered (lidar, camera, imu)? the `cause` field assumes it can.
- confirm-button debounce and how long after an alert a press counts as confirming it.
- video resolution and whether full video uploads or only clips around events (storage and upload time on a phone).
