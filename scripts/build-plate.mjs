#!/usr/bin/env node
// builds a real figure-ground plate from openstreetmap via overpass.
// usage: node scripts/build-plate.mjs <name> <south> <west> <north> <east>
// example: node scripts/build-plate.mjs backbay 42.343 -71.105 42.358 -71.068
// writes public/plates/<name>.json in the City shape (docs/data-contract.md, src/data/types.ts):
// local metres, y down, north up, equirectangular about the bbox centre, simplified and rounded to 0.1 m.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [name, ...nums] = process.argv.slice(2);
if (!name || nums.length !== 4) {
  console.log('usage: node scripts/build-plate.mjs <name> <south> <west> <north> <east>');
  process.exit(1);
}
const [S, W, N, E] = nums.map(Number);

const lat0 = (S + N) / 2;
const mPerLat = 110540;
const mPerLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
const px = (lon) => (lon - W) * mPerLon;
const py = (lat) => (N - lat) * mPerLat;
const f1 = (n) => Math.round(n * 10) / 10;

const MAJOR = /^(motorway|trunk|primary|secondary)$/;
const STREET = /^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian)$/;

const query = `[out:json][timeout:120];
(
  way["building"](${S},${W},${N},${E});
  relation["building"](${S},${W},${N},${E});
  way["natural"="water"](${S},${W},${N},${E});
  relation["natural"="water"](${S},${W},${N},${E});
  way["waterway"="riverbank"](${S},${W},${N},${E});
  way["leisure"~"^(park|garden|common|pitch)$"](${S},${W},${N},${E});
  relation["leisure"~"^(park|garden|common)$"](${S},${W},${N},${E});
  way["man_made"="bridge"](${S},${W},${N},${E});
  way["highway"]["name"](${S},${W},${N},${E});
  node["place"~"^(neighbourhood|suburb|quarter)$"](${S},${W},${N},${E});
);
out body geom(${S},${W},${N},${E});`;

const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function fetchOsm() {
  let wait = 5000;
  for (let attempt = 0; attempt < 6; attempt++) {
    const url = ENDPOINTS[attempt % ENDPOINTS.length];
    console.log(`fetching overpass data for ${name} (${S},${W}) to (${N},${E}) from ${new URL(url).host} ...`);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'co-look-studio/0.1 (harvard gsd mde studio project)' },
        body: 'data=' + encodeURIComponent(query),
        signal: AbortSignal.timeout(150000),
      });
      if (res.ok) return await res.json();
      console.log(`  ${res.status}; retrying in ${wait / 1000}s`);
    } catch (e) {
      console.log(`  ${e.message}; retrying in ${wait / 1000}s`);
    }
    await sleep(wait);
    wait *= 2;
  }
  console.error('overpass unavailable after retries');
  process.exit(1);
}
const osm = await fetchOsm();
console.log(`${osm.elements.length} elements`);

// douglas-peucker in metres
function simplify(pts, eps) {
  if (pts.length < 3) return pts;
  const keep = new Array(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const dx = bx - ax;
    const dy = by - ay;
    const L2 = dx * dx + dy * dy || 1;
    let mi = -1;
    let md = eps * eps;
    for (let i = a + 1; i < b; i++) {
      const t = Math.max(0, Math.min(1, ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / L2));
      const ex = ax + t * dx - pts[i][0];
      const ey = ay + t * dy - pts[i][1];
      const d = ex * ex + ey * ey;
      if (d > md) {
        md = d;
        mi = i;
      }
    }
    if (mi >= 0) {
      keep[mi] = true;
      stack.push([a, mi], [mi, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

// overpass marks clipped-away vertices as null in out geom(bbox)
const coords = (geom) => (geom || []).filter((g) => g && g.lon != null).map((g) => [px(g.lon), py(g.lat)]);

const ring = (geom, eps) => {
  let pts = coords(geom);
  pts = simplify(pts, eps);
  if (pts.length < 3) return '';
  return 'M' + pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L') + 'Z';
};

const paths = { buildings: [], parks: [], water: [], bridges: [] };
const streetWays = new Map(); // name -> { kind, pts: [[x,y],...] }
const places = [];

const bucketFor = (tags) => {
  if (!tags) return null;
  if (tags.building) return 'buildings';
  if (tags.natural === 'water' || tags.waterway === 'riverbank') return 'water';
  if (/^(park|garden|common|pitch)$/.test(tags.leisure || '')) return 'parks';
  if (tags.man_made === 'bridge') return 'bridges';
  return null;
};

for (const el of osm.elements) {
  if (el.type === 'node' && el.tags && el.tags.place && el.tags.name) {
    places.push({ name: el.tags.name.toLowerCase(), at: [f1(px(el.lon)), f1(py(el.lat))] });
    continue;
  }
  if (el.type === 'way' && el.tags && el.tags.highway && el.tags.name && el.geometry) {
    if (!STREET.test(el.tags.highway)) continue;
    const nm = el.tags.name.toLowerCase();
    const cur = streetWays.get(nm) || { kind: MAJOR.test(el.tags.highway) ? 'major' : 'minor', pts: [] };
    if (MAJOR.test(el.tags.highway)) cur.kind = 'major';
    for (const p of coords(el.geometry)) cur.pts.push(p);
    streetWays.set(nm, cur);
    continue;
  }
  const bucket = bucketFor(el.tags);
  if (!bucket) continue;
  const eps = bucket === 'buildings' ? 0.5 : 1.0;
  if (el.type === 'way' && el.geometry) {
    const d = ring(el.geometry, eps);
    if (d) paths[bucket].push(d);
  } else if (el.type === 'relation' && el.members) {
    for (const m of el.members) {
      if (m.role !== 'outer' || !m.geometry) continue;
      const d = ring(m.geometry, eps);
      if (d) paths[bucket].push(d);
    }
  }
}

// one straight a -> b segment per named street (the farthest pair of its points), for label placement
const streets = [];
for (const [nm, st] of streetWays) {
  let a = st.pts[0];
  let b = st.pts[0];
  let best = -1;
  // farthest pair, sampled to keep it cheap
  const step = Math.max(1, Math.floor(st.pts.length / 200));
  for (let i = 0; i < st.pts.length; i += step)
    for (let j = i + step; j < st.pts.length; j += step) {
      const dx = st.pts[i][0] - st.pts[j][0];
      const dy = st.pts[i][1] - st.pts[j][1];
      const d = dx * dx + dy * dy;
      if (d > best) {
        best = d;
        a = st.pts[i];
        b = st.pts[j];
      }
    }
  if (best < 60 * 60) continue; // too short to label
  streets.push({ name: nm, kind: st.kind, a: [f1(a[0]), f1(a[1])], b: [f1(b[0]), f1(b[1])] });
}

const city = {
  view: [0, 0, f1((E - W) * mPerLon), f1((N - S) * mPerLat)],
  unit: 'm',
  gridAngle: 0,
  schematic: false,
  attribution: 'data © openstreetmap contributors',
  geo: { south: S, west: W, north: N, east: E },
  buildings: paths.buildings.join(''),
  parks: paths.parks.join(''),
  water: paths.water.join(''),
  bridges: paths.bridges.join(''),
  streets,
  places,
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public', 'plates');
fs.mkdirSync(out, { recursive: true });
const file = path.join(out, `${name}.json`);
fs.writeFileSync(file, JSON.stringify(city));
const kb = Math.round(fs.statSync(file).size / 1024);
console.log(`wrote ${file} (${kb} kb): ${paths.buildings.length} buildings, ${paths.water.length} water, ${paths.parks.length} parks, ${paths.bridges.length} bridges, ${streets.length} streets, ${places.length} places`);
