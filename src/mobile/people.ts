import { useEffect, useState } from 'react';
import type { MyHazard } from './store';

/* the riders behind the reports, by the name they chose (anqi's call, nov 30: to do things
   with other riders you want to see who they are: a picture and a username). a rider shows
   a username and a face made from its initials in one of the app's own colours, never a
   photo, never a route, never where they live; anyone can turn their name off on the me tab
   and shows as "a rider" instead. the riders here are samples, made the same way every
   time, and the names are invented. */

export interface Rider {
  id: string;
  handle: string;
  initials: string;
  /** which of the four stops the face is drawn in */
  tone: 0 | 1 | 2 | 3;
  since: string;
  /** a sample rider, made up */
  sample: boolean;
  /** this phone's rider */
  you?: boolean;
  /** their name is off: shown as "a rider" */
  hidden?: boolean;
}

const FIRST = ['ana', 'ben', 'cleo', 'dev', 'eli', 'fern', 'gus', 'hana', 'ivo', 'jun', 'kai', 'lena', 'milo', 'nia', 'omar', 'pia', 'quin', 'rae', 'sam', 'tao', 'uma', 'vic', 'wren', 'yuki', 'zoe', 'ari', 'bo', 'cy', 'dani', 'emi'];
const LAST = ['rides', 'spins', 'pedals', 'cycles', 'bikes', 'rolls', 'wheels', 'climbs', 'commutes', 'cruises'];
const MONTHS = ['mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct'];

const hashOf = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
};

/** the sample riders: a fixed crowd of 180 */
export const RIDERS: Rider[] = Array.from({ length: 180 }, (_, i) => {
  const r = hashOf('rider' + i);
  const first = FIRST[r % FIRST.length];
  const last = LAST[(r >>> 7) % LAST.length];
  const sep = ['.', '_', ''][(r >>> 11) % 3];
  const num = (r >>> 13) % 4 === 0 ? String((r >>> 15) % 90 + 10) : '';
  return {
    id: 'u' + i,
    handle: `${first}${sep}${last}${num}`,
    initials: (first[0] + last[0]).toLowerCase(),
    tone: ((r >>> 17) % 4) as Rider['tone'],
    since: `${MONTHS[(r >>> 19) % MONTHS.length]} 2026`,
    sample: true,
  };
});

/* ---------------- you ---------------- */

export interface Me {
  handle: string;
  /** your name shows to other riders */
  shown: boolean;
}
const KEY = 'colook-m-me';
const DEFAULT_ME: Me = { handle: 'anqi.rides', shown: true };
function read(): Me {
  try {
    return { ...DEFAULT_ME, ...(JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Me>) };
  } catch {
    return DEFAULT_ME;
  }
}
let me = read();
const listeners = new Set<() => void>();
export function setMe(patch: Partial<Me>) {
  me = { ...me, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(me));
  } catch {
    /* kept for this visit */
  }
  listeners.forEach((f) => f());
}
export function useMe(): Me {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  return me;
}
export function meRider(m: Me = me): Rider {
  const h = m.handle.trim() || 'you';
  return { id: 'me', handle: h, initials: h.replace(/[^a-z]/gi, '').slice(0, 2).toLowerCase() || 'me', tone: 1, since: 'nov 2026', sample: false, you: true };
}

/* ---------------- who is behind a report ---------------- */

const isOwn = (h: MyHazard) => h.source !== 'fixture' || !!h.week;

/** the rider who reported it */
export function reporterOf(h: MyHazard): Rider {
  if (isOwn(h)) return me.shown ? meRider() : { ...meRider(), handle: 'a rider', initials: '', hidden: true };
  const r = RIDERS[hashOf(h.id + 'by') % RIDERS.length];
  // some riders keep their name off
  return hashOf(h.id + 'shown') % 9 === 0 ? { ...r, handle: 'a rider', initials: '', hidden: true } : r;
}

/** everyone who saw it, the reporter first: as many as it has riders */
export function ridersOf(h: MyHazard): Rider[] {
  const out: Rider[] = [reporterOf(h)];
  const used = new Set([out[0].id]);
  const base = hashOf(h.id + 'saw');
  for (let i = 1; out.length < Math.max(1, h.confirmations) && i < 400; i++) {
    const r = RIDERS[(base + i * 37) % RIDERS.length];
    if (used.has(r.id)) continue;
    used.add(r.id);
    out.push(hashOf(h.id + r.id) % 11 === 0 ? { ...r, handle: 'a rider', initials: '', hidden: true } : r);
  }
  return out;
}

/** the reports a sample rider made, among a list (their profile) */
export function reportsBy(rider: Rider, list: MyHazard[]): MyHazard[] {
  if (rider.you) return list.filter(isOwn);
  return list.filter((h) => !isOwn(h) && reporterOf(h).id === rider.id);
}

/** the riders who thanked you for a report (sample) */
export function thankersOf(h: MyHazard, n: number): Rider[] {
  const base = hashOf(h.id + 'thx');
  return Array.from({ length: n }, (_, i) => RIDERS[(base + i * 53) % RIDERS.length]);
}
