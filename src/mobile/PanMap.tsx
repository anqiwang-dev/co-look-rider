import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type PointerEvent as RPointerEvent } from 'react';
import type { City } from '../data/types';
import { usePlate } from '../theme';
import { useSize } from '../lib/useSize';
import { cx } from '../lib/util';

/* a map you drag and pinch, like a map app (anqi's calls, nov 29 and 30): the big plate,
   harvard square to back bay, drawn on a canvas (eleven thousand buildings), with whatever
   the page puts over it (dots, pins) laid on top in screen pixels. one finger or the mouse
   drags, two fingers pinch, the wheel and a double tap zoom, and three square buttons do
   the same for anyone who cannot pinch. pins inside stay buttons: a tap opens one, a drag
   that starts on one moves the map instead. the community map and the report tab both sit
   on it. */

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PanView {
  /** plate metres at the top left of the screen */
  x: number;
  y: number;
  /** px per metre */
  s: number;
}

export interface PanMapHandle {
  /** move the map to a point, closer in */
  flyTo: (x: number, y: number, s?: number) => void;
  /** move the map to a point at the scale it is at */
  centre?: (x: number, y: number) => void;
}

/** where it opens: a point and a scale, or the box round some points */
export type PanStart =
  | { x: number; y: number; s: number }
  | {
      fit: [number, number][];
      maxS?: number;
      /** px kept clear round the points, across and down (room for buttons, bubbles) */
      pad?: [number, number];
      /** metres: never closer in than this across */
      span?: number;
    };

export interface PanMapProps {
  city: City;
  start: PanStart;
  /** the box in view, once the map settles */
  onSettle?: (b: Box) => void;
  /** a tap on the map itself (not on a pin), in screen pixels, with the view and its size */
  onTap?: (px: number, py: number, v: PanView, w: number, h: number) => void;
  /** what lies over the plate, placed with the view */
  children?: (v: PanView, w: number, h: number) => ReactNode;
  height?: string;
  label: string;
  className?: string;
  /** what "all" shows: the whole plate by default; a ride's map passes its route, so "all"
   *  is the whole ride, not the whole city (dec 13 walk) */
  all?: PanStart;
  /** a map inline in a page that scrolls (dec 13 walk: the ride's map stole the swipe up):
   *  a finger's swipe up or down and the mouse wheel go to the page; a sideways drag, the
   *  buttons and a double tap still move the map. pair it with touch-action: pan-y */
  inPage?: boolean;
}

export const S_MAX = 4;

export const PanMap = forwardRef<PanMapHandle, PanMapProps>(function PanMap({ city, start, onSettle, onTap, children, height = '56vh', label, className, all, inPage = false }, ref) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useSize(wrap);
  const [plate] = usePlate();
  const [view, setView] = useState<PanView | null>(null);
  const viewRef = useRef<PanView | null>(null);
  viewRef.current = view;
  const W = city.view[2];
  const H = city.view[3];

  // dec 14, late (anqi: "zoom out a little and it will not move", "the map is broken up"):
  // the plate is cambridge and a corner of back bay, so the whole plate in view is mostly
  // empty ground round a ragged city. now the map never goes further out than about four
  // kilometres across, the screen is always full of plate, and a drag always moves it: the
  // view's middle stays inside the plate, as in a map app
  const SPAN_MAX = 4200;
  // the city's own ground as rings, so the middle of the view never leaves it
  const rings = useMemo(
    () =>
      (city.land || '')
        .split('M')
        .filter(Boolean)
        .map((r) =>
          r
            .replace(/Z/g, '')
            .split('L')
            .map((pt) => pt.trim().split(/[ ,]+/).map(Number) as [number, number]),
        ),
    [city.land],
  );
  const onLand = (x: number, y: number): [number, number] => {
    if (!rings.length) return [x, y];
    let hit = false;
    rings.forEach((poly) => {
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xa, ya] = poly[i];
        const [xb, yb] = poly[j];
        if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) hit = !hit;
      }
    });
    if (hit) return [x, y];
    // the nearest point on the city line
    let best: [number, number] = [x, y];
    let bd = Infinity;
    rings.forEach((poly) => {
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xa, ya] = poly[j];
        const [xb, yb] = poly[i];
        const dx = xb - xa;
        const dy = yb - ya;
        const t = Math.max(0, Math.min(1, ((x - xa) * dx + (y - ya) * dy) / (dx * dx + dy * dy || 1)));
        const px = xa + t * dx;
        const py = ya + t * dy;
        const d = (px - x) ** 2 + (py - y) ** 2;
        if (d < bd) {
          bd = d;
          best = [px, py];
        }
      }
    });
    return best;
  };
  const sMin = size.w && size.h ? Math.max(size.w / Math.min(W, SPAN_MAX), size.h / Math.min(H, SPAN_MAX)) : 0.05;
  const clamp = (v: PanView): PanView => {
    const s = Math.max(sMin, Math.min(S_MAX, v.s));
    const vw = size.w / s;
    const vh = size.h / s;
    const cx = Math.max(Math.min(vw / 2, W / 2), Math.min(Math.max(W - vw / 2, W / 2), v.x + vw / 2));
    const cy = Math.max(Math.min(vh / 2, H / 2), Math.min(Math.max(H - vh / 2, H / 2), v.y + vh / 2));
    const [lx, ly] = onLand(cx, cy);
    return { s, x: lx - vw / 2, y: ly - vh / 2 };
  };
  const centred = (x: number, y: number, s: number) => clamp({ s, x: x - size.w / 2 / s, y: y - size.h / 2 / s });

  const opening = (st: PanStart = start): PanView => {
    if ('fit' in st) {
      const pts = st.fit;
      if (!pts.length) return centred(W / 2, H / 2, sMin);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      const y0 = Math.min(...ys);
      const y1 = Math.max(...ys);
      // clear of the edges and the zoom buttons, never closer than about 400 metres across
      const span = st.span ?? 400;
      const [padX, padY] = st.pad ?? [96, 72];
      const bw = Math.max(x1 - x0, span);
      const bh = Math.max(y1 - y0, span);
      const s = Math.min(Math.max(40, size.w - padX) / bw, Math.max(40, size.h - padY) / bh, st.maxS ?? 1.4);
      return centred((x0 + x1) / 2, (y0 + y1) / 2, s);
    }
    return centred(st.x, st.y, st.s);
  };

  // open where asked, once the map has a size
  useEffect(() => {
    if (size.w && size.h && !viewRef.current) setView(opening());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h]);

  useImperativeHandle(ref, () => ({
    flyTo: (x, y, s) => {
      const v = centred(x, y, s ?? Math.max(viewRef.current?.s || 0, 1.2));
      setView(v);
      settle(v);
    },
    centre: (x, y) => {
      if (!viewRef.current) return;
      const v = centred(x, y, viewRef.current.s);
      setView(v);
      settle(v);
    },
  }));

  // the plate's shapes, parsed once
  const paths = useMemo(() => {
    const minor = new Path2D();
    const major = new Path2D();
    city.streets.forEach((st) => {
      const p = st.kind === 'major' ? major : minor;
      p.moveTo(st.a[0], st.a[1]);
      p.lineTo(st.b[0], st.b[1]);
    });
    return { land: city.land ? new Path2D(city.land) : null, buildings: new Path2D(city.buildings), water: new Path2D(city.water), parks: new Path2D(city.parks), bridges: new Path2D(city.bridges), minor, major };
  }, [city]);

  // draw the plate whenever the view moves, once a frame however many moves came in;
  // colours come from the page (pl-tokens.css). bridges are drawn as streets over the water,
  // so the river reads as one river, not pieces (dec 14, late: "some are fragmented")
  const frame = useRef(0);
  useEffect(() => {
    const c = canvas.current;
    const el = wrap.current;
    if (!c || !el || !view || !size.w) return;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== Math.round(size.w * dpr)) c.width = Math.round(size.w * dpr);
      if (c.height !== Math.round(size.h * dpr)) c.height = Math.round(size.h * dpr);
      const css = getComputedStyle(el);
      const col = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
      const ground = col('--pan-ground', 'white');
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // outside the city a quiet tint, the city's own ground on it: the map reads as
      // cambridge on purpose, not as a plate that breaks off
      ctx.fillStyle = paths.land ? col('--pan-outside', ground) : ground;
      ctx.fillRect(0, 0, size.w, size.h);
      ctx.setTransform(dpr * view.s, 0, 0, dpr * view.s, -view.x * view.s * dpr, -view.y * view.s * dpr);
      if (paths.land) {
        ctx.fillStyle = ground;
        ctx.fill(paths.land);
      }
      ctx.fillStyle = col('--pan-park', ground);
      ctx.fill(paths.parks);
      ctx.fillStyle = col('--pan-water', ground);
      ctx.fill(paths.water);
      const street = col('--pan-street', ground);
      ctx.fillStyle = street;
      ctx.fill(paths.bridges);
      ctx.strokeStyle = street;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1, 5 * view.s) / view.s;
      ctx.stroke(paths.minor);
      ctx.lineWidth = Math.max(1.8, 9 * view.s) / view.s;
      ctx.stroke(paths.major);
      ctx.fillStyle = col('--pan-figure', ground);
      ctx.fill(paths.buildings);
      const line = col('--pan-figure-line', 'none');
      if (line !== 'none' && view.s > 0.25) {
        ctx.strokeStyle = line;
        ctx.lineWidth = 0.75 / view.s;
        ctx.stroke(paths.buildings);
      }
    });
  }, [view, size.w, size.h, paths, plate]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  /* ---------- dragging, pinching, the wheel ---------- */
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const base = useRef<{ v: PanView; pts: Map<number, { x: number; y: number }>; moved: number; multi: boolean; touch?: boolean } | null>(null);
  // a drag or a pinch that ends on a pin must not open it: the click that follows is dropped
  const dragEnd = useRef(0);
  const settleTimer = useRef<number | undefined>(undefined);

  const settle = (v: PanView | null = viewRef.current) => {
    if (!v || !onSettle) return;
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => onSettle({ x0: v.x, y0: v.y, x1: v.x + size.w / v.s, y1: v.y + size.h / v.s }), 220);
  };
  // the first view counts as settled too
  useEffect(() => {
    if (view && !base.current) settle(view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view === null]);
  useEffect(() => () => window.clearTimeout(settleTimer.current), []);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = wrap.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const rebase = () => {
    if (!viewRef.current) return;
    base.current = { v: viewRef.current, pts: new Map(ptrs.current), moved: base.current?.moved || 0, multi: base.current?.multi || ptrs.current.size > 1 };
  };
  const zoomAt = (px: number, py: number, k: number, from: PanView) => {
    const s = Math.max(sMin, Math.min(S_MAX, from.s * k));
    const mx = from.x + px / from.s;
    const my = from.y + py / from.s;
    return clamp({ s, x: mx - px / s, y: my - py / s });
  };
  // once it is a drag, the map holds the pointer, even off its edge
  const hold = () => {
    const el = wrap.current;
    if (!el) return;
    ptrs.current.forEach((_, id) => {
      try {
        if (!el.hasPointerCapture(id)) el.setPointerCapture(id);
      } catch {
        /* a pointer already gone */
      }
    });
  };

  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('.cl-pan__ctl')) return;
    ptrs.current.set(e.pointerId, local(e));
    if (ptrs.current.size === 1) base.current = null;
    rebase();
    if (base.current) base.current.touch = e.pointerType === 'touch';
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    if (!ptrs.current.has(e.pointerId) || !base.current) return;
    ptrs.current.set(e.pointerId, local(e));
    const b = base.current;
    const now = [...ptrs.current.values()];
    const was = [...b.pts.values()];
    if (now.length === 1 && was.length === 1) {
      const dx = now[0].x - was[0].x;
      const dy = now[0].y - was[0].y;
      // in a page, a finger that starts up or down is the page scrolling: the map waits
      // until the drag is clearly sideways
      if (inPage && b.touch && !b.multi && b.moved < 5 && (Math.abs(dx) < 8 || Math.abs(dy) > Math.abs(dx))) return;
      b.moved = Math.max(b.moved, Math.hypot(dx, dy));
      // a tap wobbles a little; the map moves once it is clearly a drag
      if (b.moved < 5 && !b.multi) return;
      hold();
      setView(clamp({ s: b.v.s, x: b.v.x - dx / b.v.s, y: b.v.y - dy / b.v.s }));
    } else if (now.length >= 2 && was.length >= 2) {
      const m0 = { x: (was[0].x + was[1].x) / 2, y: (was[0].y + was[1].y) / 2 };
      const m1 = { x: (now[0].x + now[1].x) / 2, y: (now[0].y + now[1].y) / 2 };
      const d0 = Math.hypot(was[0].x - was[1].x, was[0].y - was[1].y) || 1;
      const d1 = Math.hypot(now[0].x - now[1].x, now[0].y - now[1].y) || 1;
      b.moved = 99;
      hold();
      const z = zoomAt(m0.x, m0.y, d1 / d0, b.v);
      setView(clamp({ s: z.s, x: z.x - (m1.x - m0.x) / z.s, y: z.y - (m1.y - m0.y) / z.s }));
    }
  };
  const up = (e: RPointerEvent<HTMLDivElement>) => {
    if (!ptrs.current.has(e.pointerId)) return;
    const p = local(e);
    ptrs.current.delete(e.pointerId);
    const b = base.current;
    if (b && (b.multi || b.moved >= 5)) dragEnd.current = performance.now();
    if (ptrs.current.size) {
      rebase();
      return;
    }
    base.current = null;
    if (b && !b.multi && b.moved < 5) {
      // a tap: pins are buttons and take their own; the map's own tap goes up
      if (!(e.target as HTMLElement).closest('button') && onTap && viewRef.current) onTap(p.x, p.y, viewRef.current, size.w, size.h);
    } else settle();
  };

  // the wheel zooms where the pointer is; it has to be a listener the page cannot scroll past
  useEffect(() => {
    const el = wrap.current;
    if (!el || inPage) return;
    const onWheel = (e: WheelEvent) => {
      if (!viewRef.current) return;
      e.preventDefault();
      const p = local(e);
      const nv = zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0016), viewRef.current);
      setView(nv);
      settle(nv);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  const step = (k: number) => {
    const v = viewRef.current;
    if (!v) return;
    const nv = zoomAt(size.w / 2, size.h / 2, k, v);
    setView(nv);
    settle(nv);
  };
  const whole = () => {
    const nv = all ? opening(all) : centred(W / 2, H / 2, sMin);
    setView(nv);
    settle(nv);
  };

  return (
    <div
      className={cx('cl-pan', className)}
      ref={wrap}
      style={{ height }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClickCapture={(e) => {
        if (performance.now() - dragEnd.current < 350) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        const p = local(e);
        if (viewRef.current) {
          const nv = zoomAt(p.x, p.y, 2, viewRef.current);
          setView(nv);
          settle(nv);
        }
      }}
      role="application"
      aria-label={label}
    >
      <canvas ref={canvas} className="cl-pan__plate" style={{ width: size.w, height: size.h }} aria-hidden />
      {view ? children?.(view, size.w, size.h) : null}
      <span className="cl-pan__ctl">
        <button type="button" onClick={() => step(1.8)} aria-label="zoom in">
          +
        </button>
        <button type="button" onClick={() => step(1 / 1.8)} aria-label="zoom out">
          −
        </button>
        <button type="button" className="cl-pan__all" onClick={whole}>
          all
        </button>
      </span>
    </div>
  );
});

/** the street map's sources, as one line at the foot of a page that shows a map: credits
 *  sit under the page, never on the map (dec 13: no text floating over maps or photos) */
export const AREA_CREDIT = 'city of cambridge gis · data © openstreetmap contributors';
export function MapCredit({ text = AREA_CREDIT }: { text?: string | null }) {
  return <p className="meta cl-sv-credit">maps: {text || AREA_CREDIT}</p>;
}
