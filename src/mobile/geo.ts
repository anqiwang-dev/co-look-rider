/* places on the flat plates. every plate is in its own local metres (x east, y south from
   its north-west corner, scripts/build-plate.mjs) and carries its lat and lon box, so a
   point moves between metres, latitude and longitude, and the names of the streets it
   sits between. */
import type { City, CityStreet } from '../data/types';

const M_PER_LAT = 110540;
const plateMPerLon = (g: NonNullable<City['geo']>) => 111320 * Math.cos((((g.south + g.north) / 2) * Math.PI) / 180);

/** plate metres to latitude, longitude (inverse of parseRide's projectToPlate) */
export function plateToLatLon(city: City, x: number, y: number): [number, number] {
  const g = city.geo!;
  return [g.north - y / M_PER_LAT, g.west + x / plateMPerLon(g)];
}

/** a lat and lon onto a plate, in plate metres (the inverse of plateToLatLon) */
export function latLonToPlate(city: City, lat: number, lon: number): [number, number] {
  const g = city.geo!;
  return [(lon - g.west) * plateMPerLon(g), (g.north - lat) * M_PER_LAT];
}

/** true when the lat and lon fall inside the plate's box */
export function onPlate(city: City, lat: number, lon: number): boolean {
  const g = city.geo;
  return !!g && lat >= g.south && lat <= g.north && lon >= g.west && lon <= g.east;
}

/* ---------------- places to points ---------------- */

const ABBR: [RegExp, string][] = [
  [/\bmass ave\b/g, 'massachusetts avenue'],
  [/\bcomm ave\b/g, 'commonwealth avenue'],
  [/\bst\b/g, 'street'],
  [/\bave\b/g, 'avenue'],
  [/\brd\b/g, 'road'],
  [/\bsq\b/g, 'square'],
  [/\bpl\b/g, 'place'],
];

function norm(s: string): string {
  let out = s.toLowerCase().trim();
  for (const [re, full] of ABBR) out = out.replace(re, full);
  return out.replace(/\s+/g, ' ');
}

function closest(p: CityStreet, q: CityStreet): { d: number; at: [number, number] } {
  // closest approach of two segments, sampled finely enough for a street grid
  let best = { d: Infinity, at: [0, 0] as [number, number] };
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const ax = p.a[0] + (p.b[0] - p.a[0]) * t;
    const ay = p.a[1] + (p.b[1] - p.a[1]) * t;
    const dx = q.b[0] - q.a[0];
    const dy = q.b[1] - q.a[1];
    const L2 = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((ax - q.a[0]) * dx + (ay - q.a[1]) * dy) / L2));
    const bx = q.a[0] + dx * u;
    const by = q.a[1] + dy * u;
    const d = Math.hypot(ax - bx, ay - by);
    if (d < best.d) best = { d, at: [(ax + bx) / 2, (ay + by) / 2] };
  }
  return best;
}

/** "boylston st at hereford st" on a plate's named streets, in plate metres; null if the
 *  two streets are not on this plate or do not meet */
export function intersectionOn(city: City, place: string): [number, number] | null {
  const parts = place.split(',')[0].split(' at ').map(norm);
  if (parts.length < 2) return null;
  // both sides go through norm: the drawn back bay plate names its streets short
  // ("boylston st"), the plates built from openstreetmap name them in full
  const a = city.streets.filter((s) => norm(s.name) === parts[0]);
  const b = city.streets.filter((s) => norm(s.name) === parts[1]);
  let best: { d: number; at: [number, number] } | null = null;
  for (const p of a) for (const q of b) {
    const c = closest(p, q);
    if (!best || c.d < best.d) best = c;
  }
  return best && best.d < 80 ? best.at : null;
}

/** "near 42.35012, -71.08123", as the report form writes a phone location */
export function nearLatLon(place: string): [number, number] | null {
  const m = place.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/** the two nearest named streets to a plate point: "putnam avenue at magee street", or
 *  the one street when no other is near */
export function streetsNearPlate(city: City, x: number, y: number): string | null {
  const near = city.streets
    .map((s) => {
      const dx = s.b[0] - s.a[0];
      const dy = s.b[1] - s.a[1];
      const L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (y - s.a[1]) * dy) / L2));
      return { name: s.name, d: Math.hypot(s.a[0] + t * dx - x, s.a[1] + t * dy - y) };
    })
    .sort((a, b) => a.d - b.d);
  const first = near[0];
  if (!first || first.d > 150) return null;
  const second = near.find((s) => s.name !== first.name);
  return second && second.d < 120 ? `${first.name} at ${second.name}` : first.name;
}

/** where a hazard goes on a plate: its own lat and lon when it has them, else the corner
 *  its place names; null when it is not on this plate */
export function hazardOn(city: City, h: { place: string; lat?: number; lon?: number }): [number, number] | null {
  if (h.lat != null && h.lon != null) return onPlate(city, h.lat, h.lon) ? latLonToPlate(city, h.lat, h.lon) : null;
  const ll = nearLatLon(h.place);
  if (ll) return onPlate(city, ll[0], ll[1]) ? latLonToPlate(city, ll[0], ll[1]) : null;
  return intersectionOn(city, h.place.replace(/^near /, ''));
}

/** opens google maps (the app on a phone) at a point */
export function googleMapsUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lon.toFixed(6)}`;
}
