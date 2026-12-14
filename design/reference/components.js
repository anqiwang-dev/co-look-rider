/* co-look components. classic script; reads window.React. every colour comes from a token. */
const React = window.React;
const { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback, Fragment } = React;
const h = React.createElement;
const cx = (...a) => a.filter(Boolean).join(' ');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const useUid = (p) => { const id = React.useId ? React.useId() : String(Math.random()); return p + id.replace(/[^a-zA-Z0-9]/g, ''); };

const TAGS = ['pothole or surface defect', 'debris', 'vehicle in bike lane', 'door zone', 'close pass', 'blocked or missing lane', 'dangerous intersection', 'construction', 'other'];

/* ---------------- ride kit: time, position, scans ---------------- */
const KITS = new WeakMap();
function rideKit(ride) {
  if (!ride) return null;
  let k = KITS.get(ride); if (k) return k;
  const R = ride.route, T = ride.t, N = R.length, dur = T[N - 1], total = ride.cum[N - 1];
  const idxAt = (t) => { let lo = 0, hi = N - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (T[m] < t) lo = m + 1; else hi = m; } return lo; };
  const posAt = (t) => {
    t = clamp(t, 0, dur); const i = Math.max(1, idxAt(t)); const a = R[i - 1], b = R[i];
    const f = T[i] - T[i - 1] ? (t - T[i - 1]) / (T[i] - T[i - 1]) : 0;
    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, ang: Math.atan2(b[1] - a[1], b[0] - a[0]), i, speed: ride.speed[i], d: ride.cum[i - 1] + (ride.cum[i] - ride.cum[i - 1]) * f };
  };
  const nearest = (x, y) => { let bi = 0, bd = Infinity; for (let i = 0; i < N; i++) { const dx = R[i][0] - x, dy = R[i][1] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; bi = i; } } return { i: bi, d: Math.sqrt(bd) }; };
  const pad = (n) => String(n).padStart(2, '0');
  const clock = (t, secs = true) => { const [hh, mm] = ride.start.split(':').map(Number); const s = hh * 3600 + mm * 60 + Math.round(t); return pad(Math.floor(s / 3600) % 24) + ':' + pad(Math.floor(s / 60) % 60) + (secs ? ':' + pad(s % 60) : ''); };
  const scanAt = (t) => { const p = posAt(t); return ride.scans[Math.round((p.d / total) * (ride.scans.length - 1))]; };
  const headingGrid = (t) => (-posAt(t).ang * 180) / Math.PI - ride.gridAngle;
  const events = ride.events.slice().sort((a, b) => a.t - b.t);
  k = { N, dur, total, idxAt, posAt, nearest, clock, scanAt, headingGrid, events };
  KITS.set(ride, k); return k;
}

function useSize(ref, initial) {
  const [s, setS] = useState(initial || { w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const upd = () => { const r = el.getBoundingClientRect(); setS((p) => (Math.round(r.width) === p.w && Math.round(r.height) === p.h ? p : { w: Math.round(r.width), h: Math.round(r.height) })); };
    upd(); const ro = new ResizeObserver(upd); ro.observe(el); return () => ro.disconnect();
  }, []);
  return s;
}

/* ---------------- text controls ---------------- */
function TextLink({ children, href, onClick, active, quiet, disabled, className, ...rest }) {
  const cls = cx('cl-link', active && 'cl-link--active', quiet && 'cl-link--quiet', className);
  if (href) return h('a', { href, className: cls, onClick, 'aria-current': active ? 'page' : undefined, ...rest }, children);
  return h('button', { type: 'button', className: cls, onClick, disabled, 'aria-pressed': active === undefined ? undefined : !!active, ...rest }, children);
}

function Button({ children, onClick, disabled, type = 'button', className, ...rest }) {
  return h('button', { type, className: cx('cl-button', className), onClick, disabled, ...rest }, children);
}

function TextInput({ label, value, defaultValue, onChange, placeholder, multiline, rows = 3, className, id, ...rest }) {
  const uid = useUid('in');
  const iid = id || uid;
  const props = { id: iid, className: 'cl-input', value, defaultValue, placeholder, onChange: onChange ? (e) => onChange(e.target.value, e) : undefined, ...rest };
  return h('div', { className: cx('cl-field', className) },
    label ? h('label', { htmlFor: iid, className: 'cl-field__label small' }, label) : null,
    multiline ? h('textarea', { rows, ...props }) : h('input', { type: 'text', ...props }));
}

function OptionList({ options, value, onChange, multiple, direction = 'column', size = 'ui', separator, label, className }) {
  const opts = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  const sel = (v) => (multiple ? (value || []).includes(v) : value === v);
  const pick = (v) => { if (!onChange) return; if (multiple) { const cur = value || []; onChange(cur.includes(v) ? cur.filter((x) => x !== v) : cur.concat(v)); } else onChange(v); };
  const items = [];
  opts.forEach((o, i) => {
    if (i && separator) items.push(h('span', { key: 's' + i, className: 'cl-sep', 'aria-hidden': true }, separator));
    items.push(h('button', { key: o.value, type: 'button', className: 'cl-opt', 'aria-pressed': sel(o.value), onClick: () => pick(o.value) }, o.label));
  });
  return h('div', { className: cx('cl-opts', direction === 'row' && 'cl-opts--row', size === 'small' && 'cl-opts--small', className), role: 'group', 'aria-label': label }, items);
}

function SummaryList({ items, className }) {
  return h('dl', { className: cx('cl-sum', className) }, items.map((it, i) => h(Fragment, { key: i }, h('dt', null, it.label), h('dd', null, it.value))));
}

function StatStrip({ items, className }) {
  return h('p', { className: cx('cl-stat', className) }, items.map((it, i) => h('span', { key: i, className: 'cl-stat__item' },
    h('span', { className: 'cl-stat__label' }, it.label, ' '), h('b', null, it.value),
    it.typical != null ? h('span', { className: 'cl-stat__typ' }, ' typical ', it.typical) : null)));
}

function Nav({ active = 'rides', onNavigate, items = ['rides', 'reports', 'news'], right, className }) {
  return h('nav', { className: cx('cl-nav', className) },
    h('span', { className: 'cl-nav__mark' }, 'co-look'),
    items.map((it) => h(TextLink, { key: it, active: it === active, onClick: () => onNavigate && onNavigate(it) }, it)),
    right ? h('span', { className: 'cl-nav__right' }, right) : null);
}

function KeyHint({ children, className }) {
  return h('p', { className: cx('cl-hint', className) }, children || '← → step a second · shift ← → jump between events · j k previous and next event · space play and pause');
}
function EmptyLine({ children, className }) { return h('p', { className: cx('cl-empty', className) }, children); }
function ProgressLine({ value, className }) {
  const ind = value == null;
  return h('div', { className: cx('cl-progress', ind && 'cl-progress--ind', className), role: 'progressbar', 'aria-valuenow': ind ? undefined : Math.round(value * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 },
    h('div', { className: 'cl-progress__bar', style: ind ? undefined : { width: clamp(value, 0, 1) * 100 + '%' } }));
}

/* ---------------- markers ---------------- */
const hazardR = (count) => (15 + Math.min(6, Math.floor(Math.log2(Math.max(1, count || 1))))) / 2;
function Marker({ kind = 'alert', x = 0, y = 0, count, selected, angle = 0, onClick, onMouseEnter, onMouseLeave, title }) {
  const r = kind === 'hazard' ? hazardR(count) : 3;
  const parts = [];
  if (kind === 'playhead') {
    const a = angle + Math.PI / 2, dx = Math.cos(a) * 7, dy = Math.sin(a) * 7;
    parts.push(h('line', { key: 'p', x1: -dx, y1: -dy, x2: dx, y2: dy, className: 'cl-mk-playhead' }));
  } else {
    if (selected) parts.push(h('circle', { key: 'ring', r: r + 4, className: 'cl-mk-ring' }));
    parts.push(h('circle', { key: 'm', r, className: kind === 'confirm' ? 'cl-mk-solid' : 'cl-mk-open' }));
    if (kind === 'hazard') parts.push(h('text', { key: 'n', className: 'cl-mk-num', textAnchor: 'middle', dy: '0.36em' }, count));
    parts.push(h('circle', { key: 'hit', r: Math.max(r + 4, 9), className: 'cl-mk-hit' }));
  }
  return h('g', { transform: `translate(${x},${y})`, onClick, onMouseEnter, onMouseLeave, className: cx('cl-mk', 'cl-mk--' + kind) }, title ? h('title', null, title) : null, parts);
}

/* ---------------- map plate ---------------- */
const NICE = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
function MapPlate({
  plate, city, ride, time = 0, onScrub, selectedId, onSelect, layers, speedMode = 'weight', focus, padding = 48,
  insetRight = 0, insetBottom = 0, interactive = true, labels = true, showEvents = true, height = 480, className, style,
}) {
  city = city || SAMPLE.city; ride = ride === undefined ? SAMPLE.ride : ride;
  layers = layers || {};
  const ref = useRef(null), svgRef = useRef(null);
  const size = useSize(ref, { w: 960, h: typeof height === 'number' ? height : 480 });
  const kit = rideKit(ride);
  const hatchId = useUid('hatch');
  const fit = useCallback(() => {
    const w = size.w, hh = size.h; if (!w || !hh) return null;
    if (focus) return { cx: focus.x, cy: focus.y, s: focus.zoom || 4 };
    let x0, y0, x1, y1;
    if (ride) { x0 = y0 = Infinity; x1 = y1 = -Infinity; for (const [x, y] of ride.route) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } }
    else { [x0, y0, x1, y1] = [city.view[0], city.view[1], city.view[0] + city.view[2], city.view[1] + city.view[3]]; }
    const aw = w - insetRight - padding * 2, ah = hh - insetBottom - padding * 2;
    const s = Math.min(aw / (x1 - x0), ah / (y1 - y0));
    return { cx: (x0 + x1) / 2 + insetRight / 2 / s, cy: (y0 + y1) / 2 + insetBottom / 2 / s, s };
  }, [size.w, size.h, focus && focus.x, focus && focus.y, focus && focus.zoom, ride, city, insetRight, insetBottom, padding]);
  const [view, setView] = useState(null);
  useEffect(() => { const v = fit(); if (v) setView(v); }, [fit]);
  const v = view || fit() || { cx: 0, cy: 0, s: 1 };
  const W = size.w, H = size.h;
  const X = (x) => (x - v.cx) * v.s + W / 2, Y = (y) => (y - v.cy) * v.s + H / 2;
  const toWorld = (px, py) => [(px - W / 2) / v.s + v.cx, (py - H / 2) / v.s + v.cy];

  // lidar: zoom to true scale around the playhead when switched on
  const lidarOn = !!layers.lidar;
  useEffect(() => {
    if (!lidarOn || !kit || focus) return;
    const p = kit.posAt(time);
    setView((cur) => (cur && cur.s >= 6 ? cur : { cx: p.x + insetRight / 2 / 10, cy: p.y, s: 10 }));
  }, [lidarOn]);

  // wheel zoom (non-passive)
  const vRef = useRef(v); vRef.current = v;
  useEffect(() => {
    const el = svgRef.current; if (!el || !interactive) return;
    const onWheel = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect(); const px = e.clientX - r.left, py = e.clientY - r.top; const cv = vRef.current;
      const wx = (px - r.width / 2) / cv.s + cv.cx, wy = (py - r.height / 2) / cv.s + cv.cy;
      const s = clamp(cv.s * Math.exp(-e.deltaY * 0.0015), 0.15, 40);
      setView({ s, cx: wx - (px - r.width / 2) / s, cy: wy - (py - r.height / 2) / s });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [interactive, W, H]);

  const drag = useRef(null);
  const onPointerDown = (e) => { if (!interactive) return; drag.current = { x: e.clientX, y: e.clientY, cx: v.cx, cy: v.cy, moved: false, target: e.target }; e.currentTarget.setPointerCapture(e.pointerId); };
  const onPointerMove = (e) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    if (d.moved) setView({ s: v.s, cx: d.cx - dx / v.s, cy: d.cy - dy / v.s });
  };
  const onPointerUp = (e) => {
    const d = drag.current; drag.current = null; if (!d || d.moved || !kit) return;
    const r = svgRef.current.getBoundingClientRect(); const [wx, wy] = toWorld(e.clientX - r.left, e.clientY - r.top);
    const hitEv = d.target && d.target.closest && d.target.closest('[data-ev]');
    if (hitEv) { const ev = ride.events.find((x) => x.id === hitEv.getAttribute('data-ev')); if (ev) { onSelect && onSelect(ev); onScrub && onScrub(ev.t); } return; }
    const n = kit.nearest(wx, wy); if (n.d * v.s < 10 && onScrub) onScrub(ride.t[n.i]);
  };

  const [hover, setHover] = useState(null);
  const g = `translate(${W / 2 - v.cx * v.s},${H / 2 - v.cy * v.s}) scale(${v.s})`;
  const routeD = useMemo(() => (ride ? 'M' + ride.route.map((p) => p.join(' ')).join('L') : ''), [ride]);

  // route: constant, or speed as weight or ramp
  let routeEls = null;
  if (ride) {
    if (layers.speed) {
      const segs = [];
      for (let i = 1; i < ride.route.length; i++) {
        const a = ride.route[i - 1], b = ride.route[i], sp = ride.speed[i];
        if (speedMode === 'ramp') segs.push(h('line', { key: i, x1: a[0], y1: a[1], x2: b[0], y2: b[1], className: 'cl-route-ramp cl-ramp-' + clamp(Math.round((26 - sp) / 4), 0, 4), vectorEffect: 'non-scaling-stroke' }));
        else segs.push(h('line', { key: i, x1: a[0], y1: a[1], x2: b[0], y2: b[1], className: 'cl-route', style: { strokeWidth: clamp(0.75 + ((24 - sp) / 16) * 3, 0.75, 3.75) + 'px' }, vectorEffect: 'non-scaling-stroke' }));
      }
      routeEls = h('g', { strokeLinecap: 'round' }, segs);
    } else routeEls = h('path', { d: routeD, className: 'cl-route', vectorEffect: 'non-scaling-stroke' });
  }

  // screen-space overlays
  const over = [];
  if (ride) {
    const R = ride.route, n = R.length;
    const endTick = (p, q, key) => { const a = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2; const x = X(p[0]), y = Y(p[1]); over.push(h('line', { key, x1: x - Math.cos(a) * 6, y1: y - Math.sin(a) * 6, x2: x + Math.cos(a) * 6, y2: y + Math.sin(a) * 6, className: 'cl-route-tick' })); };
    endTick(R[0], R[1], 'start'); endTick(R[n - 1], R[n - 2], 'end');
    if (layers.heading) {
      let next = 40;
      for (let i = 1; i < n; i++) if (ride.cum[i] >= next) {
        next += Math.max(40, 30 / v.s);
        const a = Math.atan2(R[i][1] - R[i - 1][1], R[i][0] - R[i - 1][0]), x = X(R[i][0]), y = Y(R[i][1]);
        const b1 = a + Math.PI * 0.82, b2 = a - Math.PI * 0.82;
        over.push(h('path', { key: 'hd' + i, d: `M${x + Math.cos(b1) * 4} ${y + Math.sin(b1) * 4}L${x} ${y}L${x + Math.cos(b2) * 4} ${y + Math.sin(b2) * 4}`, className: 'cl-route-tick' }));
      }
    }
    if (showEvents) {
      const evs = kit.events.slice().sort((a, b) => (a.shared ? 1 : 0) - (b.shared ? 1 : 0) || (a.kind === 'confirm') - (b.kind === 'confirm'));
      for (const ev of evs) {
        const kind = ev.shared ? 'hazard' : ev.kind;
        over.push(h('g', { key: ev.id, 'data-ev': ev.id, onMouseEnter: () => setHover(ev), onMouseLeave: () => setHover(null) },
          h(Marker, { kind, x: X(ev.x), y: Y(ev.y), count: ev.shared && ev.shared.count, selected: ev.id === selectedId })));
      }
    }
    const p = kit.posAt(time);
    if (lidarOn) {
      const sel = ride.events.find((e) => e.id === selectedId);
      const scan = sel && Math.abs(sel.t - time) < 1.5 ? sel.scan : kit.scanAt(time);
      const dots = []; let best = -1;
      scan.forEach((d, i) => {
        if (!d) return; if (best < 0 || d < scan[best]) best = i;
        const a = ((i * 360) / ride.rays + ride.gridAngle) * Math.PI / 180, m = d / 10;
        dots.push(h('circle', { key: i, cx: X(p.x + m * Math.cos(a)), cy: Y(p.y - m * Math.sin(a)), r: 1, className: 'cl-lidar-dot' }));
      });
      over.push(h('g', { key: 'lidar' }, dots));
      if (best >= 0) {
        const a = ((best * 360) / ride.rays + ride.gridAngle) * Math.PI / 180, m = scan[best] / 10;
        const qx = X(p.x + m * Math.cos(a)), qy = Y(p.y - m * Math.sin(a));
        over.push(h('line', { key: 'cl', x1: X(p.x), y1: Y(p.y), x2: qx, y2: qy, className: 'cl-lidar-line' }));
        over.push(h('text', { key: 'cn', x: qx + (qx >= X(p.x) ? 5 : -5), y: qy + (qy >= Y(p.y) ? 10 : -4), textAnchor: qx >= X(p.x) ? 'start' : 'end', className: 'cl-lidar-num' }, m.toFixed(1) + ' m'));
      }
    }
    over.push(h(Marker, { key: 'ph', kind: 'playhead', x: X(p.x), y: Y(p.y), angle: p.ang }));
  }

  // labels: placed along each visible street where they clear the route, markers and other labels
  const lab = [];
  if (labels) {
    const minor = v.s > 1.4;
    const avoid = [];
    if (ride) { for (let i = 0; i < ride.route.length; i += 3) avoid.push([X(ride.route[i][0]), Y(ride.route[i][1])]); for (const ev of ride.events) avoid.push([X(ev.x), Y(ev.y)]); }
    for (const pl of city.places) avoid.push([X(pl.at[0]), Y(pl.at[1])]);
    const clear = (x, y) => { let m = Infinity; for (const a of avoid) { const d = (a[0] - x) * (a[0] - x) + (a[1] - y) * (a[1] - y); if (d < m) m = d; } return Math.sqrt(m); };
    for (const pl of city.places) {
      const x = X(pl.at[0]), y = Y(pl.at[1]); if (x < 40 || x > W - insetRight - 40 || y < 20 || y > H - insetBottom - 40) continue;
      lab.push(h('text', { key: pl.name, transform: `translate(${x},${y}) rotate(${pl.angle || 0})`, textAnchor: 'middle', dy: '0.35em', className: cx('cl-map-place', /river|lagoon|basin/.test(pl.name) && 'cl-map-place--water') }, pl.name));
    }
    for (const st of city.streets) {
      if (st.kind !== 'major' && !minor) continue;
      const ax = X(st.a[0]), ay = Y(st.a[1]), bx = X(st.b[0]), by = Y(st.b[1]);
      // clip to the viewport (inset)
      let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay, m = 24;
      const clip = (p, q) => { if (p === 0) return q >= 0; const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } return true; };
      if (!(clip(-dx, ax - m) && clip(dx, W - insetRight - m - ax) && clip(-dy, ay - m) && clip(dy, H - insetBottom - 40 - ay))) continue;
      const L = Math.hypot(dx, dy), len = L * (t1 - t0); const tw = st.name.length * 7.2; if (len < tw + 20) continue;
      const ux = dx / L, uy = dy / L, half = (tw / 2) / L;
      let best = null, bestC = -1;
      for (let k = 0; k <= 12; k++) {
        const tt = t0 + half + ((t1 - t0 - 2 * half) * k) / 12; const px = ax + dx * tt, py = ay + dy * tt;
        const c = Math.min(clear(px, py), clear(px - ux * tw / 2, py - uy * tw / 2), clear(px + ux * tw / 2, py + uy * tw / 2), clear(px - ux * tw / 4, py - uy * tw / 4), clear(px + ux * tw / 4, py + uy * tw / 4));
        if (c > bestC) { bestC = c; best = [px, py]; }
      }
      if (!best || bestC < 9) continue;
      for (let k = -2; k <= 2; k++) avoid.push([best[0] + (ux * tw * k) / 4, best[1] + (uy * tw * k) / 4]);
      let ang = (Math.atan2(dy, dx) * 180) / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      lab.push(h('text', { key: st.name, transform: `translate(${best[0]},${best[1]}) rotate(${ang})`, textAnchor: 'middle', dy: '0.35em', className: 'cl-map-street' }, st.name));
    }
  }

  // scale bar + north, set in a ground notch at the bottom-left margin
  const target = 90 / v.s; let sm = NICE[0]; for (const n of NICE) if (n <= target) sm = n;
  const sl = sm * v.s, nx = 20, ny = H - insetBottom - 14;
  const info = hover && hover.shared ? `${hover.shared.count} riders · ${hover.shared.tag} · ${hover.place}` : hover ? `${hover.kind === 'alert' ? 'system alert' : 'rider confirmation'} · ${hover.place}` : '';
  const notchW = Math.max(sl + 92, info ? info.length * 5.6 + 40 : 0);

  const hs = 5 / v.s;
  return h('div', { ref, className: cx('cl-map', className), 'data-theme': plate || undefined, style: { height, ...style } },
    h('svg', { ref: svgRef, width: W, height: H, onPointerDown, onPointerMove, onPointerUp, role: 'img', 'aria-label': 'ride map' },
      h('defs', null, h('pattern', { id: hatchId, patternUnits: 'userSpaceOnUse', width: hs, height: hs, patternTransform: 'rotate(45)' },
        h('line', { x1: 0, y1: 0, x2: 0, y2: hs, className: 'cl-map-hatch-line', style: { strokeWidth: 0.8 / v.s } }))),
      h('rect', { width: W, height: H, className: 'cl-map-ground' }),
      h('g', { transform: g },
        h('path', { d: city.parks, className: 'cl-map-park' }),
        h('path', { d: city.parks, fill: `url(#${hatchId})` }),
        h('path', { d: city.water, className: 'cl-map-water' }),
        h('path', { d: city.bridges, className: 'cl-map-bridge' }),
        h('path', { d: city.buildings, className: 'cl-map-figure', vectorEffect: 'non-scaling-stroke' }),
        routeEls,
        ride ? h('path', { d: routeD, className: 'cl-route-hit', vectorEffect: 'non-scaling-stroke' }) : null),
      h('g', null, lab),
      h('g', null, over),
      h('g', { className: 'cl-map-notch' },
        h('rect', { x: 0, y: ny - 26, width: notchW, height: H - ny + 26, className: 'cl-map-ground' }),
        h('line', { x1: nx, y1: ny, x2: nx + sl, y2: ny, className: 'cl-map-rule' }),
        h('line', { x1: nx, y1: ny - 3, x2: nx, y2: ny, className: 'cl-map-rule' }),
        h('line', { x1: nx + sl, y1: ny - 3, x2: nx + sl, y2: ny, className: 'cl-map-rule' }),
        h('text', { x: nx + sl + 6, y: ny + 3, className: 'cl-map-rule-text' }, sm >= 1000 ? sm / 1000 + ' km' : sm + ' m'),
        h('line', { x1: nx + sl + 44, y1: ny + 2, x2: nx + sl + 44, y2: ny - 12, className: 'cl-map-rule' }),
        h('text', { x: nx + sl + 48, y: ny - 6, className: 'cl-map-rule-text' }, 'n'),
        info ? h('text', { x: nx, y: ny - 12, className: 'cl-map-info' }, info) : null)));
}

/* ---------------- lidar sweep (heading up) ---------------- */
function LidarSweep({ scan, rays = 120, range = 12, viewRange = 7, heading = 0, size = 112, closest = true, scaleMeters = 2, className }) {
  scan = scan || SAMPLE.ride.events[0].scan;
  const c = size / 2, s = (size / 2 - 8) / Math.min(range, viewRange);
  const pts = []; let best = -1;
  scan.forEach((d, i) => {
    if (!d) return; if (best < 0 || d < scan[best]) best = i; if (d / 10 > viewRange) return;
    const rel = ((i * 360) / rays - heading) * Math.PI / 180, m = d / 10;
    pts.push([c - Math.sin(rel) * m * s, c - Math.cos(rel) * m * s, i]);
  });
  const bp = pts.find((p) => p[2] === best);
  return h('svg', { className: cx('cl-sweep', className), width: size, height: size, viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': 'lidar returns' },
    pts.map((p) => h('circle', { key: p[2], cx: p[0], cy: p[1], r: 1.1, className: 'cl-sweep-dot' })),
    h('path', { d: `M${c} ${c - 4}L${c + 2.5} ${c + 2.5}L${c - 2.5} ${c + 2.5}Z`, className: 'cl-sweep-bike' }),
    closest && bp ? h('line', { x1: c, y1: c, x2: bp[0], y2: bp[1], className: 'cl-sweep-line' }) : null,
    closest && bp ? h('text', { x: bp[0] + (bp[0] >= c ? 4 : -4), y: bp[1] + (bp[1] >= c ? 10 : -3), textAnchor: bp[0] >= c ? 'start' : 'end', className: 'cl-sweep-num' }, (scan[best] / 10).toFixed(1) + ' m') : null,
    h('line', { x1: 4, y1: size - 4, x2: 4 + scaleMeters * s, y2: size - 4, className: 'cl-sweep-line' }),
    h('text', { x: 6 + scaleMeters * s, y: size - 2, className: 'cl-sweep-scale' }, scaleMeters + ' m'));
}

/* ---------------- placeholder forward-camera frame ---------------- */
function PlaceholderFrame({ seed = 1, width = 160, height = 90, noVideo, vehicle, detections, className }) {
  if (noVideo) return h('svg', { className: cx('cl-frame', className), width, height, viewBox: '0 0 160 90', preserveAspectRatio: 'none' },
    h('rect', { width: 160, height: 90, className: 'cl-frame-empty' }),
    h('text', { x: 6, y: 84, className: 'cl-frame-empty-text' }, 'no video'));
  let st = (seed * 2654435761) >>> 0; const r = () => { st = (st * 1664525 + 1013904223) >>> 0; return st / 4294967296; };
  const hz = 34 + r() * 8, vx = 74 + r() * 16, els = [];
  els.push(h('rect', { key: 'sky', width: 160, height: hz, className: 'cl-fill-80' }));
  els.push(h('rect', { key: 'sky2', width: 160, height: hz * 0.45, className: 'cl-fill-100' }));
  // facades: left and right, sliced into buildings
  const side = (dir) => {
    const x0 = dir < 0 ? 0 : 160, xv = vx + dir * 16;
    let u = 0; const out = [];
    while (u < 1) {
      const du = 0.12 + r() * 0.22, u2 = Math.min(1, u + du), top = 2 + r() * 26;
      const xa = x0 + (xv - x0) * u, xb = x0 + (xv - x0) * u2;
      const ya = top * (1 - u) + (hz - 6) * u, yb = top * (1 - u2) + (hz - 6) * u2;
      const ga = 78 * (1 - u) + (hz + 2) * u, gb = 78 * (1 - u2) + (hz + 2) * u2;
      const cls = ['cl-fill-0', 'cl-fill-20', 'cl-fill-40'][Math.floor(r() * 3)];
      out.push(h('path', { key: dir + 'b' + u, d: `M${xa} ${ya}L${xb} ${yb}L${xb} ${gb}L${xa} ${ga}Z`, className: cls }));
      // window rhythm
      if (u < 0.6) for (let k = 1; k < 4; k++) { const yy = ya + (ga - ya) * (k / 4.3); out.push(h('path', { key: dir + 'w' + u + k, d: `M${xa} ${yy}L${xb} ${yb + (gb - yb) * (k / 4.3)}`, className: 'cl-frame-line' })); }
      u = u2;
    }
    return out;
  };
  els.push(...side(-1), ...side(1));
  els.push(h('path', { key: 'road', d: `M0 90L160 90L${vx + 10} ${hz + 2}L${vx - 10} ${hz + 2}Z`, className: 'cl-fill-60' }));
  els.push(h('path', { key: 'walkL', d: `M0 78L0 90L18 90L${vx - 10} ${hz + 2}L${vx - 14} ${hz + 2}Z`, className: 'cl-fill-80' }));
  els.push(h('path', { key: 'walkR', d: `M160 78L160 90L142 90L${vx + 10} ${hz + 2}L${vx + 14} ${hz + 2}Z`, className: 'cl-fill-80' }));
  els.push(h('path', { key: 'bike', d: `M118 90L${vx + 7} ${hz + 2}`, className: 'cl-frame-stripe' }));
  els.push(h('path', { key: 'center', d: `M${vx} ${hz + 2}L64 90`, className: 'cl-frame-dash' }));
  // parked cars on the right curb
  const cars = [];
  for (let k = 0; k < 3; k++) { if (r() < 0.25) continue; const u = 0.15 + k * 0.25 + r() * 0.08; const sc = 1 - u; const x = 140 + (vx + 12 - 140) * u, y = 86 + (hz + 4 - 86) * u; cars.push([x - 6 * sc, y - 9 * sc, 14 * sc, 9 * sc]); }
  cars.forEach((c, k) => els.push(h('rect', { key: 'car' + k, x: c[0], y: c[1], width: c[2], height: c[3], className: 'cl-fill-0' })));
  let ahead = null;
  if (vehicle === 'near') ahead = [96, 44, 52, 40];
  else if (vehicle === 'ahead' || (vehicle === undefined && r() < 0.5)) { const sc = 0.35 + r() * 0.3; ahead = [vx - 8 * sc - 4 + r() * 12, hz + 18 * sc, 22 * sc, 15 * sc]; }
  if (ahead) { els.push(h('rect', { key: 'veh', x: ahead[0], y: ahead[1], width: ahead[2], height: ahead[3], className: 'cl-fill-0' })); els.push(h('rect', { key: 'vehw', x: ahead[0] + ahead[2] * 0.15, y: ahead[1] + ahead[3] * 0.12, width: ahead[2] * 0.7, height: ahead[3] * 0.3, className: 'cl-fill-40' })); }
  if (detections) {
    const boxes = []; if (ahead) boxes.push([ahead, 'car']); if (cars[0]) boxes.push([cars[0], 'car']);
    boxes.forEach(([b, l], k) => { els.push(h('rect', { key: 'det' + k, x: b[0] - 1.5, y: b[1] - 1.5, width: b[2] + 3, height: b[3] + 3, className: 'cl-frame-det' })); els.push(h('text', { key: 'dl' + k, x: b[0] - 1.5, y: b[1] - 3, className: 'cl-frame-det-text' }, l)); });
  }
  return h('svg', { className: cx('cl-frame', className), width, height, viewBox: '0 0 160 90', preserveAspectRatio: 'xMidYMid slice', role: 'img', 'aria-label': 'forward camera frame (placeholder)' }, els);
}

/* ---------------- duotone image ---------------- */
const RAMP = ['#1d1d44', '#373377', '#4c5aa2', '#597ac1', '#8bcbf6', '#f6fcfe']; // brand-ok: the duotone filter table needs literal values; keep in step with tokens.json
const chan = (k) => RAMP.map((c) => (parseInt(c.slice(1 + 2 * k, 3 + 2 * k), 16) / 255).toFixed(4)).join(' ');
function Duotone({ src, alt = '', width, height, trueColor, defaultTrueColor = false, onToggle, toggle = true, className, style }) {
  const id = useUid('duo');
  const [tcState, setTc] = useState(defaultTrueColor);
  const tc = trueColor === undefined ? tcState : trueColor;
  const flip = () => { onToggle ? onToggle(!tc) : setTc(!tc); };
  return h('figure', { className: cx('cl-duo', className), style },
    h('svg', { width: 0, height: 0, style: { position: 'absolute' }, 'aria-hidden': true },
      h('filter', { id, colorInterpolationFilters: 'sRGB' },
        h('feColorMatrix', { type: 'matrix', values: '0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0 0 0 1 0' }),
        h('feComponentTransfer', null, h('feFuncR', { type: 'table', tableValues: chan(0) }), h('feFuncG', { type: 'table', tableValues: chan(1) }), h('feFuncB', { type: 'table', tableValues: chan(2) })))),
    h('img', { src, alt, width, height, style: { filter: tc ? 'none' : `url(#${id})` } }),
    toggle ? h('figcaption', null, h(TextLink, { quiet: true, onClick: flip }, tc ? 'duotone' : 'true color')) : null);
}

/* ---------------- filmstrip ---------------- */
function Filmstrip({ ride, time = 0, onScrub, selectedId, onSelect, noVideo, hint = true, thumbHeight = 72, className }) {
  ride = ride || SAMPLE.ride;
  const kit = rideKit(ride);
  const ref = useRef(null); const size = useSize(ref, { w: 960, h: 184 });
  const W = Math.max(200, size.w), dur = kit.dur;
  const thumbW = Math.round((thumbHeight * 16) / 9), gap = 2;
  const n = Math.max(1, Math.floor((W + gap) / (thumbW + gap))); const tw = (W - gap * (n - 1)) / n;
  const xt = (t) => (clamp(t, 0, dur) / dur) * W, tx = (x) => (clamp(x, 0, W) / W) * dur;
  const TRACK = 30, TOP = TRACK + 4, BOT = TOP + thumbHeight;
  const [hoverX, setHoverX] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [hinted, setHinted] = useState(false);
  const tRef = useRef(time); tRef.current = time;
  useEffect(() => {
    if (!playing) return; let raf, last = performance.now();
    const step = (now) => { const nt = tRef.current + (now - last) / 1000; last = now; if (nt >= dur) { setPlaying(false); onScrub && onScrub(dur); return; } onScrub && onScrub(nt); raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [playing, dur]);
  const evs = kit.events;
  const jump = (dir) => { const e = dir > 0 ? evs.find((x) => x.t > time + 0.5) : evs.slice().reverse().find((x) => x.t < time - 0.5); if (e) { onScrub && onScrub(e.t); onSelect && onSelect(e); } };
  const onKey = (e) => {
    setHinted(true);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const d = e.key === 'ArrowRight' ? 1 : -1; if (e.shiftKey) jump(d); else onScrub && onScrub(clamp(time + d, 0, dur)); }
    else if (e.key === 'j') jump(-1); else if (e.key === 'k') jump(1);
    else if (e.key === ' ') { e.preventDefault(); setPlaying((p) => !p); }
  };
  const drag = useRef(false);
  const local = (e) => { const r = ref.current.getBoundingClientRect(); return e.clientX - r.left; };
  const down = (e) => {
    const tick = e.target.closest && e.target.closest('[data-ev]');
    if (tick) { const ev = evs.find((x) => x.id === tick.getAttribute('data-ev')); onScrub && onScrub(ev.t); onSelect && onSelect(ev); return; }
    drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); onScrub && onScrub(tx(local(e)));
  };
  const move = (e) => { const x = local(e); setHoverX(x); if (drag.current && onScrub) onScrub(tx(x)); };
  const up = () => { drag.current = false; };

  const thumbs = [];
  for (let i = 0; i < n; i++) { const tm = ((i + 0.5) / n) * dur; thumbs.push(h('g', { key: i, transform: `translate(${i * (tw + gap)},${TOP})` }, h(PlaceholderFrame, { seed: Math.floor(tm / 4) + 1, width: tw, height: thumbHeight, noVideo }))); }
  const ticks = evs.map((ev) => {
    const x = xt(ev.t), conf = ev.kind === 'confirm', sel = ev.id === selectedId, len = conf ? 16 : 8;
    return h('g', { key: ev.id, 'data-ev': ev.id, className: 'cl-tick-g' },
      h('rect', { x: x - 5, y: 0, width: 10, height: TRACK, className: 'cl-tick-hit' }),
      h('line', { x1: x, y1: TRACK - len, x2: x, y2: TRACK, className: cx(conf ? 'cl-tick-confirm' : 'cl-tick-alert', sel && 'cl-tick--selected') }),
      ev.shared ? h('text', { x: x + 4, y: TRACK - 9, className: 'cl-tick-num' }, ev.shared.count) : null);
  });
  // speed line laid over the thumbnails
  const sp = []; const stepN = Math.max(1, Math.floor(ride.t.length / 240));
  for (let i = 0; i < ride.t.length; i += stepN) sp.push(xt(ride.t[i]).toFixed(1) + ' ' + (BOT - 6 - ((ride.speed[i] - 6) / 20) * (thumbHeight - 12)).toFixed(1));
  const labels = []; const every = dur > 1200 ? 300 : dur > 480 ? 120 : 60;
  for (let s = 0; s <= dur; s += every) labels.push(h('text', { key: s, x: xt(s), y: BOT + 14, textAnchor: s === 0 ? 'start' : 'middle', className: 'cl-film-time' }, kit.clock(s, false)));
  const px = xt(time);
  const hoverT = hoverX == null ? null : tx(hoverX);
  return h('div', { className: cx('cl-film', className), ref, tabIndex: 0, onKeyDown: onKey, onFocus: () => {}, 'aria-label': 'ride filmstrip', role: 'slider', 'aria-valuemin': 0, 'aria-valuemax': Math.round(dur), 'aria-valuenow': Math.round(time), 'aria-valuetext': kit.clock(time) },
    h('svg', { width: W, height: BOT + 22, onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerLeave: () => setHoverX(null) },
      h('g', null, thumbs),
      h('polyline', { points: sp.join(' '), className: 'cl-film-speed' }),
      h('g', null, ticks),
      h('g', null, labels),
      h('line', { x1: px, y1: 2, x2: px, y2: BOT, className: 'cl-film-playhead' })),
    hoverT != null ? h('div', { className: 'cl-film-preview', style: { left: clamp(hoverX - 120, 0, W - 240) } },
      h(PlaceholderFrame, { seed: Math.floor(hoverT / 4) + 1, width: 240, height: 135, noVideo }),
      h('span', { className: 'meta' }, kit.clock(hoverT))) : null,
    hint ? h(KeyHint, { className: hinted ? 'cl-hint--done' : undefined }, playing ? 'playing · space to pause' : undefined) : null);
}

/* ---------------- inspector ---------------- */
function Inspector({ children, className, style }) { return h('aside', { className: cx('cl-inspector', className), style }, children); }

function SensorReadout({ readout, className }) {
  const r = readout || SAMPLE.ride.events[0].readout;
  return h(SummaryList, { className: cx('cl-sum--tight', className), items: [
    { label: 'speed', value: r.speed + ' km/h' },
    { label: 'closest', value: r.closest + ' m' },
    { label: 'bearing', value: r.bearing },
    { label: 'jolt', value: r.jolt + ' g' },
  ] });
}

function RideSummary({ ride, typical, className }) {
  ride = ride || SAMPLE.ride; const kit = rideKit(ride);
  const alerts = ride.events.filter((e) => e.kind === 'alert').length, confs = ride.events.filter((e) => e.kind === 'confirm').length, shared = ride.events.filter((e) => e.shared).length;
  const mi = ride.distanceKm / 1.609;
  const closest = Math.min(...ride.events.map((e) => e.readout.closest));
  typical = typical || { alertsPerMi: 3.1, confirmsPerMi: 1.2, closest: 0.9 };
  return h('div', { className: cx('cl-ridesum', className) },
    h('p', { className: 'subheading cl-ridesum__title' }, ride.label),
    h(SummaryList, { items: [
      { label: 'date', value: ride.date },
      { label: 'time', value: kit.clock(0, false) + ' to ' + kit.clock(kit.dur, false) },
      { label: 'distance', value: ride.distanceKm + ' km' },
      { label: 'duration', value: Math.round(kit.dur / 60) + ' min' },
      { label: 'average speed', value: ((ride.distanceKm / kit.dur) * 3600).toFixed(1) + ' km/h' },
      { label: 'alerts', value: alerts },
      { label: 'confirmations', value: confs },
      { label: 'shared hazards touched', value: shared },
    ] }),
    h(StatStrip, { className: 'cl-ridesum__stat', items: [
      { label: 'alerts / mi', value: (alerts / mi).toFixed(1), typical: typical.alertsPerMi },
      { label: 'confirms / mi', value: (confs / mi).toFixed(1), typical: typical.confirmsPerMi },
      { label: 'closest pass', value: closest + ' m', typical: typical.closest + ' m' },
    ] }));
}

function EventInspector({ event, ride, tag, onTagChange, note, onNoteChange, onAction, onScrub, onOpenHazard, className }) {
  ride = ride || SAMPLE.ride; const kit = rideKit(ride);
  event = event || ride.events.find((e) => e.shared) || ride.events[0];
  const [tagS, setTagS] = useState(event.tag || null);
  const [det, setDet] = useState(false);
  useEffect(() => { setTagS(event.tag || null); }, [event.id]);
  const curTag = tag !== undefined ? tag : tagS;
  const isAlert = event.kind === 'alert';
  const act = (a) => onAction && onAction(a, event);
  const step = (d) => onScrub && onScrub(clamp(event.t + d, 0, kit.dur));
  const actions = isAlert ? ['confirm', 'dismiss as false alert', 'add to report', 'mark private'] : ['add to report', 'mark private', 'remove confirmation'];
  return h('div', { className: cx('cl-evi', className) },
    h('p', { className: 'cl-evi__head' }, h('span', { className: 'subheading' }, isAlert ? 'system alert' : 'rider confirmation'), h('span', { className: 'meta cl-evi__time' }, kit.clock(event.t))),
    h('p', { className: 'small cl-evi__place' }, event.place),
    h(PlaceholderFrame, { seed: Math.floor(event.t / 4) + 1, width: 272, height: 153, vehicle: isAlert ? 'near' : 'ahead', detections: det, className: 'cl-evi__frame' }),
    h('p', { className: 'cl-evi__scrub' },
      h(TextLink, { quiet: true, onClick: () => step(-3) }, '−3 s'), h(TextLink, { quiet: true, onClick: () => step(-1) }, '−1 s'),
      h(TextLink, { quiet: true, onClick: () => step(1) }, '+1 s'), h(TextLink, { quiet: true, onClick: () => step(3) }, '+3 s'),
      h(TextLink, { quiet: !det, active: det, onClick: () => setDet(!det), className: 'cl-evi__det' }, 'detections')),
    h('div', { className: 'cl-evi__sense' },
      h(LidarSweep, { scan: event.scan, rays: ride.rays, range: ride.range, heading: kit.headingGrid(event.t), size: 112 }),
      h(SensorReadout, { readout: event.readout })),
    h('p', { className: 'small cl-evi__label' }, 'what was it'),
    h(OptionList, { options: TAGS, value: curTag, onChange: (v) => { setTagS(v); onTagChange && onTagChange(v, event); }, label: 'tag' }),
    h(TextInput, { className: 'cl-evi__note', placeholder: 'add a note', value: note, onChange: onNoteChange }),
    h('p', { className: 'cl-evi__actions' }, actions.map((a) => h(TextLink, { key: a, onClick: () => act(a) }, a))),
    isAlert ? h('p', { className: 'small cl-evi__quiet' }, 'dismissing hides this moment and helps the detector learn what a false alert looks like.') : null,
    event.shared ? h('p', { className: 'small cl-evi__shared' }, 'also confirmed by ', h('b', null, event.shared.count, ' riders'), ', mostly ', event.shared.tag, '. ', h(TextLink, { onClick: () => onOpenHazard && onOpenHazard(event) }, 'open hazard record')) : null);
}

/* ---------------- lists and ledgers ---------------- */
function RideList({ rides, currentId, onSelect, uploading, filter, onFilterChange, className }) {
  rides = rides || SAMPLE.rides;
  return h('div', { className: cx('cl-ridelist', className) },
    h('p', { className: 'subheading' }, 'rides'),
    h(TextInput, { className: 'cl-ridelist__filter', placeholder: 'filter by date or tag', value: filter, onChange: onFilterChange }),
    uploading ? h('p', { className: 'small cl-ridelist__up' }, 'uploading from phone') : null,
    rides.length ? h('ol', { className: 'cl-ridelist__rows' }, rides.map((r) => h('li', { key: r.id },
      h('button', { type: 'button', className: cx('cl-row', 'cl-ride', r.id === currentId && 'cl-ride--current'), onClick: () => onSelect && onSelect(r) },
        h('span', { className: 'cl-ride__date' }, r.date),
        h('span', { className: 'cl-ride__nums' }, h('b', { title: 'alerts' }, r.alerts), ' ', h('b', { title: 'confirmations' }, r.confirms)),
        h('span', { className: 'cl-ride__label' }, r.label, ' · ', r.distanceKm, ' km'))))) : h(EmptyLine, null, 'no rides yet. your first upload will appear here.'));
}

function ReportRow({ report, onClick, className }) {
  const r = report;
  return h('button', { type: 'button', className: cx('cl-row', 'cl-report', className), onClick: () => onClick && onClick(r) },
    h('span', { className: 'cl-report__tag' }, r.tag),
    h('span', { className: 'cl-report__place' }, r.place),
    h('span', { className: 'cl-report__n' }, h('b', null, r.confirmations), ' confirmations'),
    h('span', { className: 'cl-report__n' }, h('b', null, r.cosigners), ' co-signers'),
    h('span', { className: 'cl-report__to' }, r.recipient),
    h('span', { className: 'cl-report__date' }, r.date),
    h('span', { className: 'cl-report__status' }, r.status));
}

function ReportList({ drafts, sent, sort = 'by date', onSort, onOpen, className }) {
  if (!drafts && !sent) { drafts = SAMPLE.reports.filter((r) => r.status === 'draft'); sent = SAMPLE.reports.filter((r) => r.status !== 'draft'); }
  const group = (title, rows) => h('section', { className: 'cl-reports__group' }, h('p', { className: 'subheading' }, title),
    rows.length ? rows.map((r) => h(ReportRow, { key: r.id, report: r, onClick: onOpen })) : h(EmptyLine, null, 'no reports. confirm a hazard in a ride to start one.'));
  return h('div', { className: cx('cl-reports', className) },
    h(OptionList, { direction: 'row', size: 'small', separator: '·', options: ['by date', 'by confirmations', 'by status'], value: sort, onChange: onSort, label: 'sort' }),
    group('drafts', drafts || []), group('sent', sent || []));
}

function NewsItem({ date, source, headline, summary, href, className }) {
  return h('article', { className: cx('cl-news', className) },
    h('span', { className: 'cl-news__date' }, date), h('span', { className: 'cl-news__src' }, source),
    h('span', { className: 'cl-news__body' }, href ? h('a', { className: 'cl-link', href, target: '_blank', rel: 'noreferrer' }, headline) : h('b', null, headline), summary ? h('span', { className: 'cl-news__sum' }, summary) : null));
}

function ActivityItem({ date, children, onClick, className }) {
  return h('button', { type: 'button', className: cx('cl-row', 'cl-activity', className), onClick }, h('span', { className: 'cl-news__date' }, date), h('span', { className: 'cl-activity__text' }, children));
}

function HazardRecord({ hazard, onOpenReport, className }) {
  const z = hazard || SAMPLE.hazard;
  return h('div', { className: cx('cl-hazard', className) },
    h('p', { className: 'heading' }, z.tag),
    h('p', { className: 'ui cl-hazard__place' }, z.place),
    h('p', { className: 'cl-hazard__count' }, h('b', null, z.count), ' confirmations from ', h('b', null, z.riders), ' riders, ', z.first, ' to ', z.last),
    h('p', { className: 'small cl-hazard__label' }, 'confirmation history'),
    h('ol', { className: 'cl-hazard__hist' }, z.history.map((x, i) => h('li', { key: i }, h('span', { className: 'cl-news__date' }, x.date), h('span', null, x.text)))),
    h('p', { className: 'small cl-hazard__label' }, 'reports'),
    z.reports.length ? z.reports.map((r) => h(ReportRow, { key: r.id, report: r, onClick: onOpenReport, className: 'cl-report--compact' })) : h(EmptyLine, null, 'no reports yet.'),
    h('p', { className: 'cl-evi__actions' }, h(TextLink, null, 'start a report'), h(TextLink, null, 'co-sign')));
}

/* ---------------- stats ---------------- */
function Statement({ text, source, className }) {
  return h('div', { className: cx('cl-statement', className) }, h('p', { className: 'heading' }, text), source ? h('p', { className: 'small cl-statement__src' }, source) : null);
}
// flat feature field after the deck's stats slide: image anchored bottom-left, title and statements set right
function StatsField({ title = 'stats by the numbers', statements, image, imageAlt = '', left, right, className, style }) {
  const list = statements || (left || right ? [...(left || []), ...(right || [])] : SAMPLE.stats);
  return h('section', { className: cx('cl-stats', className), style },
    image ? h('img', { className: 'cl-stats__img', src: image, alt: imageAlt }) : null,
    h('div', { className: 'cl-stats__col' },
      h('p', { className: 'title cl-stats__title' }, title),
      list.map((s, i) => h(Statement, { key: i, ...s }))));
}

/* ---------------- sample content ---------------- */
const SAMPLE = {
  city: CITY,
  ride: RIDE,
  tags: TAGS,
  rides: [
    { id: 'r-2026-11-06-am', date: 'nov 6', label: 'back bay to kenmore', distanceKm: 2.3, alerts: 12, confirms: 5 },
    { id: 'r-2026-11-05-pm', date: 'nov 5', label: 'kenmore to back bay', distanceKm: 2.4, alerts: 9, confirms: 2 },
    { id: 'r-2026-11-05-am', date: 'nov 5', label: 'cambridgeport to back bay', distanceKm: 3.1, alerts: 14, confirms: 4 },
    { id: 'r-2026-11-04-pm', date: 'nov 4', label: 'south end to cambridgeport', distanceKm: 4.2, alerts: 17, confirms: 6 },
    { id: 'r-2026-11-03-am', date: 'nov 3', label: 'back bay to kenmore', distanceKm: 2.3, alerts: 8, confirms: 1 },
    { id: 'r-2026-10-31-pm', date: 'oct 31', label: 'fenway to south end', distanceKm: 3.6, alerts: 11, confirms: 3 },
  ],
  reports: [
    { id: 'p1', tag: 'vehicle in bike lane', place: 'comm ave at gloucester st', confirmations: 14, cosigners: 3, recipient: 'btd', date: 'nov 6', status: 'draft' },
    { id: 'p2', tag: 'door zone', place: 'comm ave at dartmouth st', confirmations: 6, cosigners: 0, recipient: 'vision zero', date: 'nov 6', status: 'draft' },
    { id: 'p3', tag: 'pothole or surface defect', place: 'mass ave at marlborough st', confirmations: 41, cosigners: 12, recipient: 'public works', date: 'oct 28', status: 'acknowledged' },
    { id: 'p4', tag: 'blocked or missing lane', place: 'boylston st at clarendon st', confirmations: 22, cosigners: 5, recipient: 'btd', date: 'oct 3', status: 'in progress' },
    { id: 'p5', tag: 'debris', place: 'beacon st at charlesgate east', confirmations: 9, cosigners: 2, recipient: '311', date: 'sep 19', status: 'resolved' },
    { id: 'p6', tag: 'dangerous intersection', place: 'mass ave at beacon st', confirmations: 30, cosigners: 8, recipient: 'district 8 councilor', date: 'aug 30', status: 'closed without action' },
  ],
  news: [
    { date: 'nov 5', source: 'boston.com', headline: 'family of transportation planner killed in a bike crash addresses the city council', summary: 'speakers pressed for faster delivery of stalled street safety projects.' },
    { date: 'oct 9', source: 'boston globe', headline: 'city announces safety changes on tremont street' },
    { date: 'aug 12', source: 'streetsblog mass', headline: 'bike bureau wants to help riders report blocked bike lanes to city hall', summary: 'the app logged 570 boston-area blocked-lane reports in july.' },
    { date: 'jul 29', source: 'boston.com', headline: 'mayor wu unveils a street safety plan; advocates say it does not go far enough', summary: 'the plan commits to monthly vision zero dashboard updates.' },
  ],
  activity: [
    { date: 'nov 6', text: 'new confirmation on mass ave at marlborough.' },
    { date: 'nov 5', text: 'a co-signer joined your draft on comm ave at gloucester.' },
    { date: 'oct 30', text: 'public works acknowledged your report on mass ave at marlborough.' },
    { date: 'oct 22', text: 'hazard at beacon st at charlesgate east marked resolved; confirm on your next ride?' },
  ],
  hazard: {
    tag: 'pothole or surface defect', place: 'mass ave at marlborough st, northbound bike lane', count: 41, riders: 23, first: 'aug 14', last: 'nov 6',
    history: [
      { date: 'nov 6', text: 'you confirmed, jolt 1.9 g' },
      { date: 'nov 4', text: 'rider in back bay confirmed' },
      { date: 'oct 30', text: 'you confirmed, jolt 2.1 g' },
      { date: 'oct 12', text: 'you confirmed' },
      { date: 'aug 14 to oct 29', text: '37 additional confirmations from 21 riders' },
    ],
    reports: [{ id: 'p3', tag: 'pothole or surface defect', place: 'mass ave at marlborough st', confirmations: 41, cosigners: 12, recipient: 'public works', date: 'oct 28', status: 'acknowledged' }],
  },
  stats: [
    { text: 'in 2025, boston’s vision zero database recorded 256 crashes that injured a cyclist. no cyclist deaths were recorded that year.', source: 'boston globe, july 2026' },
    { text: 'boston committed to vision zero in 2015, with a goal of eliminating fatal and serious traffic crashes by 2030.', source: 'boston.com, july 2026' },
    { text: 'for fatal crashes involving people walking and biking in boston, 2021 to may 2026, massdot listed 55 and vision zero listed 44. merged, there were 63.', source: 'boston cyclists union, bcu labs crash map, 2026' },
    { text: 'one app logged 570 boston-area blocked bike lane reports in july 2026 alone, 330 of them inside boston.', source: 'streetsblog mass, august 12, 2026' },
  ],
};

const API = { TextLink, Button, TextInput, OptionList, SummaryList, StatStrip, Nav, KeyHint, EmptyLine, ProgressLine, Marker, MapPlate, LidarSweep, PlaceholderFrame, Duotone, Filmstrip, Inspector, SensorReadout, RideSummary, EventInspector, RideList, ReportRow, ReportList, NewsItem, ActivityItem, HazardRecord, Statement, StatsField, rideKit, sample: SAMPLE };
window.CoLook = Object.assign(window.CoLook || {}, API);
