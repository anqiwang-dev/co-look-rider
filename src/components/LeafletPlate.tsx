import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import L from 'leaflet'; // brand-ok: leaflet as the pan and zoom engine only, vector drawing in the six stops, no tiles. user decision, 2026-11-09.
import 'leaflet/dist/leaflet.css'; // brand-ok: leaflet engine styles; all visible colour comes from the tokens below.
import type { RideEvent } from '../data/types';
import { rideKit } from '../data/rideKit';
import { sampleCity, sampleRide } from '../data/fixtures';
import { cx, clamp } from '../lib/util';
import { useSize } from '../lib/useSize';
import { Marker } from './Marker';
import type { MapPlateProps } from './MapPlate';
import './MapPlate.css';
import './LeafletPlate.css';

const NICE = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
const MIN_S = 0.15;
const MAX_S = 40;

interface View {
  cx: number;
  cy: number;
  s: number;
}

/* plate metres (y down) to the engine's simple crs (lat up) */
const ll = (x: number, y: number) => L.latLng(-y, x);

/* same props, same drawing, same classes as MapPlate; only the view state comes from the engine. */
export function LeafletPlate({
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
  const wrapRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const fitted = useRef(false);
  const size = useSize(wrapRef, { w: 960, h: typeof height === 'number' ? height : 480 });
  const kit = ride ? rideKit(ride) : null;
  const hatchId = 'lhatch' + String(Math.abs(city.view[2] * 7 + city.view[3]));
  const [v, setV] = useState<View>({ cx: 0, cy: 0, s: 1 });
  const [hover, setHover] = useState<RideEvent | null>(null);

  // the engine: no tiles, no controls, continuous zoom, animation off so the overlay stays in lockstep
  useEffect(() => {
    const el = engineRef.current;
    if (!el) return;
    const map = L.map(el, {
      crs: L.CRS.Simple,
      zoomControl: false,
      attributionControl: false,
      zoomSnap: 0,
      zoomDelta: 0.4,
      wheelPxPerZoomLevel: 90,
      zoomAnimation: false,
      fadeAnimation: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      minZoom: Math.log2(MIN_S),
      maxZoom: Math.log2(MAX_S),
    });
    mapRef.current = map;
    const sync = () => {
      if (!(map as unknown as { _loaded?: boolean })._loaded) return;
      const c = map.getCenter();
      setV({ cx: c.lng, cy: -c.lat, s: Math.pow(2, map.getZoom()) });
    };
    map.on('move', sync);
    map.on('zoom', sync);
    map.on('viewreset', sync);
    return () => {
      map.off();
      map.remove();
      mapRef.current = null;
      fitted.current = false; // the next engine instance needs a fresh first fit
    };
  }, []);

  // interactivity toggle
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handles = [map.dragging, map.scrollWheelZoom, map.touchZoom];
    handles.forEach((h) => (interactive ? h.enable() : h.disable()));
  }, [interactive]);

  // size and first fit
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !size.w || !size.h) return;
    if (fitted.current) {
      map.invalidateSize({ animate: false });
      return;
    }
    if (focus) {
      map.setView(ll(focus.x, focus.y), Math.log2(focus.zoom || 4), { animate: false });
    } else {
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
      map.fitBounds(L.latLngBounds(ll(x0, y1), ll(x1, y0)), {
        paddingTopLeft: L.point(padding, padding),
        paddingBottomRight: L.point(padding + insetRight, padding + insetBottom),
        animate: false,
      });
    }
    fitted.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h, focus?.x, focus?.y, focus?.zoom, ride, city]);

  // clicks: markers first, then the route scrub, routed through the engine
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !interactive) return;
    const onClick = (e: L.LeafletMouseEvent) => {
      if (!ride || !kit) return;
      const wx = e.latlng.lng;
      const wy = -e.latlng.lat;
      const s = Math.pow(2, map.getZoom());
      let hit: RideEvent | null = null;
      let hd = 12;
      for (const evn of ride.events) {
        const d = Math.hypot((evn.x - wx) * s, (evn.y - wy) * s);
        if (d < hd) {
          hd = d;
          hit = evn;
        }
      }
      if (hit) {
        onSelect && onSelect(hit);
        onScrub && onScrub(hit.t);
        return;
      }
      const n = kit.nearest(wx, wy);
      if (n.d * s < 10 && onScrub) onScrub(ride.t[n.i]);
    };
    const onMove = (e: L.LeafletMouseEvent) => {
      if (!ride) return;
      const wx = e.latlng.lng;
      const wy = -e.latlng.lat;
      const s = Math.pow(2, map.getZoom());
      let hit: RideEvent | null = null;
      let hd = 12;
      for (const evn of ride.events) {
        const d = Math.hypot((evn.x - wx) * s, (evn.y - wy) * s);
        if (d < hd) {
          hd = d;
          hit = evn;
        }
      }
      setHover(hit);
    };
    map.on('click', onClick);
    map.on('mousemove', onMove);
    return () => {
      map.off('click', onClick);
      map.off('mousemove', onMove);
    };
  }, [ride, kit, interactive, onScrub, onSelect]);

  // lidar: zoom to true scale around the playhead when switched on
  const lidarOn = !!layers.lidar;
  useEffect(() => {
    const map = mapRef.current;
    if (!lidarOn || !kit || focus || !map) return;
    if (Math.pow(2, map.getZoom()) >= 6) return;
    const p = kit.posAt(time);
    map.setView(ll(p.x + insetRight / 2 / 10, p.y), Math.log2(10), { animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lidarOn]);

  const W = size.w;
  const H = size.h;
  const X = (x: number) => (x - v.cx) * v.s + W / 2;
  const Y = (y: number) => (y - v.cy) * v.s + H / 2;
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
              d={`M${x + Math.cos(b1) * 7} ${y + Math.sin(b1) * 7}L${x} ${y}L${x + Math.cos(b2) * 7} ${y + Math.sin(b2) * 7}`}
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
          <Marker key={ev.id} kind={kind} x={X(ev.x)} y={Y(ev.y)} count={ev.shared ? ev.shared.count : undefined} selected={ev.id === selectedId} />,
        );
      }
    }
    const p = kit.posAt(time);
    if (lidarOn) {
      const sel = ride.events.find((e) => e.id === selectedId);
      const gram = ride.lidarGram;
      // the granular time-indexed column when the ride has one; the scan
      // angles are bike-relative, so rotate them onto the bike's heading
      const scan =
        gram && gram.grid.length
          ? gram.grid[clamp(Math.floor(time / gram.dt), 0, gram.grid.length - 1)]
          : sel && Math.abs(sel.t - time) < 1.5
            ? sel.scan
            : kit.scanAt(time);
      const nRays = gram && gram.grid.length ? gram.rays : ride.rays;
      const head = (-p.ang * 180) / Math.PI - ride.gridAngle;
      const rayA = (i: number) => ((head - (i * 360) / nRays) * Math.PI) / 180;
      const dots: ReactNode[] = [];
      let best = -1;
      scan.forEach((d, i) => {
        if (!d) return;
        if (best < 0 || d < scan[best]) best = i;
        const a = rayA(i);
        const m = d / 10;
        dots.push(<circle key={i} cx={X(p.x + m * Math.cos(a))} cy={Y(p.y - m * Math.sin(a))} r={1} className="cl-lidar-dot" />);
      });
      over.push(<g key="lidar">{dots}</g>);
      if (best >= 0) {
        const a = rayA(best);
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
      const Lh = Math.hypot(dx, dy);
      const len = Lh * (t1 - t0);
      const tw = st.name.length * 7.2;
      if (len < tw + 20) continue;
      const ux = dx / Lh;
      const uy = dy / Lh;
      const half = tw / 2 / Lh;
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
    <div ref={wrapRef} className={cx('cl-lmap', className)} data-theme={plate || undefined} style={{ height, ...style }}>
      <div ref={engineRef} className="cl-lmap__engine" role="img" aria-label="ride map" />
      <svg className="cl-lmap__overlay" width={W} height={H}>
        <defs>
          <pattern id={hatchId} patternUnits="userSpaceOnUse" width={hs} height={hs} patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={hs} className="cl-map-hatch-line" style={{ strokeWidth: 0.8 / v.s }} />
          </pattern>
        </defs>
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
