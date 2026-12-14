/* what a ride hands the rider to send (the palantir version's "report from this ride"): of
   everything the unit noticed, the few places worth a report, each with how sure the
   reading is and the reason in one line. built only from the photo-checked readings
   (reading.ts): moments getting on and off the bike, and moments the sensors name no cause
   for, are never suggested. the rider's own flag always comes first. */

import type { City, Ride } from '../data/types';
import { momentsOf, placesOf, type Moment } from '../mobile/moments';
import { stillFor } from '../mobile/store';
import { plateToLatLon } from '../mobile/geo';

export type Sure = 'high' | 'medium' | 'low';

export interface Suggestion {
  id: string;
  m: Moment;
  kind: string;
  place: string;
  sure: Sure;
  /** the reading's own line: why it is suggested */
  why: string;
  still: string | null;
  /** how many moments of this kind it stands for */
  members: number;
  lat?: number;
  lon?: number;
}

const SURE: Record<string, Sure> = { clear: 'high', likely: 'medium', unsure: 'low' };
const RANK: Record<Sure, number> = { high: 0, medium: 1, low: 2 };

/** a moment that may be suggested: named, counted, not the edges of the ride */
export const counts = (m: Moment) => !!m.kind && m.kind !== 'other' && !m.blank && !/not counted/.test(m.read.headline);

/** the place as a rider says it: the street they were riding on first, then the street they
 *  were crossing or passing ("green street at putnam avenue" ridden down putnam avenue is
 *  "putnam avenue at green street"). the importer names the two nearest streets in either
 *  order; the city groups reports by the first name, so it has to be the ridden one */
export function ridingPlace(ride: Ride, city: City | null, e: { t: number; x: number; y: number; place: string }): string {
  if (!city?.streets?.length || !ride.route?.length) return e.place;
  // the way the rider was going: the route three seconds either side
  const i = ride.t.findIndex((t) => t >= e.t);
  const k = i < 0 ? ride.t.length - 1 : i;
  const a = ride.route[Math.max(0, k - 3)];
  const b = ride.route[Math.min(ride.route.length - 1, k + 3)];
  const hx = b[0] - a[0];
  const hy = b[1] - a[1];
  const hl = Math.hypot(hx, hy);
  if (hl < 4) return e.place;
  const along = city.streets
    .map((st) => {
      const dx = st.b[0] - st.a[0];
      const dy = st.b[1] - st.a[1];
      const L = Math.hypot(dx, dy) || 1;
      const t = Math.max(0, Math.min(1, ((e.x - st.a[0]) * dx + (e.y - st.a[1]) * dy) / (L * L)));
      const d = Math.hypot(st.a[0] + t * dx - e.x, st.a[1] + t * dy - e.y);
      const cos = Math.abs((dx * hx + dy * hy) / (L * hl));
      return { name: st.name, d, cos };
    })
    .filter((x) => x.d < 30 && x.cos > 0.85)
    .sort((p, q) => p.d - q.d)[0];
  if (!along) return e.place;
  const names = e.place.split(' at ').map((x) => x.trim());
  if (names[0] === along.name) return e.place;
  if (names.includes(along.name)) return `${along.name} at ${names.find((n) => n !== along.name)}`;
  return e.place;
}

export function suggestionsOf(ride: Ride, city: City | null, max = 5): Suggestion[] {
  const ms = momentsOf(ride);
  const kinds = [...new Set(ms.filter(counts).map((m) => m.kind as string))];
  const out: Suggestion[] = [];
  kinds.forEach((kind) => {
    placesOf(ms.filter(counts), kind).forEach((p) => {
      const m = p.lead;
      // the rider's own flag is as sure as it gets: they pressed the button
      const sure: Sure = m.flag ? 'high' : SURE[m.read.sure] || 'low';
      const ll = city?.geo ? plateToLatLon(city, m.e.x, m.e.y) : null;
      out.push({
        id: m.e.id,
        m,
        kind,
        place: ridingPlace(ride, city, m.e),
        sure,
        why: m.flag ? `your flag: ${m.read.headline}` : m.read.headline,
        still: stillFor(ride, m.e),
        members: p.members.length,
        lat: ll ? ll[0] : undefined,
        lon: ll ? ll[1] : undefined,
      });
    });
  });
  // a place said twice (two kinds read at one corner) keeps the surer one
  const seen = new Map<string, Suggestion>();
  out
    .sort((a, b) => Number(b.m.flag) - Number(a.m.flag) || RANK[a.sure] - RANK[b.sure] || (a.m.near ?? 9) - (b.m.near ?? 9) || b.members - a.members)
    .forEach((s) => {
      const k = `${s.kind}|${s.place}`;
      if (!seen.has(k)) seen.set(k, s);
    });
  // only places with a frame go to the city as suggestions: a report a planner cannot see
  const withPhoto = [...seen.values()].filter((s) => s.still || s.m.flag);
  return withPhoto.slice(0, max).sort((a, b) => Number(b.m.flag) - Number(a.m.flag) || RANK[a.sure] - RANK[b.sure] || a.m.e.t - b.m.e.t);
}

/** "2 high, 2 medium, 1 low" */
export function sureLine(list: Suggestion[]): string {
  const n = (s: Sure) => list.filter((x) => x.sure === s).length;
  return (['high', 'medium', 'low'] as Sure[])
    .filter((s) => n(s))
    .map((s) => `${n(s)} ${s}`)
    .join(', ');
}
