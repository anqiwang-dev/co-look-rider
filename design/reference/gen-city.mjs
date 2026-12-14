// Generates a schematic figure-ground plate of Back Bay, Boston, plus a sample ride.
// Schematic: street order and names follow Back Bay; lots, depths and widths are drawn, not surveyed.
import fs from 'node:fs';

let seed = 20261106;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rr = (a, b) => a + (b - a) * rnd();

const TH = 15.6 * Math.PI / 180, C = Math.cos(TH), S = Math.sin(TH);
const CU = 330, CV = 300, VW = 1300, VH = 730;
const cx = CU * C - CV * S, cy = -(CU * S + CV * C);
const X0 = cx - VW / 2, Y0 = cy - VH / 2;
const toW = (u, v) => [u * C - v * S - X0, -(u * S + v * C) - Y0];
const toG = (x, y) => { const X = x + X0, Yn = -(y + Y0); return [X * C + Yn * S, -X * S + Yn * C]; };
const f1 = n => Math.round(n * 10) / 10;

// parallel streets: center v, width
const PAR = [
  { name: 'boylston st', v: 0, w: 26, kind: 'major' },
  { name: 'newbury st', v: 100, w: 18, kind: 'minor' },
  { name: 'commonwealth ave', v: 200, w: 61, kind: 'major', mall: [181.5, 218.5] },
  { name: 'marlborough st', v: 300, w: 16, kind: 'minor' },
  { name: 'beacon st', v: 390, w: 20, kind: 'major' },
  { name: 'back st', v: 460, w: 8, kind: 'alley' },
  { name: 'storrow dr', v: 485, w: 24, kind: 'major' },
];
const SOUTH = { name: 'st botolph st', v: -165, w: 16, kind: 'minor' };
// cross streets: center u (at v=0), width; massave is slanted
const SLANT = 0.18;
const CROSS = [
  { name: 'deerfield st', u: -700, w: 12 },
  { name: 'raleigh st', u: -560, w: 12 },
  { name: 'charlesgate west', u: -400, w: 14 },
  { name: 'charlesgate east', u: -255, w: 16 },
  { name: 'massachusetts ave', u: 0, w: 30, slant: SLANT, kind: 'major' },
  { name: 'hereford st', u: 140, w: 14 },
  { name: 'gloucester st', u: 300, w: 14 },
  { name: 'fairfield st', u: 460, w: 14 },
  { name: 'exeter st', u: 620, w: 16 },
  { name: 'dartmouth st', u: 790, w: 20 },
  { name: 'clarendon st', u: 960, w: 14 },
  { name: 'berkeley st', u: 1130, w: 16 },
];
const crossAt = (c, v) => c.u + (c.slant || 0) * v;
const FENS = [-393, -263]; // charlesgate park strip (u range, between charlesgate east and the muddy river)
const RIVER_V = 572, PARK_V = 497;

// ---------- clip helpers ----------
function clipHalf(poly, a, b, c) { // keep a*u + b*v + c >= 0
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const P = poly[i], Q = poly[(i + 1) % poly.length];
    const fp = a * P[0] + b * P[1] + c, fq = a * Q[0] + b * Q[1] + c;
    if (fp >= 0) out.push(P);
    if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]); }
  }
  return out;
}
const rect = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
// keep polygon outside the slanted mass ave band: u - SLANT v - (±15) sign
function clipMass(poly, side) { // side -1 west, +1 east
  const half = 15;
  return side > 0 ? clipHalf(poly, 1, -SLANT, -half) : clipHalf(poly, -1, SLANT, -half);
}

const lots = [];       // grid polygons
const lotRects = [];   // axis-aligned rects for lidar [u0,v0,u1,v1]
function addLot(u0, v0, u1, v1, massSide) {
  let p = rect(Math.min(u0, u1), Math.min(v0, v1), Math.max(u0, u1), Math.max(v0, v1));
  if (massSide) p = clipMass(p, massSide);
  if (p.length >= 3) { lots.push(p); lotRects.push([Math.min(u0, u1), Math.min(v0, v1), Math.max(u0, u1), Math.max(v0, v1)]); }
}

// frontage row: lots along u from ua to ub, fronting a street edge at vf, extending in direction dir (+1 north, -1 south) up to maxDepth
function frontage(ua, ub, vf, dir, maxDepth, style, massSide) {
  let u = ua;
  while (u < ub - 3) {
    let w;
    if (style === 'row') w = rnd() < 0.12 ? rr(13, 19) : rr(6.2, 8.8);
    else if (style === 'mixed') w = rnd() < 0.4 ? rr(14, 30) : rr(7, 11);
    else w = rr(22, 48);
    if (ub - (u + w) < 5) w = ub - u;
    const corner = u === ua || u + w >= ub - 0.01;
    let depth = corner ? maxDepth : (style === 'row' ? rr(0.62, 0.9) * maxDepth : rr(0.7, 1) * maxDepth);
    if (rnd() < 0.035 && !corner) { u += rr(2.5, 4); continue; } // passage
    addLot(u, vf, u + w, vf + dir * depth, massSide);
    if (style === 'row' && !corner && rnd() < 0.45 && depth < maxDepth - 4) {
      const ew = w * rr(0.4, 0.6), off = rnd() < 0.5 ? 0 : w - ew;
      addLot(u + off, vf + dir * depth, u + off + ew, vf + dir * Math.min(maxDepth, depth + rr(4, 9)), massSide);
    }
    u += w;
  }
}

// blocks between consecutive parallel streets (v bands)
const bands = [
  { s: SOUTH, n: PAR[0], style: ['big', 'mixed'] },
  { s: PAR[0], n: PAR[1], style: ['mixed', 'row'] },
  { s: PAR[1], n: PAR[2], style: ['row', 'row'] },
  { s: PAR[2], n: PAR[3], style: ['row', 'row'] },
  { s: PAR[3], n: PAR[4], style: ['row', 'row'] },
  { s: PAR[4], n: PAR[5], style: ['row', null] },
];
const crossSorted = CROSS.slice().sort((a, b) => a.u - b.u);
for (const band of bands) {
  const v0 = band.s.v + band.s.w / 2, v1 = band.n.v - band.n.w / 2;
  for (let i = -1; i < crossSorted.length; i++) {
    const L = crossSorted[i], R = crossSorted[i + 1];
    let ua = L ? crossAt(L, (v0 + v1) / 2) + L.w / 2 : -900;
    let ub = R ? crossAt(R, (v0 + v1) / 2) - R.w / 2 : 1400;
    let massSide = 0;
    if (L && L.slant) { massSide = 1; ua = Math.min(crossAt(L, v0), crossAt(L, v1)) + L.w / 2; }
    if (R && R.slant) { massSide = -1; ub = Math.max(crossAt(R, v0), crossAt(R, v1)) - R.w / 2; }
    // charlesgate park strip replaces part of the block west of charlesgate east
    if (L && L.name === 'charlesgate west' && R && R.name === 'charlesgate east') continue; // the charlesgate park
    if (ub - ua < 12) continue;
    const depthAll = v1 - v0;
    if (band.style[0] === 'big') {
      // superblocks: one or two big footprints with setbacks; prudential-like tower east of gloucester
      if (L && L.name === 'gloucester st') {
        addLot(ua + 8, v0 + 10, ua + 70, v1 - 6, massSide);
        addLot(ua + 90, v0 + 40, ua + 142, v0 + 92, massSide); // tower
        addLot(ua + 78, v1 - 30, ub - 10, v1 - 4, massSide);
        addLot(ub - 60, v0 + 6, ub - 8, v0 + 60, massSide);
      } else {
        const n = rnd() < 0.5 ? 1 : 2;
        const gap = 10, w = (ub - ua - gap * (n + 1)) / n;
        for (let k = 0; k < n; k++) addLot(ua + gap + k * (w + gap), v0 + rr(6, 16), ua + gap + k * (w + gap) + w, v1 - rr(4, 10), massSide);
        frontage(ua, ub, v1, -1, 14, 'mixed', massSide);
      }
      continue;
    }
    if (band.style[1] === null) { // beacon north side to back st: lots front beacon with deep yards
      frontage(ua, ub, v0, +1, depthAll * 0.62, 'row', massSide);
      continue;
    }
    const alley = 5, half = (depthAll - alley) / 2;
    frontage(ua, ub, v0, +1, half - rr(1, 4), band.style[0], massSide);
    frontage(ua, ub, v1, -1, half - rr(1, 4), band.style[1], massSide);
  }
}
// south of st botolph: a few big blocks
for (let i = -1; i < crossSorted.length; i++) {
  const L = crossSorted[i], R = crossSorted[i + 1];
  const v1 = SOUTH.v - SOUTH.w / 2, v0 = -340;
  let ua = L ? crossAt(L, v1) + L.w / 2 : -900, ub = R ? crossAt(R, v1) - R.w / 2 : 1400;
  let massSide = L && L.slant ? 1 : R && R.slant ? -1 : 0;
  if (ub - ua < 20) continue;
  if (L && L.name === 'charlesgate west') continue;
  frontage(ua, ub, v1, -1, 40, 'mixed', massSide);
}

// ---------- parks & water (grid polygons) ----------
const parks = [], water = [], bridges = [];
// comm ave mall, interrupted at cross streets
for (let i = 0; i < crossSorted.length - 1; i++) {
  const L = crossSorted[i], R = crossSorted[i + 1];
  if (L.name === 'charlesgate east' || R.name === 'charlesgate east') continue;
  let p = rect(crossAt(L, 200) + L.w / 2 + 2, 181.5, crossAt(R, 200) - R.w / 2 - 2, 218.5);
  if (L.slant) p = clipMass(p, 1); if (R.slant) p = clipMass(p, -1);
  parks.push(p);
}
parks.push(rect(-900, PARK_V, 1400, RIVER_V)); // esplanade
parks.push(rect(FENS[0], -340, FENS[1], PARK_V)); // charlesgate park strip
// muddy river channel inside the strip
const mr = []; for (let v = -340; v <= RIVER_V + 2; v += 20) mr.push([-328 + 14 * Math.sin(v / 70), v]);
water.push([...mr.map(([u, v]) => [u - 7, v]), ...mr.slice().reverse().map(([u, v]) => [u + 7, v])]);
// lagoon in the esplanade
const lag = []; for (let a = 0; a < 360; a += 12) { const r = a * Math.PI / 180; lag.push([380 + 210 * Math.cos(r), 532 + 13 * Math.sin(r) * (1 + 0.25 * Math.cos(r))]); }
water.push(lag);
// charles river
const bank = []; for (let u = -900; u <= 1400; u += 50) bank.push([u, RIVER_V + 4 * Math.sin(u / 170)]);
water.push([...bank, [1400, 1400], [-900, 1400]]);
// harvard bridge (ground strip over the river along mass ave)
bridges.push([[crossAt(CROSS[3], RIVER_V - 6) - 11, RIVER_V - 6], [crossAt(CROSS[3], 1400) - 11, 1400], [crossAt(CROSS[3], 1400) + 11, 1400], [crossAt(CROSS[3], RIVER_V - 6) + 11, RIVER_V - 6]]);
// storrow / mass ave interchange: the bridge continues across the park
bridges.push([[crossAt(CROSS[3], PARK_V) - 11, PARK_V], [crossAt(CROSS[3], RIVER_V) - 11, RIVER_V], [crossAt(CROSS[3], RIVER_V) + 11, RIVER_V], [crossAt(CROSS[3], PARK_V) + 11, PARK_V]]);

// streets bridge the charlesgate strip
for (const p of [SOUTH, ...PAR]) { if (p.kind === 'alley') continue; if (p.mall) { bridges.push(rect(FENS[0] - 1, p.v - p.w / 2, FENS[1] + 1, p.mall[0])); bridges.push(rect(FENS[0] - 1, p.mall[1], FENS[1] + 1, p.v + p.w / 2)); } else bridges.push(rect(FENS[0] - 1, p.v - p.w / 2, FENS[1] + 1, p.v + p.w / 2)); }
const pathOf = polys => polys.map(p => 'M' + p.map(([u, v]) => { const [x, y] = toW(u, v); return f1(x) + ' ' + f1(y); }).join('L') + 'Z').join('');

// ---------- street label lines (world) ----------
const streets = [];
for (const p of [...PAR, SOUTH]) { if (p.kind === 'alley') continue; const vv = p.mall ? p.mall[1] + 6 : p.v; streets.push({ name: p.name, kind: p.kind || 'minor', a: toW(-900, vv).map(f1), b: toW(1400, vv).map(f1) }); }
for (const c of CROSS) streets.push({ name: c.name, kind: c.kind || 'minor', a: toW(crossAt(c, -340), -340).map(f1), b: toW(crossAt(c, RIVER_V - 80), RIVER_V - 80).map(f1) });
const ANG = -15.6; // screen angle of the grid's u axis
const places = [
  { name: 'back bay', at: toW(640, 470).map(f1), size: 'l', angle: ANG },
  { name: 'kenmore', at: toW(-500, 470).map(f1), size: 'l', angle: ANG },
  { name: 'charles river', at: toW(260, 690).map(f1), size: 'm', angle: ANG },
];

// ---------- sample ride (grid) ----------
const ln = (a, b, step = 4) => { const out = []; const d = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.max(1, Math.round(d / step)); for (let i = 0; i < n; i++) out.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); return out; };
const massU = v => SLANT * v;
const W = [
  [1130 - 12, 6], // berkeley & boylston, westbound on boylston, right-hand bike lane
  [790 + 6, 6],
  [790 + 6, 225], // north on dartmouth to comm ave north roadway
  [massU(225) + 22, 225], // west on comm ave
  [massU(225) + 9, 225],
  [massU(394) + 9, 394], // north on mass ave
  [massU(394) - 18, 394],
  [-760, 394], // west on beacon
];
let route = []; for (let i = 0; i < W.length - 1; i++) route.push(...ln(W[i], W[i + 1]));
route.push(W[W.length - 1]);
// smooth corners lightly
route = route.map((p, i) => { if (i === 0 || i === route.length - 1) return p; const a = route[i - 1], b = route[i + 1]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
const cum = [0]; for (let i = 1; i < route.length; i++) cum.push(cum[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]));
const total = cum[cum.length - 1];
const at = f => { const d = f * total; let i = cum.findIndex(c => c >= d); if (i <= 0) i = 1; const t = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); const a = route[i - 1], b = route[i]; return { u: a[0] + (b[0] - a[0]) * t, v: a[1] + (b[1] - a[1]) * t, hd: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
// speed (km/h): slower near intersections and corners
const corners = W.slice(1, -1);
const speed = route.map((p, i) => { let s = 21 + 3 * Math.sin(cum[i] / 90); for (const c of [...corners, ...crossSorted.map(c => [crossAt(c, p[1]), p[1]]), ...PAR.map(q => [p[0], q.v])]) { const d = Math.hypot(p[0] - c[0], p[1] - c[1]); if (d < 30) s -= (30 - d) * 0.32; } return Math.max(6, Math.round(s * 10) / 10); });
// time from speed
const tsec = [0]; for (let i = 1; i < route.length; i++) tsec.push(tsec[i - 1] + (cum[i] - cum[i - 1]) / (((speed[i] + speed[i - 1]) / 2) / 3.6));
const duration = tsec[tsec.length - 1];

// lidar obstacles: lots + parked cars + hazard vehicles
const obstacles = lotRects.slice();
const inCross = (u, v) => CROSS.some((c) => Math.abs(u - crossAt(c, v)) < c.w / 2 + 2);
const inPar = (v) => PAR.some((p) => p.kind !== 'alley' && Math.abs(v - p.v) < p.w / 2 + 2);
const tree = (u, v) => obstacles.push([u - 0.25, v - 0.25, u + 0.25, v + 0.25]);
for (const p of PAR) {
  if (p.kind === 'alley') continue;
  for (const side of [-1, 1]) {
    const curb = p.v + side * (p.w / 2 - 3), vc = curb - side * 1.05, vt = p.v + side * (p.w / 2 - 1.4);
    let u = -900; while (u < 1400) { u += rr(5.6, 7.2); if (inCross(u, vc) || inCross(u + 5, vc)) { u += 6; continue; } if (rnd() < 0.18) { u += rr(4, 9); continue; } obstacles.push([u, vc - 0.95, u + rr(4.3, 5.1), vc + 0.95]); }
    for (let t = -900; t < 1400; t += rr(8, 11)) if (!inCross(t, vt)) tree(t, vt);
  }
  if (p.mall) for (const vm of [p.mall[0] + 1.5, p.mall[1] - 1.5]) for (let t = -900; t < 1400; t += rr(7, 9)) if (!inCross(t, vm)) tree(t, vm);
}
for (const c of CROSS) {
  if (c.slant) continue;
  for (const side of [-1, 1]) {
    const uc = c.u + side * (c.w / 2 - 3 - 1.05);
    let v = -340; while (v < 470) { v += rr(5.6, 7.2); if (inPar(v) || inPar(v + 5)) { v += 6; continue; } if (rnd() < 0.2) { v += 6; continue; } obstacles.push([uc - 0.95, v, uc + 0.95, v + rr(4.3, 5.1)]); }
  }
}
const hazardVehicles = [];
function rayRect(ox, oy, dx, dy, r) {
  let t0 = -Infinity, t1 = Infinity;
  for (const [o, d, lo, hi] of [[ox, dx, r[0], r[2]], [oy, dy, r[1], r[3]]]) {
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return Infinity; continue; }
    let a = (lo - o) / d, b = (hi - o) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  return t1 >= Math.max(t0, 0) && t0 > 0.15 ? t0 : Infinity;
}
const RAYS = 120, RANGE = 12;
function scan(u, v) {
  const near = obstacles.concat(hazardVehicles).filter(r => r[0] < u + RANGE && r[2] > u - RANGE && r[1] < v + RANGE && r[3] > v - RANGE)
    .filter(r => !(u > r[0] && u < r[2] && v > r[1] && v < r[3]));
  const out = [];
  for (let i = 0; i < RAYS; i++) {
    const a = i * 2 * Math.PI / RAYS; const dx = Math.cos(a), dy = Math.sin(a);
    let best = Infinity; for (const r of near) { const t = rayRect(u, v, dx, dy, r); if (t < best) best = t; }
    out.push(best <= RANGE && rnd() > 0.08 ? Math.round(best * 10) : 0);
  }
  return out;
}

// events
const TAGS = ['pothole or surface defect', 'debris', 'vehicle in bike lane', 'door zone', 'close pass', 'blocked or missing lane', 'dangerous intersection', 'construction', 'other'];
const placeOf = (u, v) => {
  const par = PAR.filter(p => p.kind !== 'alley').reduce((a, p) => Math.abs(p.v - v) < Math.abs(a.v - v) ? p : a);
  const cr = CROSS.reduce((a, c) => Math.abs(crossAt(c, v) - u) < Math.abs(crossAt(a, v) - u) ? c : a);
  const short = s => s.replace('massachusetts ave', 'mass ave').replace('commonwealth ave', 'comm ave');
  const onCross = Math.abs(crossAt(cr, v) - u) < Math.abs(par.v - v);
  return onCross ? `${short(cr.name)} at ${short(par.name)}` : `${short(par.name)} at ${short(cr.name)}`;
};
const spec = [
  [0.07, 'alert', null], [0.16, 'alert', null], [0.235, 'alert', null], [0.243, 'confirm', 'door zone', 6],
  [0.31, 'alert', null], [0.38, 'alert', null], [0.452, 'alert', null], [0.458, 'confirm', 'vehicle in bike lane', 14],
  [0.53, 'alert', null], [0.6, 'alert', null], [0.604, 'confirm', 'pothole or surface defect', 41],
  [0.66, 'alert', null], [0.72, 'alert', null], [0.727, 'confirm', 'close pass'], [0.79, 'confirm', 'debris'],
  [0.85, 'alert', null], [0.93, 'alert', null],
];
const events = spec.map(([f, kind, tag, count], i) => {
  const p = at(f);
  if (tag === 'vehicle in bike lane') hazardVehicles.push([p.u - 12, p.v - 1.2, p.u - 4, p.v + 1.3]);
  if (kind === 'alert') { // something close: put a passing car beside the rider so the scan shows it
    const s = Math.sin(p.hd), c = Math.cos(p.hd), side = i % 2 ? 1 : -1, lat = rr(1.0, 1.9);
    const cxu = p.u - s * side * lat * 1.6 + c * rr(1, 4), cxv = p.v + c * side * lat * 1.6 + s * rr(1, 4);
    hazardVehicles.push([cxu - 1.4, cxv - 1.4, cxu + 1.4, cxv + 1.4]);
  }
  return { f, kind, tag, count, p };
});
const idx = f => { const d = f * total; let i = cum.findIndex(c => c >= d); return i < 0 ? cum.length - 1 : i; };
const sweepCount = 101;
const scans = []; for (let k = 0; k < sweepCount; k++) { const p = at(k / (sweepCount - 1)); scans.push(scan(p.u, p.v)); }
const deg = r => ((r * 180 / Math.PI) % 360 + 360) % 360;
const evOut = events.map((e, i) => {
  const s = scan(e.p.u, e.p.v);
  let best = 0; for (let k = 1; k < RAYS; k++) if (s[k] && (!s[best] || s[k] < s[best])) best = k;
  const brgGrid = best * 360 / RAYS, rel = ((brgGrid - deg(e.p.hd)) + 540) % 360 - 180; // + = left of heading (ccw)
  const ii = idx(e.f);
  const [x, y] = toW(e.p.u, e.p.v);
  return {
    id: 'e' + (i + 1), kind: e.kind, at: Math.round(e.f * 1e4) / 1e4, t: Math.round(tsec[ii]),
    x: f1(x), y: f1(y), place: placeOf(e.p.u, e.p.v), tag: e.tag || null,
    shared: e.count ? { count: e.count, tag: e.tag } : null,
    readout: { speed: speed[ii], closest: s[best] / 10, bearing: Math.round(Math.abs(rel)) + '° ' + (rel > 0 ? 'left' : 'right'), jolt: Math.round(rr(0.2, e.tag === 'pothole or surface defect' ? 2.4 : 0.9) * 100) / 100 },
    scan: s,
  };
});
const routeW = route.map(([u, v]) => toW(u, v).map(f1));
const ride = {
  id: 'r-2026-11-06-am', date: 'nov 6, 2026', start: '07:42', label: 'back bay to kenmore',
  distanceKm: Math.round(total / 100) / 10, durationS: Math.round(duration),
  route: routeW, cum: cum.map(c => Math.round(c)), speed, t: tsec.map(Math.round),
  events: evOut, scans, rays: RAYS, range: RANGE, gridAngle: 15.6,
};
const city = {
  view: [0, 0, VW, VH], unit: 'm', gridAngle: 15.6, schematic: true,
  buildings: pathOf(lots), parks: pathOf(parks), water: pathOf(water), bridges: pathOf(bridges),
  streets, places,
};
const out = `// generated by gen-city.mjs: schematic back bay plate + sample ride\nexport const CITY = ${JSON.stringify(city)};\nexport const RIDE = ${JSON.stringify(ride)};\n`;
fs.writeFileSync(new URL('./src/sample.js', import.meta.url), out);
console.log('lots', lots.length, 'bytes', out.length, 'route m', Math.round(total), 'dur s', Math.round(duration));
console.log(evOut.map(e => `${e.id} ${e.kind} ${e.place} ${e.tag || ''} ${e.readout.closest}m ${e.readout.bearing}`).join('\n'));
