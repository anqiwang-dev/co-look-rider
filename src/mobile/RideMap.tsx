import { useEffect, useMemo, useRef, useState, type MouseEvent as RMouseEvent } from 'react';
import type { City, Ride, RideEvent } from '../data/types';
import { useSize } from '../lib/useSize';
import { cx } from '../lib/util';
import { loadPlate, nearestAround, stillFor } from './store';
import { RidePlate, fitView, placeAt, type Inset, type View } from './RidePlate';
import { latLonToPlate, onPlate, plateToLatLon } from './geo';
import { PanMap, type PanMapHandle, type PanStart, type PanView } from './PanMap';
import { Picto, SHORT } from './HazardPicker';
import { readMoment } from './reading';
import { familyOf } from './families';
import './fix-map.css';

/** the moments a ride's map carries a bubble for: those given, or, on a ride with no
 *  camera, its first few moments, so every ride shows something where it happened */
function bubbleMoments(ride: Ride, bubbles: RideEvent[]): RideEvent[] {
  const framed = bubbles.filter((b) => stillFor(ride, b));
  if (framed.length) return framed;
  return (bubbles.length ? bubbles : ride.events).slice(0, 3);
}

/** what a bubble holds: the camera's frame, or, with no footage, a drawing of what the unit
 *  read there on the ground colour, marked as no photo */
function BubbleFace({ ride, e }: { ride: Ride; e: RideEvent }) {
  const src = stillFor(ride, e);
  if (src) return <img src={src} alt="" draggable={false} />;
  return (
    <span className="cl-sv-bub__none">
      <Picto tag={readMoment(ride, e).tag || e.tag || 'other'} />
    </span>
  );
}

/* the ride's map at the top of its page, as strava opens an activity (anqi's call, nov 27):
   the route in the purple, the camera's real frames for your flags in speech bubbles
   beside where they happened (nov 29), the way strava pins photos, and every other moment the unit noticed as
   a small mark. a dot follows the charts below as you run a finger along them. tapping a
   callout or a mark opens what the camera saw. the list of rides draws the same callouts,
   smaller, on each ride's map. */

export interface RideMapProps {
  ride: Ride;
  city: City;
  /** the moments that get a frame (your flags, or the closest moments) */
  bubbles: RideEvent[];
  /** seconds: where the dot sits; null for no dot */
  time: number | null;
  onOpen: (e: RideEvent) => void;
  height?: string;
  /** one kind's places, numbered as the list numbers them (dec 13 walk): small marks in
   *  that kind's colour, shown only while a kind is picked */
  marks?: { e: RideEvent; n: number }[];
  /** the kind the marks are */
  markKind?: string | null;
  /** a place to move the map to (a row was tapped): its moment, and when it was asked */
  focus?: { id: string; at: number } | null;
  /** the map full screen (?map=1): it takes the wheel and every gesture. inline, a swipe
   *  up or down scrolls the page and the wheel scrolls it too */
  full?: boolean;
}

// room round the route for the bubbles, which sit beside their points (nov 29)
const INSET: Inset = { top: 44, bottom: 36, side: 72 };
const BW = 56; // a bubble's size, px (dec 13, anqi: the photos smaller; was 76 x 60)
const BH = 44;
const GAP = 11; // from the point to the bubble's near edge: the tail

/** the moments a ride's map carries a frame for: your flags, else its closest three */
export function framedMoments(ride: Ride, n = 3): RideEvent[] {
  const flagged = ride.events.filter((e) => e.kind === 'confirm');
  if (flagged.length) return flagged.slice(0, 5);
  const dur = ride.durationS || 1;
  const out: RideEvent[] = [];
  for (let i = 0; i < n; i++) {
    const part = ride.events
      .filter((e) => e.t >= (dur * i) / n && e.t < (dur * (i + 1)) / n)
      .map((e) => ({ e, d: nearestAround(ride, e.t) }))
      .filter((x) => x.d !== null) as { e: RideEvent; d: number }[];
    const best = part.sort((a, b) => a.d - b.d)[0]?.e;
    if (best) out.push(best);
  }
  return out.sort((a, b) => a.t - b.t);
}

/** where each bubble goes (anqi's call, nov 29: no overlaps, some to the left, some to the
 *  right): beside its point, on the side away from the middle of the route, nudged up or
 *  down to clear the ones already placed; the other side next; above or below last. */
interface Placed {
  e: RideEvent;
  x: number;
  y: number;
  l: number;
  t: number;
  side: 'left' | 'right' | 'above' | 'below';
}
function layout(view: Pick<View, 'x' | 'y' | 's'>, bubbles: RideEvent[], w: number, h: number, route: [number, number][]): Placed[] {
  const placed: Placed[] = [];
  const xs = route.map((p) => (p[0] - view.x) * view.s);
  const mid = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : w / 2;
  // the map's own buttons sit in the top right corner: keep clear of them
  const free = (l: number, t: number) =>
    l >= 2 && t >= 2 && l + BW <= w - 2 && t + BH <= h - 2 && !(l + BW > w - 52 && t < 120) && placed.every((q) => l + BW + 6 <= q.l || q.l + BW + 6 <= l || t + BH + 6 <= q.t || q.t + BH + 6 <= t);
  [...bubbles]
    .sort((a, b) => a.t - b.t)
    .forEach((e, i) => {
      const x = (e.x - view.x) * view.s;
      const y = (e.y - view.y) * view.s;
      // away from the route's middle; points right on it take turns
      const near = Math.abs(x - mid) < 8;
      const first: 'left' | 'right' = near ? (i % 2 ? 'right' : 'left') : x < mid ? 'left' : 'right';
      const other = first === 'left' ? 'right' : 'left';
      const at = (side: Placed['side'], dy = 0): [number, number] =>
        side === 'right'
          ? [x + GAP, y - BH / 2 + dy]
          : side === 'left'
            ? [x - GAP - BW, y - BH / 2 + dy]
            : side === 'above'
              ? [x - BW / 2 + dy, y - GAP - BH]
              : [x - BW / 2 + dy, y + GAP];
      const tries: [Placed['side'], number][] = [
        [first, 0],
        [first, -26],
        [first, 26],
        [other, 0],
        [other, -26],
        [other, 26],
        ['above', 0],
        ['below', 0],
        [first, -52],
        [first, 52],
        [other, -52],
        [other, 52],
      ];
      let pick: Placed | null = null;
      for (const [side, dy] of tries) {
        const [l, t] = at(side, dy);
        if (free(l, t)) {
          pick = { e, x, y, l, t, side };
          break;
        }
      }
      if (!pick) {
        const [l, t] = at(first);
        pick = { e, x, y, l: Math.max(2, Math.min(w - BW - 2, l)), t: Math.max(2, Math.min(h - BH - 2, t)), side: first };
      }
      placed.push(pick);
    });
  return placed;
}

/** px: a tap this close to a callout's point, or to a kind's mark, opens its moment */
const TAP_PX = 24;
/** dec 14 (anqi: "every thing on it must be tappable"; "some rides are hard to tap into"):
 *  the point a callout's tail runs to took taps and did nothing, and sat over a kind's mark
 *  where the two met. the point now lets taps through (fix-map.css), and a tap on the map
 *  itself opens the nearest callout's or mark's moment within a fingertip of it */
function nearestAt(px: number, py: number, items: { e: RideEvent; x: number; y: number }[]): RideEvent | null {
  let best: RideEvent | null = null;
  let bd = TAP_PX;
  items.forEach((it) => {
    const d = Math.hypot(it.x - px, it.y - py);
    if (d <= bd) {
      bd = d;
      best = it.e;
    }
  });
  return best;
}

/** a bubble's tail: a wedge from its near edge to the point */
function tail(p: Placed): string {
  const cy = Math.max(p.t + 11, Math.min(p.t + BH - 11, p.y));
  const cx = Math.max(p.l + 11, Math.min(p.l + BW - 11, p.x));
  const base: [number, number][] =
    p.side === 'right'
      ? [
          [p.l + 1, cy - 5],
          [p.l + 1, cy + 5],
        ]
      : p.side === 'left'
        ? [
            [p.l + BW - 1, cy - 5],
            [p.l + BW - 1, cy + 5],
          ]
        : p.side === 'above'
          ? [
              [cx - 5, p.t + BH - 1],
              [cx + 5, p.t + BH - 1],
            ]
          : [
              [cx - 5, p.t + 1],
              [cx + 5, p.t + 1],
            ];
  return [...base, [p.x, p.y]].map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');
}

/** the big plate, when the ride lies on it: the map drags and pinches like the others
 *  (anqi's call, nov 30: the ride's map was one fixed rectangle) */
export function useRideArea(ride: Ride, city: City): City | null {
  const [area, setArea] = useState<City | null>(null);
  useEffect(() => {
    let on = true;
    loadPlate('area')
      .then((c) => on && setArea(c))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);
  return useMemo(() => {
    if (!area || !city.geo || !ride.route.length) return null;
    const [la, lo] = plateToLatLon(city, ride.route[0][0], ride.route[0][1]);
    return onPlate(area, la, lo) ? area : null;
  }, [area, city, ride]);
}

export function RideMap(props: RideMapProps) {
  const area = useRideArea(props.ride, props.city);
  return area ? <RidePanMap {...props} area={area} /> : <RideMapFixed {...props} />;
}

/** the ride on the big plate you drag: its route, moments, bubbles and dot moved onto it */
function RidePanMap({ ride, city, area, bubbles, time, onOpen, height = '50vh', marks: kinds = [], markKind, focus, full }: RideMapProps & { area: City }) {
  const pan = useRef<PanMapHandle>(null);
  const to = useMemo(() => (x: number, y: number) => latLonToPlate(area, ...plateToLatLon(city, x, y)), [area, city]);
  const route = useMemo(() => ride.route.map(([x, y]) => to(x, y)), [ride, to]);
  // the moments where they are on the big plate; the bubbles open the ride's own moment
  const moved = useMemo(() => {
    const m = new Map<string, RideEvent>();
    ride.events.forEach((e) => {
      const [x, y] = to(e.x, e.y);
      m.set(e.id, { ...e, x, y });
    });
    return m;
  }, [ride, to]);
  const own = useMemo(() => new Map(ride.events.map((e) => [e.id, e])), [ride]);
  const framed = bubbleMoments(ride, bubbles)
    .map((b) => moved.get(b.id)!)
    .filter(Boolean);
  // the unit's other moments are no longer dotted along the route (dec 13, anqi: too many
  // small black dots); they are in the list under the map, a tap away. a picked kind's
  // places come back as numbered marks in its colour, explained in the line under the map
  const marks = kinds.map((k) => ({ e: moved.get(k.e.id) || k.e, n: k.n }));
  const dot = time !== null ? placeAt(ride, time) : null;
  const dotAt = dot ? to(dot[0], dot[1]) : null;
  // fitted to the route, with room beside it for the bubbles; "all" comes back to this
  const start = useMemo<PanStart>(() => ({ fit: route, maxS: 1.5, span: 200, pad: [INSET.side * 2, INSET.top + INSET.bottom] }), [route]);

  // a row was tapped: the map moves to its place, at the scale it is at
  useEffect(() => {
    if (!focus) return;
    const m = moved.get(focus.id);
    if (m) pan.current?.centre?.(m.x, m.y);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.at]);

  return (
    <PanMap
      ref={pan}
      city={area}
      start={start}
      all={start}
      inPage={!full}
      height={height}
      className={cx('cl-sv-map cl-sv-map--pan', !full && 'cl-sv-map--inline')}
      label={
        full
          ? "the ride's map: drag to move, pinch or use the buttons to zoom, tap a photo to see the moment"
          : "the ride's map: drag sideways to move it, use the buttons to zoom, or open the full map; tap a photo to see the moment"
      }
      onTap={(px, py, v) => {
        const at = (e: RideEvent) => ({ e, x: (e.x - v.x) * v.s, y: (e.y - v.y) * v.s });
        const hit = nearestAt(px, py, [...framed.map(at), ...(markKind ? marks.map((m) => at(m.e)) : [])]);
        if (hit) onOpen(own.get(hit.id) || hit);
      }}
    >
      {(v, w, h) => (
        <RideLayer v={v} w={w} h={h} ride={ride} route={route} marks={marks} markKind={markKind} focusId={focus?.id} framed={framed} dot={dotAt} onOpen={(e) => onOpen(own.get(e.id) || e)} />
      )}
    </PanMap>
  );
}

/** a picked kind's places on the map: small numbered rounds in the kind's colour, see-through
 *  so the route reads under them; the one a row moved the map to is solid */
function KindMarks({ marks, kind, focusId, at, onOpen }: { marks: { e: RideEvent; n: number }[]; kind?: string | null; focusId?: string; at: (e: RideEvent) => { left: number; top: number }; onOpen: (e: RideEvent) => void }) {
  if (!marks.length || !kind) return null;
  const fam = familyOf(kind);
  return (
    <>
      {marks.map(({ e, n }) => (
        <button
          key={e.id}
          type="button"
          className={cx('cl-sv-kmark', `cl-sv-kmark--${fam}`, focusId === e.id && 'cl-sv-kmark--on')}
          style={at(e)}
          aria-label={`${n}, ${SHORT[kind] || kind} at ${e.place}: what the camera saw`}
          onClick={() => onOpen(e)}
        >
          <span className="cl-sv-kmark__n">{n}</span>
        </button>
      ))}
    </>
  );
}

function RideLayer({
  v,
  w,
  h,
  ride,
  route,
  marks,
  markKind,
  focusId,
  framed,
  dot,
  onOpen,
}: {
  v: PanView;
  w: number;
  h: number;
  ride: Ride;
  route: [number, number][];
  marks: { e: RideEvent; n: number }[];
  markKind?: string | null;
  focusId?: string;
  framed: RideEvent[];
  dot: [number, number] | null;
  onOpen: (e: RideEvent) => void;
}) {
  const sx = (x: number) => (x - v.x) * v.s;
  const sy = (y: number) => (y - v.y) * v.s;
  const d = route.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join('');
  const placed = layout(v, framed, w, h, route);
  const start = route[0];
  const end = route[route.length - 1];
  return (
    <>
      <svg className="cl-sv-plate cl-sv-plate--over" width={w} height={h} aria-hidden>
        <path d={d} className="cl-sv-route-case" />
        <path d={d} className="cl-sv-route" />
        <circle cx={sx(start[0])} cy={sy(start[1])} r={5} className="cl-sv-start" />
        <circle cx={sx(end[0])} cy={sy(end[1])} r={5} className="cl-sv-end" />
      </svg>
      <KindMarks marks={marks} kind={markKind} focusId={focusId} at={(e) => ({ left: sx(e.x), top: sy(e.y) })} onOpen={onOpen} />
      {dot ? <span className="cl-sv-dot" style={{ left: sx(dot[0]), top: sy(dot[1]) }} aria-hidden /> : null}
      <svg className="cl-sv-tails" width={w} height={h} aria-hidden>
        {placed.map((p) => (
          <polygon key={p.e.id} points={tail(p)} className="cl-sv-tail" />
        ))}
      </svg>
      {placed.map((p) => (
        <span key={p.e.id} className="cl-sv-bub__dot" style={{ left: p.x, top: p.y }} aria-hidden />
      ))}
      {placed.map((p) => (
        <button
          key={p.e.id}
          type="button"
          className="cl-sv-bub__box"
          style={{ left: p.l, top: p.t }}
          aria-label={`${p.e.kind === 'confirm' ? 'your flag' : 'a close moment'} at ${p.e.place}: what the camera saw`}
          onClick={() => onOpen(p.e)}
        >
          <BubbleFace ride={ride} e={p.e} />
        </button>
      ))}
    </>
  );
}

/** a ride off the big plate (the drawn back bay sample): its own plate, fitted, still */
function RideMapFixed({ ride, city, bubbles, time, onOpen, height = '50vh', marks = [], markKind, focus }: RideMapProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const size = useSize(wrap);
  const view = useMemo(() => (size.w && size.h ? fitView(ride.route, size.w, size.h, INSET) : null), [ride, size.w, size.h]);
  const px = (x: number, y: number) => (view ? { left: (x - view.x) * view.s, top: (y - view.y) * view.s } : { left: 0, top: 0 });
  const dot = time !== null ? placeAt(ride, time) : null;
  const framed = bubbleMoments(ride, bubbles);
  const placed = view ? layout(view, framed, size.w, size.h, ride.route) : [];

  // a tap on the map near a callout's point or a mark opens its moment, as on the big plate
  const tapAt = (ev: RMouseEvent<HTMLDivElement>) => {
    if (!view || (ev.target as HTMLElement).closest('button')) return;
    const r = ev.currentTarget.getBoundingClientRect();
    const at = (e: RideEvent) => ({ e, x: (e.x - view.x) * view.s, y: (e.y - view.y) * view.s });
    const hit = nearestAt(ev.clientX - r.left, ev.clientY - r.top, [...framed.map(at), ...(markKind ? marks.map((m) => at(m.e)) : [])]);
    if (hit) onOpen(hit);
  };

  return (
    <div className="cl-sv-map" ref={wrap} style={{ height }} onClick={tapAt}>
      {view ? (
        <>
          <RidePlate city={city} ride={ride} view={view} />
          <KindMarks marks={marks} kind={markKind} focusId={focus?.id} at={(e) => px(e.x, e.y)} onOpen={onOpen} />
          {dot ? <span className="cl-sv-dot" style={px(dot[0], dot[1])} aria-hidden /> : null}
          <svg className="cl-sv-tails" width={size.w} height={size.h} aria-hidden>
            {placed.map((p) => (
              <polygon key={p.e.id} points={tail(p)} className="cl-sv-tail" />
            ))}
          </svg>
          {placed.map((p) => (
            <span key={p.e.id} className="cl-sv-bub__dot" style={{ left: p.x, top: p.y }} aria-hidden />
          ))}
          {placed.map((p) => (
            <button
              key={p.e.id}
              type="button"
              className="cl-sv-bub__box"
              style={{ left: p.l, top: p.t }}
              aria-label={`${p.e.kind === 'confirm' ? 'your flag' : 'a close moment'} at ${p.e.place}: what the camera saw`}
              onClick={() => onOpen(p.e)}
            >
              <BubbleFace ride={ride} e={p.e} />
            </button>
          ))}
        </>
      ) : null}
    </div>
  );
}

/** a ride's map for the list of rides, as strava shows one under each activity, with the
 *  same callouts, smaller */
/** the ride's map in the rides list: the route alone (anqi's call, nov 29). the photo
 *  callouts and the drawings wait on the ride's own page, a tap away */
export function RideThumb({ ride, city, height = 190 }: { ride: Ride; city: City; height?: number }) {
  const wrap = useRef<HTMLSpanElement>(null);
  const size = useSize(wrap);
  const view = size.w ? fitView(ride.route, size.w, height, { top: 24, bottom: 24, side: 40 }, 1.2) : null;
  return (
    <span className="cl-sv-thumb" ref={wrap} style={{ height }}>
      {view ? <RidePlate city={city} ride={ride} view={view} /> : null}
    </span>
  );
}
