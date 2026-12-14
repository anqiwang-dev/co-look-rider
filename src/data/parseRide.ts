/* phase 8: a recorded ride (docs/data-contract.md, "a ride as stored") to the app's Ride shape.
   runs offline, at import. alerts are derived here from the scans and the imu; realtime comes later. */
import type { City, Ride, RideEvent, RideFile } from './types';
import { clamp } from '../lib/util';

/** one recorded lidar rotation: t seconds since start, points as [angle deg, distance mm] or [angle, mm, quality] */
export interface RecordedScan {
  t: number;
  p: number[][];
}

export interface ParseOptions {
  /** rays kept for display (3 degree buckets) */
  rays?: number;
  /** sensor range, metres (rplidar c1) */
  range?: number;
  /** scans kept for the map's lidar layer */
  mapScans?: number;
  /** forward cone for proximity alerts, degrees either side of straight ahead */
  cone?: number;
  /** closest-return threshold that raises an alert, metres */
  alertM?: number;
  /** imu jolt threshold in g */
  joltG?: number;
  /** seconds between derived alerts */
  debounceS?: number;
  /** the unit's mounting yaw, degrees; scan angle 0 should face forward after this correction */
  mountYawDeg?: number;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const mPerLat = 110540;

/** project wgs84 onto a plate's local metres (same math as scripts/build-plate.mjs) */
export function projectToPlate(city: City, lat: number, lon: number): [number, number] {
  const g = city.geo;
  if (!g) throw new Error('plate has no geo anchor; rebuild it with scripts/build-plate.mjs');
  const mPerLon = 111320 * Math.cos((((g.south + g.north) / 2) * Math.PI) / 180);
  return [(lon - g.west) * mPerLon, (g.north - lat) * mPerLat];
}

/** true when the ride's extent sits inside the plate's bbox */
export function rideFitsPlate(file: RideFile, city: City): boolean {
  const g = city.geo;
  if (!g) return false;
  return file.track.every((f) => f.lat >= g.south && f.lat <= g.north && f.lon >= g.west && f.lon <= g.east);
}

function downsample(points: number[][], rays: number, rangeM: number, mountYawDeg: number): number[] {
  const out = new Array(rays).fill(0);
  for (const p of points) {
    const mm = p[1];
    if (!mm || mm > rangeM * 1000) continue;
    const ang = (((p[0] + mountYawDeg) % 360) + 360) % 360;
    const i = Math.round(ang / (360 / rays)) % rays;
    const dm = Math.max(1, Math.round(mm / 100));
    if (!out[i] || dm < out[i]) out[i] = dm;
  }
  return out;
}

function bearingText(angleDeg: number): string {
  let a = ((angleDeg + 180) % 360) - 180;
  const side = a < 0 ? 'left' : 'right';
  a = Math.abs(Math.round(a));
  return a <= 2 ? 'ahead' : `${a}° ${side}`;
}

/** snap a point to the nearest pair of named streets for a place label */
function placeAt(city: City, x: number, y: number): string {
  const segDist = (a: [number, number], b: [number, number]) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy || 1;
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / L2, 0, 1);
    return Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y);
  };
  const near = city.streets
    .map((s) => ({ name: s.name, d: segDist(s.a, s.b) }))
    .sort((p, q) => p.d - q.d);
  const first = near[0];
  if (!first || first.d > 120) return 'recorded location';
  const second = near.find((s) => s.name !== first.name && s.d < 90);
  return second ? `${first.name} at ${second.name}` : first.name;
}

export function parseRide(file: RideFile, scans: RecordedScan[], city: City, opts: ParseOptions = {}): Ride {
  const { rays = 120, range = 12, mapScans = 101, cone = 60, alertM = 1.5, joltG = 1.4, debounceS = 5, mountYawDeg = 0 } = opts;
  if (file.track.length < 2) throw new Error('ride has fewer than two gps fixes');

  const track = file.track.slice().sort((a, b) => a.t - b.t);
  const route: [number, number][] = track.map((f) => projectToPlate(city, f.lat, f.lon));
  const t = track.map((f) => f.t);
  const speed = track.map((f) => f.speed * 3.6);
  const cum: number[] = [0];
  for (let i = 1; i < route.length; i++) cum.push(cum[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]));
  const dur = t[t.length - 1];
  const total = cum[cum.length - 1];

  const at = (tt: number): { x: number; y: number; d: number; speed: number; heading: number } => {
    tt = clamp(tt, 0, dur);
    let i = 1;
    while (i < t.length - 1 && t[i] < tt) i++;
    const f = t[i] - t[i - 1] ? (tt - t[i - 1]) / (t[i] - t[i - 1]) : 0;
    return {
      x: route[i - 1][0] + (route[i][0] - route[i - 1][0]) * f,
      y: route[i - 1][1] + (route[i][1] - route[i - 1][1]) * f,
      d: cum[i - 1] + (cum[i] - cum[i - 1]) * f,
      speed: speed[i],
      heading: track[i].heading,
    };
  };

  const sorted = scans.slice().sort((a, b) => a.t - b.t);
  const scanAt = (tt: number): RecordedScan | null => {
    if (!sorted.length) return null;
    let best = sorted[0];
    for (const s of sorted) if (Math.abs(s.t - tt) < Math.abs(best.t - tt)) best = s;
    return best;
  };

  // derived system alerts: closest forward return under the threshold, debounced
  const derived: { t: number; closest: number; bearing: number; jolt: number }[] = [];
  let lastAlert = -Infinity;
  for (const s of sorted) {
    if (s.t - lastAlert < debounceS) continue;
    let closest = Infinity;
    let bAng = 0;
    for (const p of s.p) {
      const mm = p[1];
      if (!mm) continue;
      let ang = ((((p[0] + mountYawDeg) % 360) + 360) % 360);
      if (ang > 180) ang -= 360;
      if (Math.abs(ang) > cone) continue;
      if (mm / 1000 < closest) {
        closest = mm / 1000;
        bAng = ang;
      }
    }
    if (closest <= alertM) {
      derived.push({ t: s.t, closest, bearing: bAng, jolt: 0 });
      lastAlert = s.t;
    }
  }

  // recorded events (button presses, the unit's own alerts) keep their kind; jolt spikes become alerts
  const recorded = (file.events || []).map((e) => ({
    id: e.id,
    kind: e.kind,
    t: e.t,
    closest: e.closest ?? null,
    bearing: e.bearing ?? null,
    jolt: e.jolt ?? 0,
  }));
  for (const r of recorded) if (r.kind === 'alert' && r.jolt >= joltG) lastAlert = Math.max(lastAlert, r.t);

  type Raw = { kind: 'alert' | 'confirm'; t: number; closest: number | null; bearing: number | null; jolt: number; id?: string };
  const raw: Raw[] = [
    ...recorded.map((r) => ({ ...r }) as Raw),
    ...derived
      .filter((d) => !recorded.some((r) => r.kind === 'alert' && Math.abs(r.t - d.t) < 2))
      .map((d) => ({ kind: 'alert' as const, t: d.t, closest: d.closest, bearing: d.bearing, jolt: 0 })),
  ].sort((a, b) => a.t - b.t);

  const events: RideEvent[] = raw.map((r, i) => {
    const p = at(r.t);
    const sc = scanAt(r.t);
    const scan = sc ? downsample(sc.p, rays, range, mountYawDeg) : new Array(rays).fill(0);
    let closest = r.closest;
    if (closest == null) {
      const best = scan.filter(Boolean).sort((a, b) => a - b)[0];
      closest = best ? best / 10 : range;
    }
    return {
      id: r.id || 'e' + (i + 1),
      kind: r.kind,
      at: total ? p.d / total : 0,
      t: r.t,
      x: p.x,
      y: p.y,
      place: placeAt(city, p.x, p.y),
      tag: null,
      shared: null,
      readout: {
        speed: Math.round(p.speed * 10) / 10,
        closest: Math.round(closest * 10) / 10,
        bearing: r.bearing == null ? 'ahead' : bearingText(r.bearing),
        jolt: Math.round(r.jolt * 100) / 100,
      },
      scan,
    };
  });

  // scans for the map layer, evenly spaced along distance
  const layer: number[][] = [];
  for (let i = 0; i < mapScans; i++) {
    const frac = mapScans === 1 ? 0 : i / (mapScans - 1);
    let lo = 0;
    let hi = cum.length - 1;
    const target = frac * total;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (cum[m] < target) lo = m + 1;
      else hi = m;
    }
    const sc = scanAt(t[lo]);
    layer.push(sc ? downsample(sc.p, rays, range, mountYawDeg) : new Array(rays).fill(0));
  }

  const started = new Date(file.startedAt);
  const hh = String(started.getHours()).padStart(2, '0');
  const mm = String(started.getMinutes()).padStart(2, '0');
  const endPlace = placeAt(city, route[route.length - 1][0], route[route.length - 1][1]);
  const startPlace = placeAt(city, route[0][0], route[0][1]);

  return {
    id: file.id,
    date: `${MONTHS[started.getMonth()]} ${started.getDate()}, ${started.getFullYear()}`,
    start: `${hh}:${mm}`,
    label: startPlace === endPlace ? `around ${startPlace}` : `${startPlace} to ${endPlace}`,
    distanceKm: Math.round(total / 100) / 10,
    durationS: Math.round(dur),
    route,
    cum,
    speed,
    t,
    events,
    scans: layer,
    rays,
    range,
    gridAngle: city.gridAngle || 0,
  };
}
