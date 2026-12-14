import { SHORT } from './HazardPicker';
import { DESKS, deskOf, type Desk } from './cityRead';

/* "what to look into" (anqi, dec 13: "besides how many people reported and how you look
   into the reports, add a version where ai analyses the similarities and gives
   suggestions: what you should look into now"). no language model runs in this prototype:
   these are plain rules, run in the browser over the reports the dashboard holds, and
   every line they write is counted from the reports behind it.

   what the rules look for, after 311 practice (notes in the city walk):
   - clusters: the same kind along one stretch of one street, across many riders. a
     stretch is the reports within STRETCH_M of each other on the street they name (the
     part before " at "), so "putnam avenue at magee street" and "putnam avenue at
     kinnaird street" can be one stretch; named by the cross streets at either end.
   - together: two kinds on one stretch that point at the street itself, not upkeep: door
     zones with close passes (the lane beside parked cars), cars in the lane with close
     passes (riders pushed out into traffic).
   - repeats: a kind pushed again near a report the city marked fixed.
   - rising: one kind on one street this week, against the three weeks before, and against
     how much every push rose across the city in the same weeks.
   - stale: open the longest with many riders behind them, and nobody backing or working
     on them yet.
   - time: only where reports carry an hour of the day. the sample carries a day, not a
     time, so nothing is claimed about time.
   cambridge only: the page hands in only reports inside the city line. */

export type Step = 'new' | 'opened' | 'seen' | 'backed' | 'working' | 'fixed' | 'closed';

/** a report as the analysis reads it: the page maps its rows to this */
export interface AiReport {
  id: string;
  tag: string;
  place: string;
  /** days since it was pushed (0: today) */
  age: number;
  /** rider confirmations */
  riders: number;
  /** where it stands, in the shared words */
  step: Step;
  lat?: number;
  lon?: number;
  /** days since the city marked it fixed, when the dashboard dated that */
  fixedAge?: number;
  /** the hour of the day it was seen (0 to 23), when the data has one */
  hour?: number;
}

export type FindingKind = 'together' | 'cluster' | 'repeat' | 'rising' | 'stale' | 'time';
/** what the one action on a suggestion does */
export type AiAct = 'planning' | 'assign' | 'back' | 'seen';

export interface Finding {
  /** stable for the same reports on the same day: it goes in the address */
  key: string;
  kind: FindingKind;
  desk: Desk;
  tags: string[];
  /** the street, or the stretch of it */
  where: string;
  /** the reports behind it, most riders first */
  ids: string[];
  /** a report marked fixed that these came back after (repeats) */
  fixedId?: string;
  n: number;
  riders: number;
  /** the suggestion, one line */
  say: string;
  /** why: the similarity it found, with the numbers */
  why: string;
  /** the rule that found it, in a few words */
  rule: string;
  act: AiAct;
  /** who it is assigned to, from the desks' own names (act "assign") */
  team?: string;
  score: number;
}

/* ---------------- words ---------------- */

const KINDS: Record<string, [string, string]> = {
  'pothole or surface defect': ['pothole', 'potholes'],
  debris: ['debris report', 'debris reports'],
  'vehicle in bike lane': ['car in the bike lane', 'cars in the bike lane'],
  'door zone': ['door zone', 'door zones'],
  'close pass': ['close pass', 'close passes'],
  'blocked or missing lane': ['blocked lane', 'blocked lanes'],
  'dangerous intersection': ['dangerous intersection report', 'dangerous intersection reports'],
  construction: ['construction report', 'construction reports'],
  other: ['other report', 'other reports'],
};
/** "3 close passes", "1 pothole" */
export const kindN = (tag: string, n: number) => `${n.toLocaleString('en-US')} ${(KINDS[tag] || [SHORT[tag] || tag, `${SHORT[tag] || tag} reports`])[n === 1 ? 0 : 1]}`;
const kindsWord = (tag: string) => (KINDS[tag] || ['', `${SHORT[tag] || tag} reports`])[1];
const num = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, one: string, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
/** one decimal, without a trailing .0 */
const dec = (n: number) => (Math.round(n * 10) / 10).toString();

/** who acts on a kind: the teams the desks already name, nobody else */
export function teamOf(tag: string): string | undefined {
  if (deskOf(tag) === 'design') return 'planning';
  if (tag === 'pothole or surface defect' || tag === 'debris') return 'maintenance crews';
  if (tag === 'vehicle in bike lane') return 'enforcement';
  if (tag === 'blocked or missing lane' || tag === 'construction') return 'permits';
  return undefined;
}
// every team named here is one the desks name
const NAMED = new Set(DESKS.flatMap((d) => d.who.split(' · ')[1].split(', ')));

/* ---------------- places along a street ---------------- */

/** the street a report is on: "putnam avenue at magee street" is on putnam avenue */
export const streetOf = (place: string) => place.split(' at ')[0].trim();
/** the cross street it names, if any */
export const crossOf = (place: string): string | null => {
  const i = place.indexOf(' at ');
  return i < 0 ? null : place.slice(i + 4).trim() || null;
};

const M_LAT = 110540;
/** metres between two reports that both have a position */
export function metresApart(a: { lat?: number; lon?: number }, b: { lat?: number; lon?: number }): number {
  if (a.lat == null || a.lon == null || b.lat == null || b.lon == null) return Infinity;
  const mLon = 111320 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.hypot((a.lat - b.lat) * M_LAT, (a.lon - b.lon) * mLon);
}

/** reports within this of a stretch's middle report are one stretch: up to about 400 m,
 *  three or four cambridge blocks */
export const STRETCH_M = 200;
/** a report pushed again within this of one marked fixed is the same spot */
export const REPEAT_M = 120;

export interface Stretch {
  street: string;
  /** the cross streets at either end, in order along the street */
  from: string | null;
  to: string | null;
  /** the cross streets the reports name */
  corners: number;
  /** metres from one end to the other */
  span: number;
  /** "putnam avenue between magee street and kinnaird street" */
  name: string;
}

/** where a group of reports on one street lies: the cross streets they name, ordered along
 *  the street, and how long the stretch is. a group naming no cross street borrows the
 *  nearest one another report on the street names, and says "near" */
export function stretchOf(g: AiReport[], street: AiReport[] = g): Stretch {
  const name = streetOf(g[0].place);
  const pos = g.filter((h) => h.lat != null && h.lon != null);
  const lat0 = pos.length ? pos.reduce((a, h) => a + h.lat!, 0) / pos.length : 0;
  const lon0 = pos.length ? pos.reduce((a, h) => a + h.lon!, 0) / pos.length : 0;
  const mLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const xy = (h: AiReport): [number, number] => [(h.lon! - lon0) * mLon, (h.lat! - lat0) * M_LAT];
  // the stretch's own direction: the long axis of its reports
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  pos.forEach((h) => {
    const [x, y] = xy(h);
    sxx += x * x;
    syy += y * y;
    sxy += x * y;
  });
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const along = (h: AiReport) => {
    const [x, y] = xy(h);
    return x * Math.cos(ang) + y * Math.sin(ang);
  };
  let span = 0;
  pos.forEach((a) => pos.forEach((b) => (span = Math.max(span, metresApart(a, b)))));
  span = Math.round(span / 10) * 10;
  // the cross streets, by where their reports lie along the stretch
  const at = new Map<string, number[]>();
  g.forEach((h) => {
    const c = crossOf(h.place);
    if (c) at.set(c, [...(at.get(c) || []), h.lat != null ? along(h) : 0]);
  });
  const order = [...at.entries()].map(([c, ts]) => [c, ts.reduce((a, t) => a + t, 0) / ts.length] as const).sort((a, b) => a[1] - b[1]);
  if (order.length >= 2) {
    const from = order[0][0];
    const to = order[order.length - 1][0];
    return { street: name, from, to, corners: order.length, span, name: `${name} between ${from} and ${to}` };
  }
  if (order.length === 1) return { street: name, from: order[0][0], to: order[0][0], corners: 1, span, name: `${name} at ${order[0][0]}` };
  // no cross street named: the nearest one another report on this street names
  const mid = { lat: lat0, lon: lon0 };
  const near = pos.length
    ? street
        .filter((h) => crossOf(h.place))
        .map((h) => ({ c: crossOf(h.place)!, d: metresApart(mid, h) }))
        .filter((x) => x.d <= 150)
        .sort((a, b) => a.d - b.d)[0]
    : undefined;
  return { street: name, from: null, to: null, corners: 0, span, name: near ? `${name} near ${near.c}` : name };
}

/** the densest groups along one street: the report with the most around it within
 *  STRETCH_M (by score) seeds a group, those reports leave, and again */
export function stretches(list: AiReport[], ok: (g: AiReport[]) => boolean, score: (g: AiReport[]) => number = ridersOf, radius = STRETCH_M): AiReport[][] {
  let left = list.filter((h) => h.lat != null && h.lon != null);
  const out: AiReport[][] = [];
  for (let guard = 0; guard < 40 && left.length; guard++) {
    let best: AiReport[] | null = null;
    let bestS = -Infinity;
    left.forEach((c) => {
      const g = left.filter((h) => metresApart(c, h) <= radius);
      if (!ok(g)) return;
      const s = score(g);
      if (s > bestS) {
        bestS = s;
        best = g;
      }
    });
    if (!best) break;
    const taken = new Set((best as AiReport[]).map((h) => h.id));
    out.push(best);
    left = left.filter((h) => !taken.has(h.id));
  }
  return out;
}

const ridersOf = (g: AiReport[]) => g.reduce((a, h) => a + h.riders, 0);
const isOpen = (h: AiReport) => h.step !== 'fixed' && h.step !== 'closed';
/** nobody at the city has backed it or put it to work yet */
const waiting = (h: AiReport) => h.step === 'new' || h.step === 'opened' || h.step === 'seen';
const byRiders = (a: AiReport, b: AiReport) => b.riders - a.riders || a.age - b.age || (a.id < b.id ? -1 : 1);

const hashOf = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
};
/** a short key for the address, from what the finding is about and the reports behind it */
const keyOf = (kind: FindingKind, about: string, ids: string[]) => kind[0] + hashOf(`${kind}|${about}|${[...ids].sort().join(',')}`).toString(36);

function byStreet(list: AiReport[]): Map<string, AiReport[]> {
  const m = new Map<string, AiReport[]>();
  list.forEach((h) => {
    const s = streetOf(h.place);
    m.set(s, [...(m.get(s) || []), h]);
  });
  return m;
}

/* ---------------- the rules ---------------- */

export interface AiOptions {
  /** the dashboard's time range, in days (Infinity: since the first push) */
  days: number;
  /** the range in words, for the lines: "in the last 30 days" */
  words: string;
}

/** the least a cluster needs: reports on one stretch, and rider confirmations behind them */
export const CLUSTER_N = 3;
export const CLUSTER_RIDERS = 10;

/** the same kind along one stretch, across riders */
export function clusters(list: AiReport[], o: AiOptions): Finding[] {
  const inRange = list.filter((h) => isOpen(h) && h.age < o.days);
  const out: Finding[] = [];
  byStreet(inRange).forEach((onStreet, street) => {
    const tags = new Set(onStreet.map((h) => h.tag));
    tags.forEach((tag) => {
      const same = onStreet.filter((h) => h.tag === tag);
      stretches(same, (g) => g.length >= CLUSTER_N && ridersOf(g) >= CLUSTER_RIDERS).forEach((g) => {
        const s = stretchOf(g, list.filter((h) => streetOf(h.place) === street));
        const riders = ridersOf(g);
        const desk = deskOf(tag);
        const team = teamOf(tag);
        const places = new Set(g.map((h) => h.place)).size;
        const ids = [...g].sort(byRiders).map((h) => h.id);
        out.push({
          key: keyOf('cluster', s.name + tag, ids),
          kind: 'cluster',
          desk,
          tags: [tag],
          where: s.name,
          ids,
          n: g.length,
          riders,
          say: `look at ${s.name}: ${kindN(tag, g.length)}, ${plural(riders, 'rider confirmation')} ${o.words}`,
          why:
            `the same kind, ${SHORT[tag] || tag}, pushed ${plural(g.length, 'time')} on one ${s.span ? `${s.span} m ` : ''}stretch` +
            (places > 1 ? `, under ${num(places)} place names` : ', all under one place name') +
            `. ${plural(riders, 'rider confirmation')} behind them${places > 1 ? '. one place to look at, not ' + num(g.length) + ' reports' : ''}.`,
          rule: `one kind, ${CLUSTER_N} or more reports within ${STRETCH_M * 2} m on one street`,
          act: desk === 'design' ? 'planning' : team ? 'assign' : 'seen',
          team,
          score: riders,
        });
      });
    });
  });
  return out;
}

/** two kinds on one stretch that say the street itself is the problem */
export const TOGETHER: { tags: [string, string]; why: string }[] = [
  {
    tags: ['door zone', 'close pass'],
    why: 'riders squeezed between opening doors and passing cars on the same stretch. both together point at the lane beside the parked cars (its width, a buffer), a street design question, not maintenance',
  },
  {
    tags: ['vehicle in bike lane', 'close pass'],
    why: 'cars stopped in the lane and cars passing close on the same stretch: riders pushed out of the lane into traffic. both together point at how the lane is kept apart, a street design question as well as enforcement',
  },
];
export const TOGETHER_EACH = 2;

export function together(list: AiReport[], o: AiOptions): Finding[] {
  const inRange = list.filter((h) => isOpen(h) && h.age < o.days);
  const out: Finding[] = [];
  byStreet(inRange).forEach((onStreet, street) => {
    TOGETHER.forEach(({ tags: [a, b], why }) => {
      const both = onStreet.filter((h) => h.tag === a || h.tag === b);
      const ok = (g: AiReport[]) => g.filter((h) => h.tag === a).length >= TOGETHER_EACH && g.filter((h) => h.tag === b).length >= TOGETHER_EACH;
      stretches(both, ok).forEach((g) => {
        const s = stretchOf(g, list.filter((h) => streetOf(h.place) === street));
        const na = g.filter((h) => h.tag === a).length;
        const nb = g.filter((h) => h.tag === b).length;
        const riders = ridersOf(g);
        const ids = [...g].sort(byRiders).map((h) => h.id);
        const blocks = s.corners >= 2 ? `, ${num(s.corners)} corners` : '';
        out.push({
          key: keyOf('together', s.name + a + b, ids),
          kind: 'together',
          desk: 'design',
          tags: [a, b],
          where: s.name,
          ids,
          n: g.length,
          riders,
          say: `look at ${s.name}: ${kindsWord(a)} and ${kindsWord(b)}${blocks}, ${plural(riders, 'rider confirmation')} ${o.words}`,
          why: `${kindN(a, na)} and ${kindN(b, nb)} on one ${s.span ? `${s.span} m ` : ''}stretch. ${why}.`,
          rule: `${SHORT[a] || a} and ${SHORT[b] || b}, ${TOGETHER_EACH} or more of each within ${STRETCH_M * 2} m`,
          act: 'planning',
          team: 'planning',
          score: riders,
        });
      });
    });
  });
  return out;
}

/** a kind pushed again near a report the city marked fixed */
export function repeats(list: AiReport[], o: AiOptions): Finding[] {
  const fixed = list.filter((h) => h.step === 'fixed' && h.lat != null).sort((a, b) => a.age - b.age);
  const used = new Set<string>();
  const out: Finding[] = [];
  fixed.forEach((f) => {
    const after = f.fixedAge ?? f.age;
    const back = list.filter((h) => isOpen(h) && !used.has(h.id) && h.tag === f.tag && streetOf(h.place) === streetOf(f.place) && h.age < after && h.age < o.days && metresApart(f, h) <= REPEAT_M);
    if (back.length < 2) return;
    back.forEach((h) => used.add(h.id));
    const g = [...back].sort(byRiders);
    const s = stretchOf([f, ...g], list.filter((h) => streetOf(h.place) === streetOf(f.place)));
    const riders = ridersOf(g);
    const newest = Math.min(...g.map((h) => h.age));
    out.push({
      key: keyOf('repeat', s.name + f.tag + f.id, g.map((h) => h.id)),
      kind: 'repeat',
      desk: deskOf(f.tag),
      tags: [f.tag],
      where: s.name,
      ids: g.map((h) => h.id),
      fixedId: f.id,
      n: g.length,
      riders,
      say: `check the fix at ${s.name}: ${kindsWord(f.tag)} came back, ${plural(g.length, 'report')} since one was marked fixed`,
      why: `a ${(KINDS[f.tag] || [SHORT[f.tag] || f.tag])[0]} here is marked fixed${f.fixedAge != null ? ` (${dayWords(f.fixedAge)})` : ` (pushed ${dayWords(f.age)})`}. riders pushed ${plural(g.length, 'more', 'more')} of the same kind within ${REPEAT_M} m after it, the latest ${dayWords(newest)}, with ${plural(riders, 'rider confirmation')}.`,
      rule: `the same kind within ${REPEAT_M} m of a fixed report, pushed after it`,
      act: 'back',
      team: teamOf(f.tag),
      score: riders,
    });
  });
  return out;
}

const dayWords = (age: number) => (age === 0 ? 'today' : age === 1 ? 'yesterday' : `${age} days ago`);

/** the weeks a rise is measured over: this week against the three before it */
export const RISE_BEFORE = 3;
export const RISE_MIN = 4;

/** one kind on one street, this week against the weeks before, and against the whole city */
export function rising(list: AiReport[]): Finding[] {
  if (!list.length || Math.max(...list.map((h) => h.age)) < 7 * (RISE_BEFORE + 1) - 1) return [];
  const week = (h: AiReport) => h.age < 7;
  const before = (h: AiReport) => h.age >= 7 && h.age < 7 * (RISE_BEFORE + 1);
  const cityNow = list.filter(week).length;
  const cityBefore = list.filter(before).length / RISE_BEFORE;
  // how much every push rose across the city: a street has to rise well past that
  const cityRise = cityNow / Math.max(cityBefore, 1);
  const out: Finding[] = [];
  byStreet(list).forEach((onStreet, street) => {
    const tags = new Set(onStreet.map((h) => h.tag));
    tags.forEach((tag) => {
      const now = onStreet.filter((h) => h.tag === tag && week(h));
      const open = now.filter(isOpen);
      const wasN = onStreet.filter((h) => h.tag === tag && before(h)).length;
      const was = wasN / RISE_BEFORE;
      if (open.length < RISE_MIN || now.length < 2 * cityRise * Math.max(was, 1)) return;
      const g = [...open].sort(byRiders);
      const riders = ridersOf(g);
      out.push({
        key: keyOf('rising', street + tag, g.map((h) => h.id)),
        kind: 'rising',
        desk: deskOf(tag),
        tags: [tag],
        where: street,
        ids: g.map((h) => h.id),
        n: g.length,
        riders,
        say: `watch ${street}: ${kindN(tag, now.length)} this week, ${num(wasN)} in the ${RISE_BEFORE} weeks before`,
        why: `${kindN(tag, now.length)} on ${street} in the last 7 days, against ${num(wasN)} in the ${RISE_BEFORE} weeks before. across cambridge, pushes of every kind rose ${dec(cityRise)} times over the same weeks (${num(Math.round(cityBefore))} a week before, ${num(cityNow)} this week); this kind on this street rose at least twice that.`,
        rule: `${RISE_MIN} or more this week, at least twice the city's own rise`,
        act: 'seen',
        team: teamOf(tag),
        score: riders,
      });
    });
  });
  return out;
}

/** open the longest, with riders behind them, and nobody backing or working on them */
export const STALE_DAYS = 21;
export const STALE_RIDERS = 6;

export function stale(list: AiReport[], o: AiOptions): Finding[] {
  const old = list.filter((h) => waiting(h) && h.age >= STALE_DAYS && h.age < o.days && h.riders >= STALE_RIDERS);
  const out: Finding[] = [];
  DESKS.forEach((d) => {
    const g = old.filter((h) => deskOf(h.tag) === d.id).sort((a, b) => b.age * b.riders - a.age * a.riders);
    if (g.length < 2) return;
    const top = g.slice(0, 12);
    const riders = ridersOf(top);
    const ages = top.map((h) => h.age);
    const unseen = top.filter((h) => h.step === 'new' || h.step === 'opened').length;
    out.push({
      key: keyOf('stale', d.id, top.map((h) => h.id)),
      kind: 'stale',
      desk: d.id,
      tags: [...new Set(top.map((h) => h.tag))],
      where: d.name,
      ids: top.map((h) => h.id),
      n: top.length,
      riders,
      say: `answer the oldest on ${d.name}: ${plural(top.length, 'report')} open ${Math.min(...ages)} to ${Math.max(...ages)} days, ${plural(riders, 'rider confirmation')}`,
      why:
        `${plural(top.length, 'report')} open ${STALE_DAYS} days or more, each with ${STALE_RIDERS} or more rider confirmations, none backed or being worked on` +
        (unseen ? `; ${num(unseen)} not marked seen yet` : '') +
        (g.length > top.length ? `. the ${num(top.length)} waiting longest with the most riders, of ${num(g.length)}` : '') +
        '.',
      rule: `open ${STALE_DAYS}+ days, ${STALE_RIDERS}+ rider confirmations, nobody backing it yet`,
      act: unseen ? 'seen' : 'back',
      team: undefined,
      score: riders,
    });
  });
  return out;
}

/** hours, where the reports carry them: one kind gathered in one part of the day */
const BANDS: { name: string; from: number; to: number }[] = [
  { name: 'the morning rush (7 to 10)', from: 7, to: 10 },
  { name: 'the evening rush (4 to 7 pm)', from: 16, to: 19 },
  { name: 'the night (9 pm to 5 am)', from: 21, to: 29 },
];
export const TIME_MIN = 8;

export function timePatterns(list: AiReport[], o: AiOptions): Finding[] {
  const timed = list.filter((h) => h.hour != null && isOpen(h) && h.age < o.days);
  const out: Finding[] = [];
  byStreet(timed).forEach((onStreet, street) => {
    new Set(onStreet.map((h) => h.tag)).forEach((tag) => {
      const same = onStreet.filter((h) => h.tag === tag);
      if (same.length < TIME_MIN) return;
      BANDS.forEach((b) => {
        const inBand = same.filter((h) => {
          const hr = h.hour! < 5 ? h.hour! + 24 : h.hour!;
          return hr >= b.from && hr < b.to;
        });
        // the band holds 3 of 24 hours; flag only where it holds most of them
        if (inBand.length / same.length < 0.6) return;
        const g = [...inBand].sort(byRiders);
        const riders = ridersOf(g);
        out.push({
          key: keyOf('time', street + tag + b.name, g.map((h) => h.id)),
          kind: 'time',
          desk: deskOf(tag),
          tags: [tag],
          where: street,
          ids: g.map((h) => h.id),
          n: g.length,
          riders,
          say: `time it on ${street}: ${kindsWord(tag)} in ${b.name}`,
          why: `${num(inBand.length)} of ${kindN(tag, same.length)} on ${street} were seen in ${b.name}.`,
          rule: `most of one kind on one street in one part of the day`,
          act: teamOf(tag) && deskOf(tag) !== 'design' ? 'assign' : deskOf(tag) === 'design' ? 'planning' : 'seen',
          team: teamOf(tag),
          score: riders,
        });
      });
    });
  });
  return out;
}

/* ---------------- the suggestions ---------------- */

export interface Analysis {
  /** the suggestions, the strongest first */
  picks: Finding[];
  /** every finding, before the cut */
  all: Finding[];
  /** what each rule found */
  found: Record<FindingKind, number>;
  /** how many reports it read (open, in the range) */
  read: number;
  /** whether the reports carry an hour of the day */
  timed: boolean;
  /** whether there are weeks enough to measure a rise */
  weeks: boolean;
}

export const MAX_PICKS = 7;

/** run every rule; the strongest of each kind first, then the rest by score, never two
 *  suggestions over mostly the same reports */
export function analyse(list: AiReport[], o: AiOptions, max = MAX_PICKS): Analysis {
  const all = [...together(list, o), ...clusters(list, o), ...repeats(list, o), ...rising(list), ...stale(list, o), ...timePatterns(list, o)].sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1));
  // a team named here must be one the desks name
  all.forEach((f) => {
    if (f.team && !NAMED.has(f.team)) f.team = undefined;
    if (f.act === 'assign' && !f.team) f.act = 'seen';
  });
  const picks: Finding[] = [];
  const overlaps = (f: Finding) => picks.some((p) => {
    const s = new Set(p.ids);
    return f.ids.filter((id) => s.has(id)).length * 2 > Math.min(f.ids.length, p.ids.length);
  });
  const kinds: FindingKind[] = ['together', 'cluster', 'repeat', 'rising', 'stale', 'time'];
  kinds.forEach((k) => {
    const best = all.find((f) => f.kind === k && !overlaps(f));
    if (best && picks.length < max) picks.push(best);
  });
  all.forEach((f) => {
    if (picks.length < max && !picks.includes(f) && !overlaps(f)) picks.push(f);
  });
  picks.sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1));
  const found = Object.fromEntries(kinds.map((k) => [k, all.filter((f) => f.kind === k).length])) as Record<FindingKind, number>;
  return {
    picks,
    all,
    found,
    read: list.filter((h) => isOpen(h) && h.age < o.days).length,
    timed: list.some((h) => h.hour != null),
    weeks: !!list.length && Math.max(...list.map((h) => h.age)) >= 7 * (RISE_BEFORE + 1) - 1,
  };
}

/* ---------------- on the map ---------------- */

/** a suggestion as a bubble on the map, the shape CrowdMap's coming `bubbles` prop takes
 *  (another agent is adding it; see the TODO in CityDash.tsx): its middle, where it is, the
 *  line, a real photo if one of its reports has one, and a tone by rank */
export interface AiBubble {
  id: string;
  lat: number;
  lon: number;
  title: string;
  sub?: string;
  photo?: string;
  tone?: 'hot' | 'warm' | 'calm';
}

export function bubblesOf(picks: Finding[], list: AiReport[], photo: (id: string) => string | undefined = () => undefined): AiBubble[] {
  const byId = new Map(list.map((h) => [h.id, h]));
  const out: AiBubble[] = [];
  picks.forEach((f, i) => {
    const pos = f.ids.map((id) => byId.get(id)).filter((h): h is AiReport => !!h && h.lat != null && h.lon != null);
    if (!pos.length) return;
    const src = f.ids.map(photo).find(Boolean);
    out.push({
      id: f.key,
      lat: pos.reduce((a, h) => a + h.lat!, 0) / pos.length,
      lon: pos.reduce((a, h) => a + h.lon!, 0) / pos.length,
      title: f.where,
      sub: f.say,
      ...(src ? { photo: src } : {}),
      tone: i < 2 ? 'hot' : i < 5 ? 'warm' : 'calm',
    });
  });
  return out;
}
