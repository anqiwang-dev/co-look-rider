import { familyOf } from './families';
import { SHORT } from './HazardPicker';
import { dateValue, photoOf, today, type MyHazard } from './store';
import { reporterOf } from './people';

/* how the city's dashboard reads reports (anqi's call, nov 30): three desks, by who acts on
   them, an ai reading of each report's photo, a rider's stand-in name, and the week's
   recommendations. the ai readings of the samples are made up the same way every time from
   the report's id and kind, and say sample; a report from a real ride carries what the
   unit itself read. */

export type Desk = 'surface' | 'way' | 'design';

export const DESKS: { id: Desk; name: string; who: string; tags: string[] }[] = [
  { id: 'surface', name: 'the surface', who: 'potholes, broken pavement and debris · maintenance crews', tags: ['pothole or surface defect', 'debris'] },
  { id: 'way', name: 'in the way', who: 'cars, bins and works on the bike lane · enforcement, sanitation, permits', tags: ['vehicle in bike lane', 'blocked or missing lane', 'construction', 'other'] },
  { id: 'design', name: 'street design', who: 'where the street itself puts riders at risk · planning', tags: ['door zone', 'close pass', 'dangerous intersection'] },
];

export const deskOf = (tag: string): Desk => DESKS.find((d) => d.tags.includes(tag))?.id || 'way';

/** the dot colour on the dashboard's map: the desk, and within street design the family */
export const dotFam = (tag: string): string => (deskOf(tag) === 'surface' ? 'surface' : deskOf(tag) === 'way' ? 'blocked' : familyOf(tag));

const hashOf = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
};

/** the rider who pushed it, by the name they chose (anqi's call, nov 30); "a rider" when
 *  they keep their name off */
export function riderOf(h: MyHazard): string {
  const r = reporterOf(h);
  return r.you ? `${r.handle} · this phone` : r.handle;
}

export interface Reading {
  /** what the model calls it, short */
  kind: string;
  /** what it saw, one line */
  line: string;
  /** how sure, percent */
  sure: number;
  /** made up for a sample */
  sample: boolean;
  /** no photo to read */
  none?: boolean;
}

/** the ai reading of a report's photo. a report from a real ride carries what the unit
 *  itself read; a sample report is read from the real frame taken near it (frames.ts, each
 *  looked at by hand), and where there is none, there is nothing to read: no made-up
 *  description of a photo that does not exist (dec 13) */
export function readReport(h: MyHazard): Reading {
  const r = hashOf(h.id);
  const sure = 72 + (r % 24);
  const kind = SHORT[h.tag] || h.tag;
  if (h.reading && h.source !== 'fixture') return { kind, line: h.reading, sure, sample: false };
  const ph = photoOf(h);
  if (ph.line) return { kind, line: `${ph.line}. the unit's photo from ${ph.near} m away, ${ph.on}`, sure, sample: true };
  return { kind, line: 'no photo from here yet, so nothing for the model to read', sure: 0, sample: true, none: true };
}

/** days since a "nov 27" label */
export const ageOf = (label: string) => Math.max(0, dateValue(today()) - dateValue(label));

export function ago(label: string): string {
  const d = ageOf(label);
  return d === 0 ? 'today' : d === 1 ? 'yesterday' : d < 7 ? `${d} days ago` : label;
}

/* ---------------- street design: reports gathered by the place they name ---------------- */

/** what kind of place a report names, for the words about it: "relook at this street" */
export function placeKind(place: string): 'intersection' | 'bridge' | 'street' {
  if (place.includes(' at ')) return 'intersection';
  if (/\bbridge$/.test(place)) return 'bridge';
  return 'street';
}

export interface Place {
  place: string;
  ids: string[];
  n: number;
  riders: number;
  week: number;
  kinds: [string, number][];
  /** what the dashboard suggests */
  call: 'relook' | 'watch';
  why: string;
}

/** design reports by intersection, the busiest first; many riders at one place means look
 *  at the place again, not at each report */
export function designPlaces(list: MyHazard[]): Place[] {
  const m = new Map<string, MyHazard[]>();
  list.forEach((h) => {
    if (deskOf(h.tag) !== 'design') return;
    m.set(h.place, [...(m.get(h.place) || []), h]);
  });
  return [...m.entries()]
    .map(([place, hs]) => {
      const kinds = new Map<string, number>();
      hs.forEach((h) => kinds.set(h.tag, (kinds.get(h.tag) || 0) + 1));
      const riders = hs.reduce((a, h) => a + h.confirmations, 0);
      const week = hs.filter((h) => ageOf(h.sentOn || h.date) < 7).length;
      const ks = [...kinds.entries()].sort((a, b) => b[1] - a[1]);
      const relook = hs.length >= 5 || riders >= 20;
      const top = ks.map(([t, n]) => `${n} ${SHORT[t] || t}`).join(', ');
      return {
        place,
        ids: hs.map((h) => h.id),
        n: hs.length,
        riders,
        week,
        kinds: ks,
        call: relook ? ('relook' as const) : ('watch' as const),
        why: relook
          ? `${riders} rider confirmations, ${hs.length} reports (${top}). the street itself is the problem here: relook at this ${placeKind(place)}.`
          : `${riders} rider confirmations, ${hs.length} reports (${top}).`,
      };
    })
    .sort((a, b) => b.riders - a.riders);
}

/* ---------------- what to look at this week ---------------- */

export interface Pick {
  id: string;
  desk: Desk;
  why: string;
  /** a street design pick is a place, not one report */
  place?: Place;
}

/** the recommendations: on each desk, what most riders reported and nobody at the city has
 *  opened or marked seen yet, and the places that need a second look. the list comes in
 *  already cut to the time range and to cambridge; places already sent to planning are left
 *  out (they show as sent on the street design tab) */
export function weekPicks(list: (MyHazard & { seenOn?: string; opened?: boolean })[], sentToPlanning: Set<string> = new Set()): Pick[] {
  const open = list.filter((h) => !['resolved', 'closed without action'].includes(h.status));
  const untouched = (h: MyHazard & { seenOn?: string; opened?: boolean }) => !h.seenOn && !h.opened;
  const fresh = (h: MyHazard & { seenOn?: string; opened?: boolean }) => (untouched(h) ? 1 : 0) * 100 + h.confirmations * 3 - ageOf(h.sentOn || h.date);
  const out: Pick[] = [];
  (['surface', 'way'] as Desk[]).forEach((desk) => {
    open
      .filter((h) => deskOf(h.tag) === desk)
      .sort((a, b) => fresh(b) - fresh(a))
      .slice(0, 2)
      .forEach((h) => out.push({ id: h.id, desk, why: `${h.confirmations} ${h.confirmations === 1 ? 'rider' : 'riders'}${untouched(h) ? ', not opened yet' : ''}` }));
  });
  designPlaces(open)
    .filter((p) => p.call === 'relook' && !sentToPlanning.has(p.place))
    .slice(0, 2)
    .forEach((p) => out.push({ id: p.ids[0], desk: 'design', why: `${p.riders} rider confirmations across ${p.n} reports`, place: p }));
  return out;
}

/* ---------------- cambridge only ---------------- */

/* the city of cambridge's own boundary (cambridgegis_data, Boundary/City_Boundary, the file
   scripts/build-area.py reads), simplified to 5 m: 144 corners, each as 1e-5 degree steps
   north of 42.35 and east of -71.17. the dashboard is cambridge's, so a report past the
   city line (boston streets across the river, somerville) is left out of its figures,
   lists and recommendations, or shown labelled "outside cambridge". never drawn. */
const LINE =
  '5159,3870 4361,4567 4224,4715 4371,4905 4289,4957 4164,5068 4085,5163 3956,5294 3907,5202 3837,5256 3801,5183 3676,5308 3505,5451 3177,5832 3169,5931 2938,6216 2912,6156 2435,6677 2445,7248 2427,7626 2396,8021 2306,8394 2405,8458 2346,8505 2331,8559 2341,8759 2356,8800 2380,8832 2415,8957 2383,9009 2415,9068 2416,9107 2362,9198 2356,9233 2362,9310 2399,9382 2402,9400 2376,9442 2289,9510 2257,9552 2257,9610 2323,9733 2257,9761 2163,10344 1907,10596 1895,10042 1375,9563 1190,9515 1167,9490 947,9331 864,9221 799,9191 472,8024 339,7264 314,7080 296,6919 257,6243 253,6026 299,5687 350,5576 440,5417 482,5373 589,5302 632,5293 739,5307 815,5331 942,5345 1306,5306 1661,5295 1751,5262 1834,5193 1861,5138 1881,5028 1868,4860 1870,4776 1879,4726 1923,4606 1978,4541 2245,4339 2367,4158 2393,4072 2392,3907 2380,3838 2343,3758 2276,3693 2218,3680 2194,3687 2063,3806 1981,3823 1945,3819 1904,3775 1798,3615 1724,3455 1683,3388 1462,3131 1432,3053 1417,2949 1423,2902 1476,2743 1483,2703 1479,2640 1639,2567 1658,2682 1688,2752 1923,2903 2011,2947 2072,2962 2162,2980 2357,2996 2405,2605 2525,2634 2500,2300 2456,2031 2479,1866 2506,1562 3064,1373 3022,1493 3034,1498 3092,1470 3119,1481 3148,1443 3168,1351 3207,1242 3220,1244 3234,1220 3280,1202 3646,960 3674,1151 3698,1197 3751,1233 4015,1299 4459,1157 4574,1350 5106,1790 4727,2668 4774,2685 4965,2936 5012,3053 5020,3218 5078,3324 5155,3433 5274,3543 5367,3588 5376,3603';
const CAMBRIDGE: [number, number][] = LINE.split(' ').map((p) => {
  const [a, b] = p.split(',').map(Number);
  return [42.35 + a / 1e5, -71.17 + b / 1e5];
});

/** true when the point lies inside the city of cambridge */
export function inCambridge(lat: number, lon: number): boolean {
  let inside = false;
  for (let i = 0, j = CAMBRIDGE.length - 1; i < CAMBRIDGE.length; j = i++) {
    const [ya, xa] = CAMBRIDGE[i];
    const [yb, xb] = CAMBRIDGE[j];
    if (ya > lat !== yb > lat && lon < ((xb - xa) * (lat - ya)) / (yb - ya) + xa) inside = !inside;
  }
  return inside;
}

/** the boundary's corners as [lat, lon], for testing a point already on a plate */
export const cambridgeLine = (): [number, number][] => CAMBRIDGE;

/** point in polygon on any flat frame */
export function inside(pt: [number, number], poly: [number, number][]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xa, ya] = poly[i];
    const [xb, yb] = poly[j];
    if (ya > pt[1] !== yb > pt[1] && pt[0] < ((xb - xa) * (pt[1] - ya)) / (yb - ya) + xa) hit = !hit;
  }
  return hit;
}

/* ---------------- finding a street ---------------- */

/* planners type the way streets are signed ("mass ave", "memorial dr", "river st"); the
   reports write names in full. each word typed must start a word of the report, after the
   common short forms are written out */
const SHORT_FORMS: Record<string, string> = {
  mass: 'massachusetts',
  comm: 'commonwealth',
  ave: 'avenue',
  av: 'avenue',
  st: 'street',
  rd: 'road',
  dr: 'drive',
  mem: 'memorial',
  mt: 'mount',
  sq: 'square',
  pl: 'place',
  pkwy: 'parkway',
  blvd: 'boulevard',
  hwy: 'highway',
  ln: 'lane',
  ct: 'court',
  ter: 'terrace',
  br: 'bridge',
  tpke: 'turnpike',
  pike: 'turnpike',
  '&': 'at',
  and: 'at',
};

/** does a search find this text: every word typed starts one of its words */
export function finds(query: string, text: string): boolean {
  const q = query.toLowerCase().replace(/[.,]/g, ' ').split(/\s+/).filter(Boolean);
  if (!q.length) return true;
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return q.every((w) => {
    const full = SHORT_FORMS[w];
    return words.some((x) => x.startsWith(w) || (full != null && x.startsWith(full)));
  });
}
