/* time, position, scan and clock helpers for a ride. ported from the reference rideKit. */
import type { Ride, RideEvent } from './types';
import { clamp } from '../lib/util';

export interface RidePosition {
  x: number;
  y: number;
  /** route direction at t, radians */
  ang: number;
  /** index of the route point at or after t */
  i: number;
  /** km/h */
  speed: number;
  /** metres from the start */
  d: number;
}

export interface RideKit {
  N: number;
  /** ride duration, seconds */
  dur: number;
  /** total distance, metres */
  total: number;
  idxAt: (t: number) => number;
  posAt: (t: number) => RidePosition;
  nearest: (x: number, y: number) => { i: number; d: number };
  clock: (t: number, secs?: boolean) => string;
  scanAt: (t: number) => number[];
  headingGrid: (t: number) => number;
  /** events sorted by time */
  events: RideEvent[];
  /** the next event more than half a second ahead of t, or null (an addition for the filmstrip's jumping) */
  nextEvent: (t: number) => RideEvent | null;
  /** the previous event more than half a second behind t, or null */
  prevEvent: (t: number) => RideEvent | null;
}

const KITS = new WeakMap<Ride, RideKit>();

export function rideKit(ride: Ride): RideKit {
  let k = KITS.get(ride);
  if (k) return k;
  const R = ride.route;
  const T = ride.t;
  const N = R.length;
  const dur = T[N - 1];
  const total = ride.cum[N - 1];
  const idxAt = (t: number) => {
    let lo = 0;
    let hi = N - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (T[m] < t) lo = m + 1;
      else hi = m;
    }
    return lo;
  };
  const posAt = (t: number): RidePosition => {
    t = clamp(t, 0, dur);
    const i = Math.max(1, idxAt(t));
    const a = R[i - 1];
    const b = R[i];
    const f = T[i] - T[i - 1] ? (t - T[i - 1]) / (T[i] - T[i - 1]) : 0;
    return {
      x: a[0] + (b[0] - a[0]) * f,
      y: a[1] + (b[1] - a[1]) * f,
      ang: Math.atan2(b[1] - a[1], b[0] - a[0]),
      i,
      speed: ride.speed[i],
      d: ride.cum[i - 1] + (ride.cum[i] - ride.cum[i - 1]) * f,
    };
  };
  const nearest = (x: number, y: number) => {
    let bi = 0;
    let bd = Infinity;
    for (let i = 0; i < N; i++) {
      const dx = R[i][0] - x;
      const dy = R[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bd) {
        bd = d;
        bi = i;
      }
    }
    return { i: bi, d: Math.sqrt(bd) };
  };
  const pad = (n: number) => String(n).padStart(2, '0');
  const clock = (t: number, secs = true) => {
    const [hh, mm] = ride.start.split(':').map(Number);
    const s = hh * 3600 + mm * 60 + Math.round(t);
    return pad(Math.floor(s / 3600) % 24) + ':' + pad(Math.floor(s / 60) % 60) + (secs ? ':' + pad(s % 60) : '');
  };
  const scanAt = (t: number) => {
    const p = posAt(t);
    return ride.scans[Math.round((p.d / total) * (ride.scans.length - 1))];
  };
  const headingGrid = (t: number) => (-posAt(t).ang * 180) / Math.PI - ride.gridAngle;
  const events = ride.events.slice().sort((a, b) => a.t - b.t);
  const nextEvent = (t: number) => events.find((e) => e.t > t + 0.5) || null;
  const prevEvent = (t: number) => {
    for (let i = events.length - 1; i >= 0; i--) if (events[i].t < t - 0.5) return events[i];
    return null;
  };
  k = { N, dur, total, idxAt, posAt, nearest, clock, scanAt, headingGrid, events, nextEvent, prevEvent };
  KITS.set(ride, k);
  return k;
}
