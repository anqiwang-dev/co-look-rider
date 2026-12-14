import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { City, Ride, RideEvent } from '../data/types';
import { rideKit } from '../data/rideKit';
import { sampleCity, sampleRide } from '../data/fixtures';
import { cx, clamp } from '../lib/util';
import { useSize } from '../lib/useSize';
import { Marker } from './Marker';
import './MapPlate.css';

export interface MapPlateProps {
  city?: City;
  ride?: Ride | null;
  time?: number;
  onScrub?: (seconds: number) => void;
  selectedId?: string | null;
  onSelect?: (event: RideEvent) => void;
  layers?: { lidar?: boolean; speed?: boolean; heading?: boolean };
  speedMode?: 'weight' | 'ramp';
  focus?: { x: number; y: number; zoom?: number };
  padding?: number;
  insetRight?: number;
  insetBottom?: number;
  plate?: 'light' | 'dark';
  interactive?: boolean;
  labels?: boolean;
  showEvents?: boolean;
  height?: number | string;
  className?: string;
  style?: CSSProperties;
}

interface View {
  cx: number;
  cy: number;
  s: number;
}

const NICE = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];

export function MapPlate({
  plate,
  city = sampleCity,
  ride: rideProp,
  time = 0,
  onScrub,
  selectedId,
  onSelect,
  layers = {},
  speedMode = 'weight',
  focus,
  padding = 48,
  insetRight = 0,
  insetBottom = 0,
  interactive = true,
  labels = true,
  showEvents = true,
  height = 480,
  className,
  style,
}: MapPlateProps) {
  const ride = rideProp === undefined ? sampleRide : rideProp;
  const ref = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const size = useSize(ref, { w: 960, h: typeof height === 'number' ? height : 480 });
  const kit = ride ? rideKit(ride) : null;
  const hatchId = 'hatch' + useId().replace(/[^a-zA-Z0-9]/g, '');

  const fit = useCallback((): View | null => {
    const w = size.w;
    const hh = size.h;
    if (!w || !hh) return null;
    if (focus) return { cx: focus.x, cy: focus.y, s: focus.zoom || 4 };
    let x0: number, y0: number, x1: number, y1: number;
    if (ride) {
      x0 = y0 = Infinity;
      x1 = y1 = -Infinity;
      for (const [x, y] of ride.route) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    } else {
      [x0, y0] = [city.view[0], city.view[1]];
      x1 = city.view[0] + city.view[2];
      y1 = city.view[1] + city.view[3];
    }
    const aw = w - insetRight - padding * 2;
    const ah = hh - insetBottom - padding * 2;
    const s = Math.min(aw / (x1 - x0), ah / (y1 - y0));
    return { cx: (x0 + x1) / 2 + insetRight / 2 / s, cy: (y0 + y1) / 2 + insetBottom / 2 / s, s };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h, focus?.x, focus?.y, focus?.zoom, ride, city, insetRight, insetBottom, padding]);

  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    const v = fit();
    if (v) setView(v);
  }, [fit]);
  const v = view || fit() || { cx: 0, cy: 0, s: 1 };
  const W = size.w;
  const H = size.h;
  const X = (x: number) => (x - v.cx) * v.s + W / 2;
  const Y = (y: number) => (y - v.cy) * v.s + H / 2;
  const toWorld = (px: number, py: number) => [(px - W / 2) / v.s + v.cx, (py - H / 2) / v.s + v.cy];

  // lidar: zoom to true scale around the playhead when switched on
  const lidarOn = !!layers.lidar;
  useEffect(() => {
    if (!lidarOn || !kit || focus) return;
    const p = kit.posAt(time);
    setView((cur) => (cur && cur.s >= 6 ? cur : { cx: p.x + insetRight / 2 / 10, cy: p.y, s: 10 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lidarOn]);

  // wheel zoom (non-passive)
  const vRef = useRef(v);
  vRef.current = v;
  useEffect(() => {
    const el = svgRef.current;
    if (!el || !interactive) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      const cv = vRef.current;
      const wx = (px - r.width / 2) / cv.s + cv.cx;
      const wy = (py - r.height / 2) / cv.s + cv.cy;
      const s = clamp(cv.s * Math.exp(-e.deltaY * 0.0015), 0.15, 40);
      setView({ s, cx: wx - (px - r.width / 2) / s, cy: wy - (py - r.height / 2) / s });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [interactive, W, H]);

  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean; target: EventTarget | null } | null>(null);
  // two-pointer pinch zoom for touch; a single pointer keeps the original drag-pan and click paths
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; view: View; mid: [number, number] } | null>(null);
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const r = e.currentTarget.getBoundingClientRect();
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), view: v, mid: [(a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top] };
      drag.current = null;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    drag.current = { x: e.clientX, y: e.clientY, cx: v.cx, cy: v.cy, moved: false, target: e.target };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = pinch.current;
    if (p && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const r = e.currentTarget.getBoundingClientRect();
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid: [number, number] = [(a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top];
      const s = clamp((p.view.s * dist) / p.dist, 0.15, 40);
      const wx = (p.mid[0] - W / 2) / p.view.s + p.view.cx;
      const wy = (p.mid[1] - H / 2) / p.view.s + p.view.cy;
      setView({ s, cx: wx - (mid[0] - W / 2) / s, cy: wy - (mid[1] - H / 2) / s });
      return;
    }
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    if (d.moved) setView({ s: v.s, cx: d.cx - dx / v.s, cy: d.cy - dy / v.s });
  };
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved || !kit || !ride || !svgRef.current) return;
    const r = svgRef.current.getBoundingClientRect();
    const [wx, wy] = toWorld(e.clientX - r.left, e.clientY - r.top);
    const hitEv = d.target instanceof Element ? d.target.closest('[data-ev]') : null;
    if (hitEv) {
      const ev = ride.events.find((x) => x.id === hitEv.getAttribute('data-ev'));
      if (ev) {
        onSelect && onSelect(ev);
        onScrub && onScrub(ev.t);
      }
      return;
    }
    const n = kit.nearest(wx, wy);
    if (n.d * v.s < 10 && onScrub) onScrub(ride.t[n.i]);
  };

  const [hover, setHover] = useState<RideEvent | null>(null);
  const g = `translate(${W / 2 - v.cx * v.s},${H / 2 - v.cy * v.s}) scale(${v.s})`;
  const routeD = useMemo(() => (ride ? 'M' + ride.route.map((p) => p.join(' ')).join('L') : ''), [ride]);

  // route: constant, or speed as weight or ramp
  let routeEls: ReactNode = null;
  if (ride) {
    if (layers.speed) {
      const segs: ReactNode[] = [];
      for (let i = 1; i < ride.route.length; i++) {
        const a = ride.route[i - 1];
        const b = ride.route[i];
        const sp = ride.speed[i];
        if (speedMode === 'ramp')
          segs.push(
            <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className={'cl-route-ramp cl-ramp-' + clamp(Math.round((26 - sp) / 4), 0, 4)} vectorEffect="non-scaling-stroke" />,
          );
        else
          segs.push(
            <line
              key={i}
              x1={a[0]}
              y1={a[1]}
              x2={b[0]}
              y2={b[1]}
              className="cl-route"
              style={{ strokeWidth: clamp(0.75 + ((24 - sp) / 16) * 3, 0.75, 3.75) + 'px' }}
              vectorEffect="non-scaling-stroke"
            />,
          );
      }
      routeEls = <g strokeLinecap="round">{segs}</g>;
    } else routeEls = <path d={routeD} className="cl-route" vectorEffect="non-scaling-stroke" />;
  }

  // screen-space overlays
  const over: ReactNode[] = [];
  if (ride && kit) {
    const R = ride.route;
    const n = R.length;
    const endTick = (p: [number, number], q: [number, number], key: string) => {
      const a = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2;
      const x = X(p[0]);
      const y = Y(p[1]);
      over.push(<line key={key} x1={x - Math.cos(a) * 6} y1={y - Math.sin(a) * 6} x2={x + Math.cos(a) * 6} y2={y + Math.sin(a) * 6} className="cl-route-tick" />);
    };
    endTick(R[0], R[1], 'start');
    endTick(R[n - 1], R[n - 2], 'end');
    if (layers.heading) {
      let next = 40;
      for (let i = 1; i < n; i++)
        if (ride.cum[i] >= next) {
          next += Math.max(40, 30 / v.s);
          const a = Math.atan2(R[i][1] - R[i - 1][1], R[i][0] - R[i - 1][0]);
          const x = X(R[i][0]);
          const y = Y(R[i][1]);
          const b1 = a + Math.PI * 0.82;
          const b2 = a - Math.PI * 0.82;
          over.push(
            <path
              key={'hd' + i}
              d={`M${x + Math.cos(b1) * 4} ${y + Math.sin(b1) * 4}L${x} ${y}L${x + Math.cos(b2) * 4} ${y + Math.sin(b2) * 4}`}
              className="cl-route-tick"
            />,
          );
        }
    }
    if (showEvents) {
      const evs = kit.events.slice().sort((a, b) => (a.shared ? 1 : 0) - (b.shared ? 1 : 0) || Number(a.kind === 'confirm') - Number(b.kind === 'confirm'));
      for (const ev of evs) {
        const kind = ev.shared ? 'hazard' : ev.kind;
        over.push(
          <g key={ev.id} data-ev={ev.id} onMouseEnter={() => setHover(ev)} onMouseLeave={() => setHover(null)}>
            <Marker kind={kind} x={X(ev.x)} y={Y(ev.y)} count={ev.shared ? ev.shared.count : undefined} selected={ev.id === selectedId} />
          </g>,
        );
      }
    }
    const p = kit.posAt(time);
    if (lidarOn) {
      const sel = ride.events.find((e) => e.id === selectedId);
      const scan = sel && Math.abs(sel.t - time) < 1.5 ? sel.scan : kit.scanAt(time);
      const dots: ReactNode[] = [];
      let best = -1;
      scan.forEach((d, i) => {
        if (!d) return;
        if (best < 0 || d < scan[best]) best = i;
        const a = (((i * 360) / ride.rays + ride.gridAngle) * Math.PI) / 180;
        const m = d / 10;
        dots.push(<circle key={i} cx={X(p.x + m * Math.cos(a))} cy={Y(p.y - m * Math.sin(a))} r={1} className="cl-lidar-dot" />);
      });
      over.push(<g key="lidar">{dots}</g>);
      if (best >= 0) {
        const a = (((best * 360) / ride.rays + ride.gridAngle) * Math.PI) / 180;
        const m = scan[best] / 10;
        const qx = X(p.x + m * Math.cos(a));
        const qy = Y(p.y - m * Math.sin(a));
        over.push(<line key="cl" x1={X(p.x)} y1={Y(p.y)} x2={qx} y2={qy} className="cl-lidar-line" />);
        over.push(
          <text key="cn" x={qx + (qx >= X(p.x) ? 5 : -5)} y={qy + (qy >= Y(p.y) ? 10 : -4)} textAnchor={qx >= X(p.x) ? 'start' : 'end'} className="cl-lidar-num">
            {m.toFixed(1) + ' m'}
          </text>,
        );
      }
    }
    over.push(<Marker key="ph" kind="playhead" x={X(p.x)} y={Y(p.y)} angle={p.ang} />);
  }

  // labels: placed along each visible street where they clear the route, markers and other labels
  const lab: ReactNode[] = [];
  if (labels) {
    const minor = v.s > 1.4;
    const avoid: [number, number][] = [];
    if (ride) {
      for (let i = 0; i < ride.route.length; i += 3) avoid.push([X(ride.route[i][0]), Y(ride.route[i][1])]);
      for (const ev of ride.events) avoid.push([X(ev.x), Y(ev.y)]);
    }
    for (const pl of city.places) avoid.push([X(pl.at[0]), Y(pl.at[1])]);
    const clear = (x: number, y: number) => {
      let m = Infinity;
      for (const a of avoid) {
        const d = (a[0] - x) * (a[0] - x) + (a[1] - y) * (a[1] - y);
        if (d < m) m = d;
      }
      return Math.sqrt(m);
    };
    for (const pl of city.places) {
      const x = X(pl.at[0]);
      const y = Y(pl.at[1]);
      if (x < 40 || x > W - insetRight - 40 || y < 20 || y > H - insetBottom - 40) continue;
      lab.push(
        <text
          key={pl.name}
          transform={`translate(${x},${y}) rotate(${pl.angle || 0})`}
          textAnchor="middle"
          dy="0.35em"
          className={cx('cl-map-place', /river|lagoon|basin/.test(pl.name) && 'cl-map-place--water')}
        >
          {pl.name}
        </text>,
      );
    }
    for (const st of city.streets) {
      if (st.kind !== 'major' && !minor) continue;
      const ax = X(st.a[0]);
      const ay = Y(st.a[1]);
      const bx = X(st.b[0]);
      const by = Y(st.b[1]);
      // clip to the viewport (inset)
      let t0 = 0;
      let t1 = 1;
      const dx = bx - ax;
      const dy = by - ay;
      const m = 24;
      const clip = (p: number, q: number) => {
        if (p === 0) return q >= 0;
        const r = q / p;
        if (p < 0) {
          if (r > t1) return false;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return false;
          if (r < t1) t1 = r;
        }
        return true;
      };
      if (!(clip(-dx, ax - m) && clip(dx, W - insetRight - m - ax) && clip(-dy, ay - m) && clip(dy, H - insetBottom - 40 - ay))) continue;
      const L = Math.hypot(dx, dy);
      const len = L * (t1 - t0);
      const tw = st.name.length * 7.2;
      if (len < tw + 20) continue;
      const ux = dx / L;
      const uy = dy / L;
      const half = tw / 2 / L;
      let best: [number, number] | null = null;
      let bestC = -1;
      for (let k = 0; k <= 12; k++) {
        const tt = t0 + half + ((t1 - t0 - 2 * half) * k) / 12;
        const px = ax + dx * tt;
        const py = ay + dy * tt;
        const c = Math.min(
          clear(px, py),
          clear(px - (ux * tw) / 2, py - (uy * tw) / 2),
          clear(px + (ux * tw) / 2, py + (uy * tw) / 2),
          clear(px - (ux * tw) / 4, py - (uy * tw) / 4),
          clear(px + (ux * tw) / 4, py + (uy * tw) / 4),
        );
        if (c > bestC) {
          bestC = c;
          best = [px, py];
        }
      }
      if (!best || bestC < 9) continue;
      for (let k = -2; k <= 2; k++) avoid.push([best[0] + (ux * tw * k) / 4, best[1] + (uy * tw * k) / 4]);
      let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (ang > 90) ang -= 180;
      if (ang < -90) ang += 180;
      lab.push(
        <text key={st.name} transform={`translate(${best[0]},${best[1]}) rotate(${ang})`} textAnchor="middle" dy="0.35em" className="cl-map-street">
          {st.name}
        </text>,
      );
    }
  }

  // scale bar + north, set in a ground notch at the bottom-left margin
  const target = 90 / v.s;
  let sm = NICE[0];
  for (const n of NICE) if (n <= target) sm = n;
  const sl = sm * v.s;
  const nx = 20;
  const ny = H - insetBottom - 14;
  const info = hover && hover.shared ? `${hover.shared.count} riders · ${hover.shared.tag} · ${hover.place}` : hover ? `${hover.kind === 'alert' ? 'system alert' : 'rider confirmation'} · ${hover.place}` : '';
  const attribution = city.attribution || '';
  const notchW = Math.max(sl + 92, info ? info.length * 5.6 + 40 : 0, attribution ? attribution.length * 5 + 40 : 0);

  const hs = 5 / v.s;
  return (
    <div ref={ref} className={cx('cl-map', className)} data-theme={plate || undefined} style={{ height, ...style }}>
      <svg
        ref={svgRef}
        width={W}
        height={H}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        role="img"
        aria-label="ride map"
      >
        <defs>
          <pattern id={hatchId} patternUnits="userSpaceOnUse" width={hs} height={hs} patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={hs} className="cl-map-hatch-line" style={{ strokeWidth: 0.8 / v.s }} />
          </pattern>
        </defs>
        <rect width={W} height={H} className="cl-map-ground" />
        <g transform={g}>
          <path d={city.parks} className="cl-map-park" />
          <path d={city.parks} fill={`url(#${hatchId})`} />
          <path d={city.water} className="cl-map-water" />
          <path d={city.bridges} className="cl-map-bridge" />
          {city.streets.map((st, i) => (
            <line key={i} x1={st.a[0]} y1={st.a[1]} x2={st.b[0]} y2={st.b[1]} className={cx('cl-map-streetline', st.kind === 'major' && 'cl-map-streetline--major')} />
          ))}
          <path d={city.buildings} className="cl-map-figure" vectorEffect="non-scaling-stroke" />
          {routeEls}
          {ride ? <path d={routeD} className="cl-route-hit" vectorEffect="non-scaling-stroke" /> : null}
        </g>
        <g>{lab}</g>
        <g>{over}</g>
        <g className="cl-map-notch">
          <rect x={0} y={ny - 26} width={notchW} height={H - ny + 26} className="cl-map-ground" />
          <line x1={nx} y1={ny} x2={nx + sl} y2={ny} className="cl-map-rule" />
          <line x1={nx} y1={ny - 3} x2={nx} y2={ny} className="cl-map-rule" />
          <line x1={nx + sl} y1={ny - 3} x2={nx + sl} y2={ny} className="cl-map-rule" />
          <text x={nx + sl + 6} y={ny + 3} className="cl-map-rule-text">
            {sm >= 1000 ? sm / 1000 + ' km' : sm + ' m'}
          </text>
          <line x1={nx + sl + 44} y1={ny + 2} x2={nx + sl + 44} y2={ny - 12} className="cl-map-rule" />
          <text x={nx + sl + 48} y={ny - 6} className="cl-map-rule-text">
            n
          </text>
          {info ? (
            <text x={nx} y={ny - 12} className="cl-map-info">
              {info}
            </text>
          ) : attribution ? (
            <text x={nx} y={ny - 12} className="cl-map-rule-text" style={{ fontWeight: 400 }}>
              {attribution}
            </text>
          ) : null}
        </g>
      </svg>
    </div>
  );
}
