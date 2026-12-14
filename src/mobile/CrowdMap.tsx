import { forwardRef, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { usePlate } from '../theme';
import type { City } from '../data/types';
import { cx } from '../lib/util';
import { latLonToPlate } from './geo';
import { PanMap, type Box, type PanMapHandle, type PanView } from './PanMap';
import './fix-map.css';

/* the community map (anqi's call, nov 29): everyone's reports on the big plate you drag
   and pinch (PanMap). dec 13 (anqi: "the dots with numbers are too stiff", then her
   risograph reference): the reports are one halftone field. reports at one place print
   one patch; where it is thin it prints in green and blue, where reports gather it turns
   orange and the dots close up, and the places most reported carry a deep red hoop.
   colour says how many, not what kind: the kinds are a filter beside the map and a word
   on each report. no numbers on the map.

   dec 13, fix round (after strava's heatmap, komoot, waze, the google bike layer):
   - colour is a count, with fixed steps that hold at every zoom and every filter: the
     heart of a patch prints in the step of its place's count (STEPS), the same count the
     list and the sheet show; only the fringe fades. no share of what is in view any more.
   - the ink's edge still wanders like ink on paper, but only its shape, never its value.
   - the streets are drawn again over the ink, thin, so a patch reads as a street corner.
   - one tap on a patch (or near a hoop) hands up the whole place; zooming is the pinch
     and the buttons' job. a tap on bare ground says so.

   dec 13, bubbles (anqi: "add small bubbles. in each bubble, the place in that area that
   most needs attention"): the page may pass a few small frosted callouts, each with a tail
   to its place. they are the one text the map carries (her call overrides "no text over
   maps" for these only). the map places them where they cover neither their own patch,
   another bubble's, each other, the zoom buttons nor the edges, once the map settles; while
   a finger drags they ride along with the ground as they are.

   dec 14, round 2 (anqi: "the dense red cores look broken", "every thing on it must be
   tappable", "the phone map should be simpler than the pc one"):
   - every place has one whole core, a solid disc at its middle sized by its count, with
     the halftone fringing out from it (the shape section below says how).
   - variant "phone": a small round badge with the count on each place of 3 or more, as
     many as fit; the city's dashboard ("desk") keeps the cores and its bubbles alone.
   - a tap on a core, a hoop, a badge or a patch opens its place; bare ground says so. */

export type { Box };

export interface CrowdPoint {
  id: string;
  /** plate metres */
  x: number;
  y: number;
  fam: string;
  riders: number;
  /** the place it was reported at: reports at one place print one patch */
  place?: string;
  /** the group it belongs to, fixed by the page (groupKeys) so a place keeps its name
   *  and its members whatever the filters leave; without it the map groups by distance */
  group?: string;
}

/** the reports at one place, as the map prints them and the list counts them */
export interface CrowdGroup {
  key: string;
  place: string | null;
  ids: string[];
  n: number;
  riders: number;
  /** the middle of its reports, plate metres */
  x: number;
  y: number;
  /** metres from the middle to its farthest report */
  reach: number;
  pts: CrowdPoint[];
}

export type CrowdMapHandle = PanMapHandle;

export interface CrowdMapProps {
  city: City;
  points: CrowdPoint[];
  /** where it opens: a point and a scale */
  start: { x: number; y: number; s: number };
  /** the box in view, once the map settles */
  onSettle: (b: Box) => void;
  /** a tap on a patch or near a hoop: every report of the place under the finger */
  onPick: (ids: string[]) => void;
  /** a tap on bare ground, with nothing reported under the finger */
  onMiss?: () => void;
  /** a report that is open (or the first of a place): its place is ringed */
  selected?: string | null;
  height?: string;
  /** small callouts over the map, most needed first (a bubble that cannot be placed clear
   *  of the others is left out). `title` is the place's full name: the bubble prints it
   *  short ("putnam avenue at magee street" as "putnam at magee") and reads it out in full.
   *  `sub` is one line ("door zone · 12 reports"); `photo` a real frame of that place, or
   *  nothing; `tone` the count step: calm under 6, warm 6 to 9, hot 10 or more */
  bubbles?: { id: string; lat: number; lon: number; title: string; sub?: string; photo?: string; tone?: 'hot' | 'warm' | 'calm'; onTap?: () => void }[];
  /** "phone" (dec 14, anqi: the phone map simpler than the city's): a small round badge
   *  with its count on each place of 3 or more, as many as fit without touching; a tap on
   *  one opens the place. "desk" (the city's dashboard, the default): the cores alone */
  variant?: 'phone' | 'desk';
  /** a place's name, for what a badge reads out */
  nameOf?: (g: CrowdGroup) => string;
}

export type CrowdBubble = NonNullable<CrowdMapProps['bubbles']>[number];

/* ---------------- the count steps ---------------- */

/** the colour steps, in reports at one place. chosen once from the sample's spread (dec 13):
 *  of the places with open reports, about half have 1 or 2, a quarter 3 to 5, one in seven
 *  6 to 9, and the top few have 10 or more. fixed: no share of what is in view. */
export const STEPS: { from: number; to: number; label: string }[] = [
  { from: 1, to: 2, label: '1 to 2' },
  { from: 3, to: 5, label: '3 to 5' },
  { from: 6, to: 9, label: '6 to 9' },
  { from: 10, to: Infinity, label: '10+' },
];
/** a place with this many reports carries the hoop */
export const HOOP_N = STEPS[3].from;
/** 1 green, 2 blue, 3 orange, 4 orange with the hoop */
export const stepOf = (n: number) => (n >= STEPS[3].from ? 4 : n >= STEPS[2].from ? 3 : n >= STEPS[1].from ? 2 : 1);

/* ---------------- places ---------------- */

/** metres: reports under one place name within this of its first report are one place
 *  (an intersection's reports scatter along its streets; a street's own name covers miles) */
const GROUP_M_CORNER = 150;
const GROUP_M_STREET = 80;
const GROUP_M_NONAME = 50;

/** a fixed group for each report: its place name, split where one name covers places far
 *  apart. computed once over every report, so filters only drop members */
export function groupKeys(items: { id: string; x: number; y: number; place?: string }[]): Map<string, string> {
  const seeds = new Map<string, { x: number; y: number; key: string }[]>();
  const out = new Map<string, string>();
  items.forEach((it) => {
    const name = it.place || '';
    const reach = !name ? GROUP_M_NONAME : name.includes(' at ') ? GROUP_M_CORNER : GROUP_M_STREET;
    const list = seeds.get(name) || [];
    let s = list.find((q) => Math.hypot(q.x - it.x, q.y - it.y) <= reach);
    if (!s) {
      s = { x: it.x, y: it.y, key: `${name}#${list.length}` };
      list.push(s);
      seeds.set(name, list);
    }
    out.set(it.id, s.key);
  });
  return out;
}

/** the points as places, most reports first */
export function groupsOf(points: CrowdPoint[]): CrowdGroup[] {
  const keys = points.every((p) => p.group) ? null : groupKeys(points);
  const map = new Map<string, CrowdGroup>();
  points.forEach((p) => {
    const key = p.group || keys!.get(p.id)!;
    const g = map.get(key);
    if (g) {
      g.n++;
      g.riders += p.riders;
      g.x += p.x;
      g.y += p.y;
      g.ids.push(p.id);
      g.pts.push(p);
    } else map.set(key, { key, place: p.place || null, ids: [p.id], n: 1, riders: p.riders, x: p.x, y: p.y, reach: 0, pts: [p] });
  });
  return [...map.values()]
    .map((g) => {
      const x = g.x / g.n;
      const y = g.y / g.n;
      return { ...g, x, y, reach: g.pts.reduce((a, p) => Math.max(a, Math.hypot(p.x - x, p.y - y)), 0) };
    })
    .sort((a, b) => b.n - a.n || b.riders - a.riders);
}

/* ---------------- the patch's shape, in screen pixels ---------------- */

/* dec 14 (anqi: "the dense red cores look broken"): a place's heart used to be the union of
   a patch round each of its reports, on the ground's dot grid, with the streets drawn over
   it, so a busy corner whose reports run along two streets printed as orange chunks with
   holes. now every place has one core: a solid disc at its middle, sized by its count, in
   its step's ink, drawn over the streets with a hair of ground round it. the halftone fringe
   fades outward from the disc, and each report still spreads its own patch round it as the
   ink did, so a stretch of street still reads as one, but a patch away from the core only
   ever prints the inks under its place's step, never a second core. the hoop is one whole
   ring round the core. */

/** the dot pitch, px: one cell of the halftone grid */
const PITCH = 6;
/** how far a patch spreads, in metres on the ground, kept within a few dot pitches */
const SPREAD_M = 52;
const SPREAD_PX: [number, number] = [11, 34];
/** px: a core's size for one report, kept between these at every zoom */
const UNIT_PX: [number, number] = [4, 13];

interface Shape {
  /** px: the core of a place of one report; busier places grow from it */
  unit: number;
  /** px: each step down the fringe */
  band: number;
  /** px: the flat middle of the patch each report spreads round itself */
  patch: number;
}
function shapeAt(s: number): Shape {
  const spread = Math.max(SPREAD_PX[0], Math.min(SPREAD_PX[1], SPREAD_M * s));
  return { unit: Math.max(UNIT_PX[0], Math.min(UNIT_PX[1], 0.3 * SPREAD_M * s)), band: Math.max(4, spread * 0.42), patch: Math.max(0.75 * PITCH, spread * 0.36) };
}
/** px: the radius of a place's core, a solid disc at its middle: wider as reports add up */
export const coreR = (n: number, s: number, sh: Shape = shapeAt(s)) => sh.unit * Math.min(2.3, 0.55 + 0.32 * Math.sqrt(n)) * (n < STEPS[1].from ? 0.8 : 1);
/** the ink's level at a place's core: its step, a little more inside the step as reports
 *  add up, never reaching the next step */
function levelOf(n: number): number {
  const k = stepOf(n);
  if (k === 4) return 3 + 0.45;
  const st = STEPS[k - 1];
  return k + (0.44 * (n - st.from)) / (st.to - st.from + 1);
}
/** where each ink starts, in levels: the ragged edge (up to EDGE) only moves where the
 *  fringe ends */
const STARTS = [0, 1.55, 2.55];
const EDGE = 0.4;
/** levels the fringe drops at the core's edge, so the disc keeps a clean outline */
const EDGE_DROP = 0.15;
/** px: the ground kept round a core, so the disc reads as one coin on its bloom */
const HALO = 1.5;
/** the fringe's level d px from a place's middle */
const ringLevel = (lv: number, R: number, band: number, d: number) => (d <= R ? lv : lv - EDGE_DROP - (d - R) / band);
/** the most a report's own patch lays: a place of 1 or 2 its own green; a busier place's
 *  patches stop under its step's ink (green round a blue core, blue round an orange one), so
 *  away from the core they are fringe */
const patchTop = (lv: number) => (lv < 2 ? lv : lv < 3 ? STARTS[1] - 0.05 : STARTS[2] - 0.05);
/** px: a report's patch is a little wider where reports gather (its shape, never its ink) */
const patchOf = (n: number, sh: Shape) => sh.patch * Math.min(1.5, 0.8 + 0.16 * Math.sqrt(n));
/** a report's patch's level d px from the report */
const patchLevel = (n: number, sh: Shape, d: number) => patchTop(levelOf(n)) - Math.max(0, d - patchOf(n, sh)) / sh.band;
/** px: the phone's count badge (variant "phone"), the hoop's line, and its gap from the core */
export const BADGE_D = 22;
const HOOP_W = 2.5;
const HOOP_GAP = 3;
/** px: what a place shows of itself at its middle: its core, or its badge where that is wider */
const faceR = (g: CrowdGroup, s: number, sh: Shape, badged?: boolean) => Math.max(coreR(g.n, s, sh), badged ? BADGE_D / 2 + 1.5 : 0);
/** px: the hoop's middle line round a place with 10 or more */
const hoopOf = (g: CrowdGroup, s: number, sh: Shape, badged?: boolean) => faceR(g, s, sh, badged) + HOOP_GAP + HOOP_W / 2;
/** px: a place's outer edge as drawn: the hoop's, or its core's */
const edgeOf = (g: CrowdGroup, s: number, sh: Shape, badged?: boolean) => (g.n >= HOOP_N ? hoopOf(g, s, sh, badged) + HOOP_W / 2 : faceR(g, s, sh, badged));
/** px: where the fringe of a place reaches */
const reachOf = (g: CrowdGroup, sh: Shape, R: number) => R + Math.max(0, levelOf(g.n) - EDGE_DROP) * sh.band;

/** the place under a finger: a core (or a hoop) first, the one the finger is deepest in,
 *  with a finger's slack; else the place whose ink is thickest under the finger, as it is
 *  drawn; null on bare ground */
export function placeAt(groups: CrowdGroup[], px: number, py: number, v: PanView, badged?: Set<string>): CrowdGroup | null {
  const sh = shapeAt(v.s);
  // a fingertip is wider than the dot it lands on
  const SLACK = 10;
  let core: CrowdGroup | null = null;
  let deep = SLACK;
  for (const g of groups) {
    const d = Math.hypot((g.x - v.x) * v.s - px, (g.y - v.y) * v.s - py) - edgeOf(g, v.s, sh, badged?.has(g.key));
    if (d <= deep) {
      core = g;
      deep = d;
    }
  }
  if (core) return core;
  let best: CrowdGroup | null = null;
  let top = 0.05;
  for (const g of groups) {
    const lv = levelOf(g.n);
    const R = coreR(g.n, v.s, sh);
    const gx = (g.x - v.x) * v.s;
    const gy = (g.y - v.y) * v.s;
    const l0 = ringLevel(lv, R, sh.band, Math.max(0, Math.hypot(gx - px, gy - py) - SLACK));
    if (l0 > top) {
      top = l0;
      best = g;
    }
    for (const p of g.pts) {
      const l = patchLevel(g.n, sh, Math.max(0, Math.hypot((p.x - v.x) * v.s - px, (p.y - v.y) * v.s - py) - SLACK));
      if (l > top) {
        top = l;
        best = g;
      }
    }
  }
  return best;
}

/* ---------------- the phone's count badges ---------------- */

/** a place that may carry a badge, in screen px at the view the map settled on */
export interface BadgeIn {
  key: string;
  n: number;
  ax: number;
  ay: number;
  /** px: how far its own core (and hoop) reaches */
  r?: number;
}
export interface BadgeAt extends BadgeIn {
  /** px: the badge's width (a round for one or two figures) */
  w: number;
}
/** px kept between two badges, and from the map's edges */
const BADGE_SPACE = 8;
const BADGE_EDGE = 4;
/** a badge's width for its number */
export const badgeW = (n: number) => Math.max(BADGE_D, String(n).length * 7 + 10);

/** the badges that fit: the places of 3 or more, most reports first, each where it does not
 *  touch another badge, the zoom buttons or the edges. the rest keep their core alone */
export function layoutBadges(items: BadgeIn[], W: number, H: number): BadgeAt[] {
  const out: BadgeAt[] = [];
  const left: BadgeIn[] = [];
  [...items]
    .filter((b) => b.n >= STEPS[1].from)
    .sort((a, b) => b.n - a.n)
    .forEach((b) => {
      const w = badgeW(b.n);
      const r = w / 2;
      if (b.ax - r < BADGE_EDGE || b.ay - BADGE_D / 2 < BADGE_EDGE || b.ax + r > W - BADGE_EDGE || b.ay + BADGE_D / 2 > H - BADGE_EDGE) return;
      if (b.ax + r > W - CTL_CORNER.w && b.ay - BADGE_D / 2 < CTL_CORNER.h) return;
      if (
        out.some((q) => Math.abs(q.ax - b.ax) < (q.w + w) / 2 + BADGE_SPACE && Math.abs(q.ay - b.ay) < BADGE_D + BADGE_SPACE) ||
        // nor over a busier place that had no room for its own
        left.some((q) => Math.hypot(q.ax - b.ax, q.ay - b.ay) < r + (q.r || 0) + 2)
      ) {
        left.push(b);
        return;
      }
      out.push({ ...b, w });
    });
  return out;
}

export const CrowdMap = forwardRef<CrowdMapHandle, CrowdMapProps>(function CrowdMap(
  { city, points, start, onSettle, onPick, onMiss, selected = null, height = '56vh', bubbles, variant = 'desk', nameOf },
  ref,
) {
  const groups = useMemo(() => groupsOf(points), [points]);
  // the box the map last settled on: the bubbles and badges are placed for it, and ride
  // along with the ground between
  const [settled, setSettled] = useState<Box | null>(null);
  // the places wearing a badge, so a tap round one finds it as it is drawn
  const badgedRef = useRef<Set<string>>(new Set());
  const spots = useMemo<Spot[]>(
    () =>
      city.geo && bubbles?.length
        ? bubbles.map((b) => {
            const [x, y] = latLonToPlate(city, b.lat, b.lon);
            return { b, x, y, ...bubbleSize(b) };
          })
        : [],
    [bubbles, city],
  );
  return (
    <PanMap
      ref={ref}
      city={city}
      start={start}
      onSettle={(b) => {
        setSettled(b);
        onSettle(b);
      }}
      height={height}
      className={cx('cl-crowd__map', `cl-crowd__map--${variant}`)}
      label={
        variant === 'phone'
          ? 'the community map: drag to move, pinch or use the buttons to zoom, tap a place or its number to see what was reported there'
          : 'the community map: drag to move, pinch or use the buttons to zoom, tap a patch to see what was reported there'
      }
      onTap={(px, py, v) => {
        const hit = placeAt(groups, px, py, v, badgedRef.current);
        if (hit) onPick(hit.ids);
        else onMiss?.();
      }}
    >
      {(v, w, h) => (
        <Field v={v} w={w} h={h} groups={groups} city={city} selected={selected} settled={settled} spots={spots} phone={variant === 'phone'} nameOf={nameOf} onPick={onPick} badgedRef={badgedRef} />
      )}
    </PanMap>
  );
});

/** what lies over the plate: the ink, the phone's badges, the bubbles */
function Field({
  v,
  w,
  h,
  groups,
  city,
  selected,
  settled,
  spots,
  phone,
  nameOf,
  onPick,
  badgedRef,
}: {
  v: PanView;
  w: number;
  h: number;
  groups: CrowdGroup[];
  city: City;
  selected: string | null;
  settled: Box | null;
  spots: Spot[];
  phone: boolean;
  nameOf?: (g: CrowdGroup) => string;
  onPick: (ids: string[]) => void;
  badgedRef: { current: Set<string> };
}) {
  // the badges are laid out once the map settles, for that view; between settles they keep
  // to their places, so a drag never shuffles them
  const badges = useMemo(() => {
    if (!phone || !settled || !w || !h || settled.x1 <= settled.x0) return [] as BadgeAt[];
    const s = w / (settled.x1 - settled.x0);
    return layoutBadges(
      groups.map((g) => ({ key: g.key, n: g.n, ax: (g.x - settled.x0) * s, ay: (g.y - settled.y0) * s, r: edgeOf(g, s, shapeAt(s)) })),
      w,
      h,
    );
  }, [phone, settled, w, h, groups]);
  const badged = useMemo(() => new Set(badges.map((b) => b.key)), [badges]);
  useEffect(() => {
    badgedRef.current = badged;
  }, [badged, badgedRef]);
  const byKey = useMemo(() => new Map(groups.map((g) => [g.key, g])), [groups]);
  const sh = shapeAt(v.s);
  return (
    <>
      <Bloom v={v} w={w} h={h} groups={groups} city={city} selected={selected} badged={badged} />
      {badges.map((b) => {
        const g = byKey.get(b.key);
        if (!g) return null;
        const left = Math.round((g.x - v.x) * v.s);
        const top = Math.round((g.y - v.y) * v.s);
        if (left < -30 || top < -30 || left > w + 30 || top > h + 30) return null;
        const k = stepOf(g.n);
        const name = nameOf ? nameOf(g) : g.place || 'this place';
        return (
          <button
            key={b.key}
            type="button"
            className={cx('cl-crowd__badge', `cl-crowd__badge--${k}`, coreR(g.n, v.s, sh) > b.w / 2 && 'cl-crowd__badge--in')}
            style={{ left, top }}
            aria-label={`${name}: ${g.n} reports. open`}
            onClick={() => onPick(g.ids)}
          >
            <span className="cl-crowd__badge-n" style={{ minWidth: b.w }}>
              {g.n}
            </span>
          </button>
        );
      })}
      {spots.length ? <Bubbles v={v} w={w} h={h} spots={spots} settled={settled} groups={groups} badged={badged} /> : null}
    </>
  );
}

/* ---------------- the bubbles ---------------- */

/** a bubble's tone by its place's count, from the fixed steps: hot is the hoop's 10 or more,
 *  warm the orange of 6 to 9, calm below */
export const toneOf = (n: number): 'hot' | 'warm' | 'calm' => {
  const k = stepOf(n);
  return k === 4 ? 'hot' : k === 3 ? 'warm' : 'calm';
};

/** a place's name as a bubble prints it: a corner as its two streets without "street",
 *  "avenue", "drive" and the like ("putnam avenue at magee street" is "putnam at magee"); a
 *  street alone keeps its whole name; the long avenues as people say them */
export function shortPlace(name: string): string {
  const s = name.replace(/\bmassachusetts avenue\b/g, 'mass ave').replace(/\bcommonwealth avenue\b/g, 'comm ave');
  if (!/ (at|near) /.test(s)) return s;
  return s.replace(/\s+(street|avenue|road|drive|way|boulevard|parkway|place|terrace)\b/g, '').replace(/\s+/g, ' ').trim() || name;
}

/** px: room inside a bubble, its dot, its photo, and the sizes it keeps to */
const BUB = { padX: 17, dot: 12, photo: 37, minW: 110, maxW: 168, maxWPhoto: 176, h: 42, h1: 29 };
const TITLE_FONT = 'bold 12px Arial, sans-serif';
const SUB_FONT = '11px Arial, sans-serif';
let measurer: CanvasRenderingContext2D | null = null;
function textW(s: string, font: string): number {
  if (!measurer) measurer = document.createElement('canvas').getContext('2d');
  if (!measurer) return s.length * 6;
  measurer.font = font;
  return measurer.measureText(s).width;
}
/** a bubble's size from its words, so it can be placed before it is drawn */
function bubbleSize(b: CrowdBubble): { w: number; h: number } {
  const text = Math.max(BUB.dot + textW(shortPlace(b.title), TITLE_FONT), b.sub ? textW(b.sub, SUB_FONT) : 0) + 2;
  const w = Math.ceil(BUB.padX + (b.photo ? BUB.photo : 0) + text);
  return { w: Math.max(BUB.minW, Math.min(b.photo ? BUB.maxWPhoto : BUB.maxW, w)), h: b.sub || b.photo ? BUB.h : BUB.h1 };
}

interface Spot {
  b: CrowdBubble;
  /** plate metres */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** a bubble to place: its place on screen, its size, and how far round its place to keep clear */
export interface BubbleIn {
  id: string;
  ax: number;
  ay: number;
  w: number;
  h: number;
  /** px round its place that the bubble must not cover: the patch's heart, or its hoop */
  clear: number;
}
export interface BubbleAt extends BubbleIn {
  l: number;
  t: number;
  side: 'left' | 'right' | 'above' | 'below';
  /** the tail: a wedge from the bubble's near edge to the edge of its place's heart */
  tail: [number, number][];
}

/** px: kept from the map's edges, from the place to the bubble (the tail), between bubbles */
const B_EDGE = 6;
const B_GAP = 12;
const B_SPACE = 6;
/** the zoom buttons' corner, top right (flatmap.css .cl-pan__ctl: 10px in, three 34px buttons) */
export const CTL_CORNER = { w: 54, h: 128 };

const clampN = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** where each bubble goes, in the order given (most needed first): beside its place on the
 *  side towards the middle of the map, then above or below, then the far side, nudged along
 *  each; never over a place's heart (its own, another bubble's, or any busy place in `avoid`),
 *  another bubble, the zoom buttons or past the edges. a bubble with nowhere clear to go is
 *  left out */
export function layoutBubbles(items: BubbleIn[], W: number, H: number, avoid: Pick<BubbleIn, 'ax' | 'ay' | 'clear'>[] = []): BubbleAt[] {
  const out: BubbleAt[] = [];
  const keep = [...items, ...avoid];
  const covers = (l: number, t: number, w: number, h: number, c: Pick<BubbleIn, 'ax' | 'ay' | 'clear'>) => Math.hypot(clampN(c.ax, l, l + w) - c.ax, clampN(c.ay, t, t + h) - c.ay) < c.clear;
  const free = (b: BubbleIn, l: number, t: number) =>
    l >= B_EDGE &&
    t >= B_EDGE &&
    l + b.w <= W - B_EDGE &&
    t + b.h <= H - B_EDGE &&
    !(l + b.w > W - CTL_CORNER.w && t < CTL_CORNER.h) &&
    out.every((q) => l + b.w + B_SPACE <= q.l || q.l + q.w + B_SPACE <= l || t + b.h + B_SPACE <= q.t || q.t + q.h + B_SPACE <= t) &&
    keep.every((c) => !covers(l, t, b.w, b.h, c));
  items.forEach((b) => {
    const r = b.clear + B_GAP;
    const across: 'left' | 'right' = b.ax > W / 2 ? 'left' : 'right';
    const far: 'left' | 'right' = across === 'left' ? 'right' : 'left';
    const upDown: 'above' | 'below' = b.ay > H / 2 ? 'above' : 'below';
    const downUp: 'above' | 'below' = upDown === 'above' ? 'below' : 'above';
    const at = (side: BubbleAt['side'], d: number): [number, number] =>
      side === 'right' ? [b.ax + r, b.ay - b.h / 2 + d] : side === 'left' ? [b.ax - r - b.w, b.ay - b.h / 2 + d] : side === 'above' ? [b.ax - b.w / 2 + d, b.ay - r - b.h] : [b.ax - b.w / 2 + d, b.ay + r];
    const dy = b.h * 0.6;
    const dx = b.w * 0.36;
    const tries: [BubbleAt['side'], number][] = [
      [across, 0],
      [across, -dy],
      [across, dy],
      [upDown, 0],
      [upDown, dx * (across === 'right' ? 1 : -1)],
      [upDown, -dx * (across === 'right' ? 1 : -1)],
      [far, 0],
      [far, -dy],
      [far, dy],
      [downUp, 0],
      [downUp, dx],
      [downUp, -dx],
    ];
    for (const [side, d] of tries) {
      const [l, t] = at(side, d).map(Math.round);
      if (free(b, l, t)) {
        out.push({ ...b, l, t, side, tail: tailOf(b, l, t, side) });
        return;
      }
    }
  });
  return out;
}

/** a bubble's corner radius, px (fix-map.css .cl-crowd__bub-box) */
const B_RAD = 10;

/** the tail: a wedge from the bubble's edge that faces its place, its point stopping at the
 *  edge of the place's heart (or its hoop), so the heart itself stays clear. its base lies on
 *  the edge, clear of the rounded corners, lower coordinate first */
function tailOf(b: BubbleIn, l: number, t: number, side: BubbleAt['side']): [number, number][] {
  const HALF = 5;
  let base: [number, number][];
  if (side === 'left' || side === 'right') {
    const y = clampN(b.ay, t + B_RAD + HALF + 1, t + b.h - B_RAD - HALF - 1);
    const x = side === 'right' ? l : l + b.w;
    base = [
      [x, y - HALF],
      [x, y + HALF],
    ];
  } else {
    const x = clampN(b.ax, l + B_RAD + HALF + 2, l + b.w - B_RAD - HALF - 2);
    const y = side === 'above' ? t + b.h : t;
    base = [
      [x - HALF, y],
      [x + HALF, y],
    ];
  }
  const mx = (base[0][0] + base[1][0]) / 2;
  const my = (base[0][1] + base[1][1]) / 2;
  const d = Math.hypot(mx - b.ax, my - b.ay) || 1;
  const k = Math.max(0, b.clear - 1) / d;
  return [...base, [b.ax + (mx - b.ax) * k, b.ay + (my - b.ay) * k]];
}

/** a bubble's edge, body and tail as one line, clockwise from its top left, relative to a
 *  point (ox, oy): drawn thin in the tone's ink, so the bubble and its tail read as one */
export function outlineOf(p: BubbleAt, ox = 0, oy = 0): string {
  const r = B_RAD;
  const L = p.l - ox;
  const T = p.t - oy;
  const R = L + p.w;
  const B = T + p.h;
  const [b0, b1, tip] = p.tail.map(([x, y]) => [x - ox, y - oy] as [number, number]);
  const f = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const wedge = (a: [number, number], b: [number, number]) => `L${f(...a)} L${f(...tip)} L${f(...b)} `;
  let d = `M${f(L + r, T)} `;
  if (p.side === 'below') d += wedge(b0, b1);
  d += `L${f(R - r, T)} A${r} ${r} 0 0 1 ${f(R, T + r)} `;
  if (p.side === 'left') d += wedge(b0, b1);
  d += `L${f(R, B - r)} A${r} ${r} 0 0 1 ${f(R - r, B)} `;
  if (p.side === 'above') d += wedge(b1, b0);
  d += `L${f(L + r, B)} A${r} ${r} 0 0 1 ${f(L, B - r)} `;
  if (p.side === 'right') d += wedge(b1, b0);
  d += `L${f(L, T + r)} A${r} ${r} 0 0 1 ${f(L + r, T)} Z`;
  return d;
}

/** px round a place that its bubble keeps clear of: its hoop, its badge or its core */
function clearOf(g: CrowdGroup, s: number, sh: Shape, badged?: boolean): number {
  return edgeOf(g, s, sh, badged) + 3;
}

function Bubbles({ v, w, h, spots, settled, groups, badged }: { v: PanView; w: number; h: number; spots: Spot[]; settled: Box | null; groups: CrowdGroup[]; badged: Set<string> }) {
  // placed once for the view the map settled on; between settles each bubble keeps its
  // place beside its spot and moves with the ground, so a drag never shuffles them
  const laid = useMemo(() => {
    if (!settled || !w || !h || settled.x1 <= settled.x0) return [];
    const s = w / (settled.x1 - settled.x0);
    const sh = shapeAt(s);
    const items: BubbleIn[] = spots.map((sp) => {
      // the place under the bubble's spot, as the map prints it
      let g: CrowdGroup | null = null;
      let bd = 30;
      groups.forEach((G) => {
        const d = Math.hypot(G.x - sp.x, G.y - sp.y);
        if (d < bd) {
          bd = d;
          g = G;
        }
      });
      const G = g as CrowdGroup | null;
      return { id: sp.b.id, ax: (sp.x - settled.x0) * s, ay: (sp.y - settled.y0) * s, w: sp.w, h: sp.h, clear: G ? clearOf(G, s, sh, badged.has(G.key)) : 10 };
    });
    // a place out of view, or under the zoom buttons, gets no bubble
    const inView = items.filter((b) => b.ax >= 0 && b.ay >= 0 && b.ax <= w && b.ay <= h && !(b.ax > w - CTL_CORNER.w && b.ay < CTL_CORNER.h));
    // and no bubble hides the core of a busy place (6 or more) or a badge
    const avoid = groups
      .filter((G) => G.n >= STEPS[2].from || badged.has(G.key))
      .map((G) => ({ ax: (G.x - settled.x0) * s, ay: (G.y - settled.y0) * s, clear: clearOf(G, s, sh, badged.has(G.key)) }))
      .filter((c) => c.ax > -c.clear && c.ay > -c.clear && c.ax < w + c.clear && c.ay < h + c.clear);
    return layoutBubbles(inView, w, h, avoid);
  }, [settled, w, h, spots, groups, badged]);
  if (!laid.length) return null;
  const byId = new Map(spots.map((sp) => [sp.b.id, sp]));
  return (
    <>
      {laid.map((p) => {
        const sp = byId.get(p.id)!;
        const b = sp.b;
        // where its spot is now: the bubble keeps its offset from it
        const left = Math.round((sp.x - v.x) * v.s);
        const top = Math.round((sp.y - v.y) * v.s);
        const cut = b.sub ? b.sub.lastIndexOf(' · ') : -1;
        // the bubble's own drawing is laid out from its spot as it was when the map settled
        const ox = Math.round(p.ax);
        const oy = Math.round(p.ay);
        return (
          <div key={p.id} className={cx('cl-crowd__bub', `cl-crowd__bub--${b.tone || 'calm'}`, b.photo && 'cl-crowd__bub--photo')} style={{ left, top }}>
            <button
              type="button"
              className="cl-crowd__bub-box"
              style={{ left: p.l - ox, top: p.t - oy, width: p.w, height: p.h }}
              aria-label={`${b.title}${b.sub ? `, ${b.sub.replace(/ · /g, ', ')}` : ''}, open`}
              onClick={b.onTap}
            >
              {b.photo ? <img className="cl-crowd__bub-ph" src={b.photo} alt="" draggable={false} /> : null}
              <span className="cl-crowd__bub-text">
                <span className="cl-crowd__bub-title">
                  <span className="cl-crowd__bub-dot" aria-hidden />
                  <span className="cl-crowd__bub-name">{shortPlace(b.title)}</span>
                </span>
                {b.sub ? (
                  <span className="cl-crowd__bub-sub">
                    {cut > 0 ? (
                      <>
                        <span className="cl-crowd__bub-k">{b.sub.slice(0, cut)}</span>
                        <span className="cl-crowd__bub-n">{b.sub.slice(cut)}</span>
                      </>
                    ) : (
                      <span className="cl-crowd__bub-k">{b.sub}</span>
                    )}
                  </span>
                ) : null}
              </span>
            </button>
            <svg className="cl-crowd__bub-tail" width={1} height={1} aria-hidden>
              <polygon points={p.tail.map(([x, y]) => `${(x - ox).toFixed(1)},${(y - oy).toFixed(1)}`).join(' ')} />
              <path className="cl-crowd__bub-edge" d={outlineOf(p, ox, oy)} />
            </svg>
          </div>
        );
      })}
    </>
  );
}

/* ---------------- the halftone field ---------------- */

/** the inks, thin to thick, each on its own offset grid (css: --bloom-1 to --bloom-4):
 *  green wherever there is a report, blue where 3 or more, orange where 6 or more, and a
 *  deep red hoop round the places with 10 or more */
const LAYERS: { ink: string; cap: number; ox: number; oy: number }[] = [
  { ink: '--bloom-1', cap: 0.7, ox: 0, oy: 0 },
  { ink: '--bloom-2', cap: 0.9, ox: 0.5, oy: 0.5 },
  { ink: '--bloom-3', cap: 1.18, ox: 0.25, oy: 0.75 },
];
const HOOP_INK = '--bloom-4';
/** a core's ink: its step's (the hoop's places keep the orange of 6 to 9 inside the hoop) */
const coreInk = (n: number) => LAYERS[Math.min(3, stepOf(n)) - 1].ink;
/** the green fringe's edge wanders, as ink does on paper: a smooth noise fixed to the ground */
const WANDER_M = 70;

const hash = (x: number, y: number) => {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
};
/** smooth value noise in 0..1 at plate metres, the same wherever the map is dragged */
function wander(mx: number, my: number) {
  const x = mx / WANDER_M;
  const y = my / WANDER_M;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0) + (hash(x0 + 1, y0) - hash(x0, y0)) * sx;
  const b = hash(x0, y0 + 1) + (hash(x0 + 1, y0 + 1) - hash(x0, y0 + 1)) * sx;
  return a + (b - a) * sy;
}

function Bloom({ v, w, h, groups, city, selected, badged }: { v: PanView; w: number; h: number; groups: CrowdGroup[]; city: City; selected: string | null; badged: Set<string> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [plate] = usePlate();
  // the streets, drawn again over the fringe (the cores lie over them, whole)
  const streets = useMemo(() => {
    const minor = new Path2D();
    const major = new Path2D();
    city.streets.forEach((st) => {
      const p = st.kind === 'major' ? major : minor;
      p.moveTo(st.a[0], st.a[1]);
      p.lineTo(st.b[0], st.b[1]);
    });
    return { minor, major };
  }, [city]);

  // the canvas answers taps itself (the map's own handlers take them as they bubble up), so
  // a phone's fuzzy targeting treats the ink as something to tap and leaves a tap on it
  // where it fell, never snapping it onto a badge or a bubble beside it
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const here = () => undefined;
    cv.addEventListener('click', here);
    return () => cv.removeEventListener('click', here);
  }, []);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const g = cv.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const cs = getComputedStyle(cv);
    const ink = (name: string) => cs.getPropertyValue(name).trim() || cs.getPropertyValue('--ink').trim();
    const sh = shapeAt(v.s);
    const ground = cs.getPropertyValue('--pan-ground').trim() || ink('--map-ground');

    // the grid is fixed to the ground, not the screen, so dragging moves the dots with the
    // streets instead of sliding the ink under a still grid; it reaches past the edges, so
    // patches do not stop short at the frame
    const margin = 2;
    const pm = PITCH / v.s;
    const gx0 = Math.floor(v.x / pm) - margin;
    const gy0 = Math.floor(v.y / pm) - margin;
    const gw = Math.ceil(w / PITCH) + margin * 2 + 1;
    const gh = Math.ceil(h / PITCH) + margin * 2 + 1;
    const ox = v.x / pm - gx0;
    const oy = v.y / pm - gy0;

    // each place lays its level round its middle: its core's level across the disc, then
    // down the fringe; each report lays its own patch, under its place's step. where places overlap
    // the higher one shows (never a sum, so two quiet corners side by side do not print as
    // one busy one)
    const lev = new Float32Array(gw * gh);
    const lay = (px: number, py: number, reach: number, level: (d: number) => number) => {
      const c0 = Math.max(0, Math.floor((px - reach) / PITCH + ox - 0.5));
      const c1 = Math.min(gw - 1, Math.ceil((px + reach) / PITCH + ox));
      const r0 = Math.max(0, Math.floor((py - reach) / PITCH + oy - 0.5));
      const r1 = Math.min(gh - 1, Math.ceil((py + reach) / PITCH + oy));
      for (let gy = r0; gy <= r1; gy++) {
        const cy = ((gy0 + gy + 0.5) * pm - v.y) * v.s;
        for (let gx = c0; gx <= c1; gx++) {
          const cx = ((gx0 + gx + 0.5) * pm - v.x) * v.s;
          const l = level(Math.hypot(cx - px, cy - py));
          const i = gy * gw + gx;
          if (l > lev[i]) lev[i] = l;
        }
      }
    };
    const shown: { G: CrowdGroup; x: number; y: number; R: number }[] = [];
    groups.forEach((G) => {
      const lv = levelOf(G.n);
      const R = coreR(G.n, v.s, sh);
      const reach = reachOf(G, sh, R);
      const gxm = (G.x - v.x) * v.s;
      const gym = (G.y - v.y) * v.s;
      const far = reach + G.reach * v.s + 40;
      // a place wholly off screen prints nothing here
      if (gxm < -far || gym < -far || gxm > w + far || gym > h + far) return;
      shown.push({ G, x: gxm, y: gym, R });
      lay(gxm, gym, reach, (d) => ringLevel(lv, R, sh.band, d));
      const patch = patchOf(G.n, sh) + patchTop(lv) * sh.band;
      G.pts.forEach((p) => lay((p.x - v.x) * v.s, (p.y - v.y) * v.s, patch, (d) => patchLevel(G.n, sh, d)));
    });

    LAYERS.forEach((L, k) => {
      g.fillStyle = ink(L.ink);
      g.beginPath();
      for (let gy = 0; gy < gh; gy++) {
        for (let gx = 0; gx < gw; gx++) {
          const l = lev[gy * gw + gx];
          if (l <= 0) continue;
          const ax = gx0 + gx;
          const ay = gy0 + gy;
          // where this ink stops: green's edge wanders with the ground (the fringe's shape),
          // blue's and orange's are only ragged by a dot or two
          const from = k === 0 ? 0.06 + 0.5 * wander((ax + 0.5) * pm, (ay + 0.5) * pm) * (0.6 + 0.4 * hash(ax, ay)) : STARTS[k] + EDGE * hash(ax, ay + k * 101);
          if (l < from) continue;
          const cx = ((ax + 0.5 + L.ox) * pm - v.x) * v.s;
          const cy = ((ay + 0.5 + L.oy) * pm - v.y) * v.s;
          if (cx < -PITCH || cy < -PITCH || cx > w + PITCH || cy > h + PITCH) continue;
          // the dot grows with the ink, up to the layer's own size: green stays a fine tint,
          // orange closes up towards its core
          const t = l - STARTS[k];
          const rad = PITCH * 0.5 * (0.16 + (L.cap - 0.16) * (1 - Math.exp(-2.4 * t)));
          g.moveTo(cx + rad, cy);
          g.arc(cx, cy, rad, 0, Math.PI * 2);
        }
      }
      g.fill();
    });

    // the streets over the fringe, thin, in the plate's own street colour, so a patch reads
    // as the corner it is on
    g.save();
    g.setTransform(dpr * v.s, 0, 0, dpr * v.s, -v.x * v.s * dpr, -v.y * v.s * dpr);
    g.strokeStyle = cs.getPropertyValue('--pan-street').trim() || ink('--ink');
    g.lineCap = 'round';
    g.lineWidth = Math.min(1.2, Math.max(0.6, 2.2 * v.s)) / v.s;
    g.stroke(streets.minor);
    g.lineWidth = Math.min(2, Math.max(1, 3.6 * v.s)) / v.s;
    g.stroke(streets.major);
    g.restore();

    // each report's own spot out past its core, a fine speck in the hoop's ink, once the
    // map is close enough
    if (v.s > 0.9) {
      g.fillStyle = ink(HOOP_INK);
      g.beginPath();
      shown.forEach(({ G, x: gxm, y: gym, R }) =>
        G.pts.forEach((p) => {
          const x = (p.x - v.x) * v.s;
          const y = (p.y - v.y) * v.s;
          if (x < -4 || y < -4 || x > w + 4 || y > h + 4 || Math.hypot(x - gxm, y - gym) <= R + 2) return;
          g.moveTo(x + 1.8, y);
          g.arc(x, y, 1.8, 0, Math.PI * 2);
        }),
      );
      g.fill();
    }

    // the cores: one solid disc each, over the streets, the busiest drawn last so it lies
    // on top where two touch
    [...shown]
      .sort((a, b) => a.G.n - b.G.n)
      .forEach(({ G, x, y, R }) => {
        if (x < -R - 4 || y < -R - 4 || x > w + R + 4 || y > h + R + 4) return;
        g.fillStyle = ground;
        g.beginPath();
        g.arc(x, y, R + HALO, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = ink(coreInk(G.n));
        g.beginPath();
        g.arc(x, y, R, 0, Math.PI * 2);
        g.fill();
      });

    // the hoop round each place with 10 or more: one whole ring round its core (or badge)
    const hot = shown.filter(({ G }) => G.n >= HOOP_N);
    if (hot.length) {
      g.strokeStyle = ink(HOOP_INK);
      g.lineWidth = HOOP_W;
      g.beginPath();
      hot.forEach(({ G, x, y }) => {
        const r = hoopOf(G, v.s, sh, badged.has(G.key));
        g.moveTo(x + r, y);
        g.arc(x, y, r, 0, Math.PI * 2);
      });
      g.stroke();
    }

    // the place that is open (or was last), ringed in ink, round its core or its hoop
    if (selected) {
      const G = groups.find((x) => x.ids.includes(selected));
      if (G) {
        const R = edgeOf(G, v.s, sh, badged.has(G.key)) + 5;
        g.strokeStyle = ink('--ink');
        g.lineWidth = 2;
        g.beginPath();
        g.arc((G.x - v.x) * v.s, (G.y - v.y) * v.s, R, 0, Math.PI * 2);
        g.stroke();
      }
    }
  }, [v, w, h, groups, streets, selected, plate, badged]);

  return <canvas ref={canvas} className="cl-crowd__bloom" style={{ width: w, height: h }} aria-hidden />;
}

/* ---------------- the key ---------------- */

/** a scale line's length: 100 m wherever it fits, else the round distance nearest a
 *  comfortable length at this zoom */
const SCALES = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
export function scaleFor(pxPerM: number): { m: number; px: number } {
  const fits = (m: number) => m * pxPerM >= 28 && m * pxPerM <= 140;
  const m = fits(100) ? 100 : SCALES.reduce((a, b) => (Math.abs(b * pxPerM - 80) < Math.abs(a * pxPerM - 80) ? b : a));
  return { m, px: Math.round(m * pxPerM) };
}

/** the key to the inks, for under the map: the count steps, fixed at every zoom and filter.
 *  each swatch is a core in its step's ink with its halftone either side (dec 14) */
export function BloomKey() {
  const sw = (n: number) => ({ '--sw': `var(--bloom-${n})` }) as CSSProperties;
  const swatch = (n: number) => (
    <span className="cl-bloomkey__sw" style={sw(n)} aria-hidden>
      <span className="cl-bloomkey__core" />
    </span>
  );
  return (
    <p className="cl-bloomkey" aria-label="reports at one place, by the colour of its core">
      <span className="cl-bloomkey__i">
        {swatch(1)} {STEPS[0].label}
      </span>
      <span className="cl-bloomkey__i">
        {swatch(2)} {STEPS[1].label}
      </span>
      <span className="cl-bloomkey__i">
        {swatch(3)} {STEPS[2].label}
      </span>
      <span className="cl-bloomkey__i">
        <span className="cl-bloomkey__ring" aria-hidden /> {STEPS[3].label} reports
      </span>
    </p>
  );
}

/** a scale line for the zoom the map is at: 100 m where it fits */
export function ScaleLine({ pxPerM }: { pxPerM?: number }) {
  if (!pxPerM) return null;
  const sc = scaleFor(pxPerM);
  const words = sc.m >= 1000 ? `${sc.m / 1000} km` : `${sc.m} m`;
  return (
    <span className="cl-bloomkey__i cl-bloomkey__scale" aria-label={`scale: the line is ${words}`}>
      <span className="cl-bloomkey__bar" style={{ width: sc.px }} aria-hidden />
      {words}
    </span>
  );
}
