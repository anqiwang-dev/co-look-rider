import { useEffect, useState } from 'react';
import { dateValue, today, type MyHazard } from './store';

/* what riders do with each other's reports (anqi's call, nov 30: the big map should let you
   do something with other riders, not only look at dots). four things, after waze's "still
   there?" and strava's kudos, all counted, never named:
   - i saw it too: you add yourself to the riders behind it, so it weighs more with the city
   - still there? / gone now: riders passing keep each report true; gone ones fade
   - follow: you hear when the city answers it
   - thanks: to whoever reported it, the way strava gives kudos
   yours kept in this phone; the counts from other riders are samples, made the same way
   every time from the report's id, and labelled where they show. */

export type Check = 'there' | 'gone';

interface Acts {
  seen: string[];
  follow: string[];
  thanks: string[];
  check: Record<string, Check>;
}

const KEY = 'colook-m-riders';
const empty = (): Acts => ({ seen: [], follow: [], thanks: [], check: {} });

function read(): Acts {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...empty(), ...(JSON.parse(raw) as Partial<Acts>) } : empty();
  } catch {
    return empty();
  }
}

let acts = read();
const listeners = new Set<() => void>();
function commit(next: Acts) {
  acts = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(acts));
  } catch {
    /* private window: kept for this visit */
  }
  listeners.forEach((f) => f());
}

export function useRiderActs(): Acts {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  return acts;
}

const flip = (l: string[], id: string) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);
export const toggleSeen = (id: string) => commit({ ...acts, seen: flip(acts.seen, id) });
export const toggleFollow = (id: string) => commit({ ...acts, follow: flip(acts.follow, id) });
export const toggleThanks = (id: string) => commit({ ...acts, thanks: flip(acts.thanks, id) });
export function setCheck(id: string, c: Check | null) {
  const check = { ...acts.check };
  if (c && check[id] !== c) check[id] = c;
  else delete check[id];
  commit({ ...acts, check });
}
export function clearRiderActs() {
  commit(empty());
}

const hashOf = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
};

/* the counts from other riders are made up for sample rows only. a report of yours is real:
   nobody has passed it yet when it has just gone, so it starts at nothing (dec 13 walk: a
   report pushed seconds ago already showed ten thanks) */
const sampled = (h: MyHazard) => h.source === 'fixture';

/** what other riders said this week when they passed it (sample rows; none on yours) */
export function checksOf(h: MyHazard): { there: number; gone: number } {
  if (!sampled(h)) return { there: 0, gone: 0 };
  const r = hashOf(h.id);
  const passed = Math.min(14, Math.round(h.confirmations * 0.6 + (r % 5)));
  // a fixed one is mostly gone; some old ones nobody fixed have gone by themselves (a car
  // moved, the bins taken in): riders say so, and the city can close them; the rest are
  // mostly still there
  const age = Math.max(0, dateValue(today()) - dateValue(h.date));
  const stale = h.status !== 'resolved' && age > 14 && r % 5 === 0;
  const goneShare = h.status === 'resolved' ? 0.8 : stale ? 0.75 : ((r >>> 4) % 10) / 40;
  const gone = Math.round(passed * goneShare);
  return { there: passed - gone, gone };
}

/** riders who follow it, waiting for the city's answer (sample, and this phone's) */
export function followersOf(h: MyHazard, mine = acts): number {
  const base = sampled(h) ? Math.round(h.confirmations * 0.35 + ((hashOf(h.id) >>> 12) % 4)) : 0;
  return base + (mine.follow.includes(h.id) ? 1 : 0);
}

/** what every rider said, this phone's answer counted in */
export function checksWithMine(h: MyHazard, mine = acts): { there: number; gone: number } {
  const c = checksOf(h);
  const m = mine.check[h.id];
  return { there: c.there + (m === 'there' ? 1 : 0), gone: c.gone + (m === 'gone' ? 1 : 0) };
}

/** riders passing say it is gone: more said gone than still there, two at least */
export const saidGone = (c: { there: number; gone: number }) => c.gone >= 2 && c.gone > c.there;

/** thanks from other riders to whoever reported it (sample rows; none on yours) */
export function thanksOf(h: MyHazard): number {
  if (!sampled(h)) return 0;
  return Math.round(h.confirmations * 1.6 + ((hashOf(h.id) >>> 8) % 9));
}
