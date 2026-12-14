/* a minimal gpx track reader for the phone's redundant gps recording. any tracking app's
   gpx export works; only trkpt lat, lon and time are needed. */
import type { TrackFix } from './types';

export interface GpxPoint {
  time: number; // ms since epoch
  lat: number;
  lon: number;
}

export function parseGpx(xml: string): GpxPoint[] {
  const pts: GpxPoint[] = [];
  const re = /<trkpt[^>]*lat="([-\d.]+)"[^>]*lon="([-\d.]+)"[^>]*>([\s\S]*?)<\/trkpt>/g;
  const reFlipped = /<trkpt[^>]*lon="([-\d.]+)"[^>]*lat="([-\d.]+)"[^>]*>([\s\S]*?)<\/trkpt>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const t = /<time>([^<]+)<\/time>/.exec(m[3]);
    if (!t) continue;
    pts.push({ time: Date.parse(t[1]), lat: Number(m[1]), lon: Number(m[2]) });
  }
  if (!pts.length) {
    while ((m = reFlipped.exec(xml))) {
      const t = /<time>([^<]+)<\/time>/.exec(m[3]);
      if (!t) continue;
      pts.push({ time: Date.parse(t[1]), lat: Number(m[2]), lon: Number(m[1]) });
    }
  }
  return pts.filter((p) => Number.isFinite(p.time)).sort((a, b) => a.time - b.time);
}

const mPerLat = 110540;

/** gpx points to the contract's track shape, with speed and heading derived from motion */
export function gpxToTrack(pts: GpxPoint[], startedAt: string): TrackFix[] {
  const t0 = Date.parse(startedAt);
  const out: TrackFix[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const t = (p.time - t0) / 1000;
    if (t < 0) continue;
    const q = pts[Math.min(i + 1, pts.length - 1)];
    const r = pts[Math.max(i - 1, 0)];
    const dt = (q.time - r.time) / 1000 || 1;
    const mPerLon = 111320 * Math.cos((p.lat * Math.PI) / 180);
    const dx = (q.lon - r.lon) * mPerLon;
    const dy = (q.lat - r.lat) * mPerLat;
    const speed = Math.hypot(dx, dy) / dt;
    let heading = (Math.atan2(dx, dy) * 180) / Math.PI;
    if (heading < 0) heading += 360;
    out.push({ t: Math.round(t * 100) / 100, lat: p.lat, lon: p.lon, speed: Math.round(speed * 100) / 100, heading: Math.round(heading * 10) / 10 });
  }
  return out;
}

/** prefer the unit's own fixes; the phone fills gaps longer than maxGapS and the uncovered ends */
export function mergeTracks(unit: TrackFix[], phone: TrackFix[], maxGapS = 5): TrackFix[] {
  if (unit.length < 10) return phone.length ? phone : unit;
  if (!phone.length) return unit;
  const merged: TrackFix[] = [];
  const phoneBetween = (a: number, b: number) => phone.filter((p) => p.t > a && p.t < b);
  // the uncovered start
  for (const p of phoneBetween(-Infinity, unit[0].t)) merged.push(p);
  for (let i = 0; i < unit.length; i++) {
    merged.push(unit[i]);
    if (i < unit.length - 1 && unit[i + 1].t - unit[i].t > maxGapS) for (const p of phoneBetween(unit[i].t, unit[i + 1].t)) merged.push(p);
  }
  // the uncovered end
  for (const p of phoneBetween(unit[unit.length - 1].t, Infinity)) merged.push(p);
  return merged;
}
