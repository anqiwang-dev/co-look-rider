import { useMemo } from 'react';
import type { City, Ride } from '../data/types';

/* the ride's plate, the flat co-look map in either plate, drawn so html can sit exactly over
   it: the view is fitted to the route and widened to the element's own shape, so plate
   metres and pixels stay in step. the route is the one strong line, in the purple, on a
   casing of the ground so it holds over any street (anqi's call, nov 27: strava's activity
   map, in co-look's purple). */

export interface View {
  x: number;
  y: number;
  w: number;
  h: number;
  /** pixels per plate metre */
  s: number;
}

export interface Inset {
  top: number;
  bottom: number;
  side: number;
}

/** a view of the route that keeps it clear of the edges (px) */
export function fitView(route: [number, number][], w: number, h: number, inset: Inset, maxScale = 1.5): View {
  const xs = route.map((p) => p[0]);
  const ys = route.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const iw = Math.max(40, w - inset.side * 2);
  const ih = Math.max(40, h - inset.top - inset.bottom);
  const s = Math.min(iw / Math.max(x1 - x0, 1), ih / Math.max(y1 - y0, 1), maxScale);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return { x: cx - (inset.side + iw / 2) / s, y: cy - (inset.top + ih / 2) / s, w: w / s, h: h / s, s };
}

/** where the ride was at t, in plate metres */
export function placeAt(ride: Ride, t: number): [number, number] {
  const r = ride.route;
  const ts = ride.t;
  let k = ts.findIndex((x) => x >= t);
  if (k < 0) return r[r.length - 1];
  if (k === 0) return r[0];
  const a = r[k - 1];
  const b = r[k];
  const f = ts[k] > ts[k - 1] ? Math.min(1, Math.max(0, (t - ts[k - 1]) / (ts[k] - ts[k - 1]))) : 1;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

export function RidePlate({ city, ride, view }: { city: City; ride: Ride; view: View }) {
  const route = useMemo(() => ride.route.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(''), [ride]);
  const streets = useMemo(
    () =>
      city.streets.map((s, i) => (
        <line
          key={i}
          x1={s.a[0]}
          y1={s.a[1]}
          x2={s.b[0]}
          y2={s.b[1]}
          className={s.kind === 'major' ? 'cl-map-streetline cl-map-streetline--major' : 'cl-map-streetline'}
        />
      )),
    [city],
  );
  const start = ride.route[0];
  const end = ride.route[ride.route.length - 1];
  return (
    <svg className="cl-sv-plate" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} preserveAspectRatio="none" aria-hidden>
      <rect x={view.x} y={view.y} width={view.w} height={view.h} className="cl-map-ground" />
      <path d={city.parks} className="cl-map-park" />
      <path d={city.water} className="cl-map-water" />
      <path d={city.bridges} className="cl-map-bridge" />
      <g>{streets}</g>
      <path d={city.buildings} className="cl-map-figure" vectorEffect="non-scaling-stroke" />
      <path d={route} className="cl-sv-route-case" vectorEffect="non-scaling-stroke" />
      <path d={route} className="cl-sv-route" vectorEffect="non-scaling-stroke" />
      <circle cx={start[0]} cy={start[1]} r={5 / view.s} className="cl-sv-start" vectorEffect="non-scaling-stroke" />
      <circle cx={end[0]} cy={end[1]} r={5 / view.s} className="cl-sv-end" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
