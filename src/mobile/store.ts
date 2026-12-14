/* data for the phone app. rides come from the importer's index (public/rides) with the
   schematic fixture ride as a fallback; hazards are the fixture reports plus whatever
   you report on this phone, kept in this browser only until there is a backend. */
import { useCityActs, withCity, type WithCity } from './cityActs';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { City, ReportStatus, Ride, RideEvent, RideListItem } from '../data/types';
import { sampleCity, sampleReports, sampleRide, sampleRides } from '../data/fixtures';
import { selfRays } from './lidar';
import { framesNear } from './frames';

/* ---------------- rides ---------------- */

export interface RideEntry extends RideListItem {
  plate?: string;
  fixture?: boolean;
}

const rideCache = new Map<string, Promise<Ride>>();
const plateCache = new Map<string, Promise<City>>();

const getJson = <T>(url: string) => fetch(url).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(url))));

export function loadRide(id: string): Promise<Ride> {
  if (id === sampleRide.id) return Promise.resolve(sampleRide);
  if (!rideCache.has(id)) rideCache.set(id, getJson<Ride>(`/rides/${id}.json`));
  return rideCache.get(id)!;
}

/** a plate's aerial photograph, when one has been prepared: { src, north, south, west, east } */
export const aerialUrl = (name: string) => `/plates/${name}-aerial.json`;

export function loadPlate(name?: string): Promise<City> {
  if (!name || name === 'backbay-schematic') return Promise.resolve(sampleCity);
  if (!plateCache.has(name)) plateCache.set(name, getJson<City>(`/plates/${name}.json`));
  return plateCache.get(name)!;
}

let indexPromise: Promise<RideEntry[]> | null = null;
export function loadIndex(): Promise<RideEntry[]> {
  if (!indexPromise) {
    indexPromise = getJson<RideEntry[]>('/rides/index.json')
      .catch(() => [] as RideEntry[])
      .then((real) => {
        const fixture: RideEntry = {
          id: sampleRide.id,
          date: sampleRide.date,
          label: sampleRide.label,
          distanceKm: sampleRide.distanceKm,
          alerts: 0,
          confirms: 0,
          fixture: true,
        };
        fixture.alerts = sampleRide.events.filter((e) => e.kind === 'alert').length;
        fixture.confirms = sampleRide.events.filter((e) => e.kind === 'confirm').length;
        return [...(Array.isArray(real) ? real : []), fixture];
      });
  }
  return indexPromise;
}

/** older fixture rides with list data only, shown as plain ledger lines under the feed */
export const earlierRides: RideEntry[] = sampleRides.filter((r) => r.id !== sampleRide.id).map((r) => ({ ...r, fixture: true }));

export function useRideIndex() {
  const [list, setList] = useState<RideEntry[] | null>(null);
  useEffect(() => {
    let on = true;
    loadIndex().then((l) => on && setList(l));
    return () => {
      on = false;
    };
  }, []);
  return list;
}

export function useRide(id?: string) {
  const [state, setState] = useState<{ ride: Ride; city: City; entry?: RideEntry } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!id) return;
    let on = true;
    setState(null);
    setFailed(false);
    loadIndex()
      .then(async (list) => {
        const entry = list.find((e) => e.id === id);
        const [ride, city] = await Promise.all([loadRide(id), loadPlate(entry?.fixture ? undefined : entry?.plate)]);
        if (on) setState({ ride, city, entry });
      })
      .catch(() => on && setFailed(true));
    return () => {
      on = false;
    };
  }, [id]);
  return { data: state, failed };
}

/* ---------------- small formatters ---------------- */

// round to the second first, then split: 59.6 s is 1:00, not 0:60 (dec 13 walk)
export const mmss = (s: number) => {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

export const shortDate = (d: string) => d.replace(/,?\s*\d{4}$/, '');

/** the importer's labels name both ends as intersections; a list needs one short phrase.
 *  "a st at b ave to b ave at a st" reads as a loop, otherwise "first street to last street". */
export function shortLabel(label: string): string {
  const [from, to] = label.split(' to ');
  if (!to) return label;
  const streets = (s: string) => s.split(' at ').map((x) => x.trim());
  const a = streets(from);
  const b = streets(to);
  // the importer could not name where the ride began (no street near its first fix)
  if (a[0] === 'recorded location') return `ride to ${b[0]}`;
  if (a.length > 1 && b.length > 1 && a.slice().sort().join('|') === b.slice().sort().join('|')) return `loop around ${a[0]}`;
  return `${a[0]} to ${b[0]}`;
}

/** a frame for a moment: its own still when the importer wrote one, else the nearest thumbnail */
export function stillFor(ride: Ride, e: { id: string; t: number }): string | null {
  const m = ride.media;
  if (!m) return null;
  const own = m.stills.find((s) => s.id === e.id);
  if (own) return own.src;
  if (!m.thumbs.length || !ride.durationS) return null;
  const i = Math.min(m.thumbs.length - 1, Math.max(0, Math.round((e.t / ride.durationS) * m.thumbs.length - 0.5)));
  return m.thumbs[i];
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export const today = () => {
  const d = new Date();
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
};

/* ---------------- hazards ---------------- */

export interface MyHazard {
  id: string;
  tag: string;
  place: string;
  date: string;
  /** every confirmation of this hazard, yours and other riders' (counts only) */
  confirmations: number;
  status: ReportStatus;
  note?: string;
  /** fixture rows come from the reference sample; ride and phone rows are yours */
  source: 'fixture' | 'ride' | 'phone';
  rideId?: string;
  eventId?: string;
  t?: number;
  still?: string;
  /** where the phone was, when "use my location" filled the place */
  lat?: number;
  lon?: number;
  /** part of the sample week on the report screen */
  week?: boolean;
  /** the rider's answers (bike lane uprising asks the same): did a crash happen, who was
   *  it (for vehicles), did they also tell the city through 311 */
  crash?: boolean;
  who?: string;
  toCity?: boolean;
  /** the day it went to the city, and which way it went */
  sentOn?: string;
  channel?: 'dashboard' | 'email';
  /** what the city has written back about it */
  cityNote?: string;
  /** one of the many made-up reports on the community map (crowd.json): a sample */
  crowd?: boolean;
  /** what the unit's sensors read at that moment (reading.ts), in its own words */
  reading?: string;
  /** the day it went into a letter in the rider's mail app; sent only once they say so */
  letterOn?: string;
  /** a photo the rider added by hand (a data url, kept in this browser) */
  photo?: string;
  /** taken out of your reports (a sample row cannot be deleted, so it is hidden) */
  removed?: boolean;
}

const KEY = 'colook-m-hazards';

const seed: MyHazard[] = sampleReports.map((r) => ({
  id: 'fx-' + r.id,
  tag: r.tag,
  place: r.place,
  date: r.date,
  confirmations: r.confirmations,
  status: r.status,
  source: 'fixture',
}));

interface Saved {
  added: MyHazard[];
  patch: Record<string, Partial<MyHazard>>;
  /** every send, as it went: which reports, which way, when, and what was written with it */
  sends: Send[];
}

/** one time you sent reports to the city: a push to the dashboard, or one letter */
export interface Send {
  id: string;
  channel: 'dashboard' | 'email';
  date: string;
  ids: string[];
  note?: string;
  /** a send from the sample week: made up, and labelled so */
  sample?: boolean;
  /** a letter that opened in the mail app, not yet confirmed as sent by the rider */
  pending?: boolean;
}

function read(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as Saved;
      return { added: s.added || [], patch: s.patch || {}, sends: s.sends || [] };
    }
  } catch {
    /* storage unavailable: the session still works in memory */
  }
  return { added: [], patch: {}, sends: [] };
}

let saved = read();
let snapshot: MyHazard[] = build();
const listeners = new Set<() => void>();

function build(): MyHazard[] {
  return [...saved.added, ...seed].map((h) => ({ ...h, ...(saved.patch[h.id] || {}) })).filter((h) => !h.removed);
}

function commit() {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    /* keep going in memory */
  }
  snapshot = build();
  listeners.forEach((l) => l());
}

/** start over (the me tab): forget every report, send and change this browser holds. the
 *  sample week and the other riders' samples come back as they were */
export function resetAll() {
  saved = { added: [], patch: {}, sends: [] };
  commit();
}

/** what resetAll would remove, counted (the me tab says it before it clears): the reports
 *  you made on this phone, your sends, and changes to sample rows that no send of yours
 *  explains (an edit to a sample-week report). the sample rows themselves are fixtures and
 *  stay. re-read it on every render of a screen that uses useHazards */
export function ownData(): { reports: number; sends: number; edits: number } {
  const added = new Set(saved.added.map((h) => h.id));
  const sent = new Set(saved.sends.flatMap((x) => x.ids));
  const edits = Object.entries(saved.patch).filter(([id, p]) => !added.has(id) && !sent.has(id) && Object.keys(p || {}).length > 0).length;
  return { reports: saved.added.length, sends: saved.sends.length, edits };
}

export function useHazards(): MyHazard[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snapshot,
  );
}

let seq = 0;
export function addHazard(h: Omit<MyHazard, 'id' | 'status' | 'date'> & { date?: string }): MyHazard {
  // several are saved in the same millisecond from the report screen: a counter keeps ids apart
  seq = (seq + 1) % 1296;
  const full: MyHazard = { ...h, id: 'h' + Date.now().toString(36) + seq.toString(36).padStart(2, '0'), date: h.date || today(), status: 'draft' };
  saved = { ...saved, added: [full, ...saved.added] };
  commit();
  return full;
}

/** take a report out of your reports (its sheet's "remove"): yours is deleted; a sample row
 *  cannot be, so it is hidden instead */
export function removeHazard(id: string) {
  if (saved.added.some((h) => h.id === id)) saved = { ...saved, added: saved.added.filter((h) => h.id !== id) };
  else saved = { ...saved, patch: { ...saved.patch, [id]: { ...(saved.patch[id] || {}), removed: true } } };
  commit();
}

/** change a hazard, fixture rows included: the patch is kept beside the row it belongs to */
export function patchHazard(id: string, patch: Partial<MyHazard>) {
  saved = { ...saved, patch: { ...saved.patch, [id]: { ...(saved.patch[id] || {}), ...patch } } };
  commit();
}

/* the city dashboard is the same browser as the phone for now: pushing writes the status
   on each hazard, and the planner's screen at /city reads and writes the same rows. there
   is no backend yet, so nothing leaves this browser; both screens say so. */

/** hand a set of hazards to the city, by dashboard or by email */
export function sendHazards(ids: string[], channel: 'dashboard' | 'email', note?: string): Send {
  const on = today();
  const next = { ...saved.patch };
  ids.forEach((id) => {
    next[id] = { ...(next[id] || {}), status: 'sent', sentOn: on, channel };
  });
  const send: Send = { id: 's' + Date.now().toString(36), channel, date: on, ids, note: note?.trim() || undefined };
  saved = { ...saved, patch: next, sends: [send, ...saved.sends] };
  commit();
  return send;
}

/** take a send back, a moment after it went (the report tab's undo): its hazards are new
 *  again and the send leaves the list */
export function unsend(sendId: string) {
  const send = saved.sends.find((x) => x.id === sendId);
  if (!send) return;
  const next = { ...saved.patch };
  send.ids.forEach((id) => {
    const p = { ...(next[id] || {}) };
    delete p.status;
    delete p.sentOn;
    delete p.channel;
    delete p.letterOn;
    next[id] = p;
  });
  saved = { ...saved, patch: next, sends: saved.sends.filter((x) => x.id !== sendId) };
  commit();
}

/** the email way: the reports go into a letter in the rider's own mail app. co-look cannot
 *  see whether it was sent, so they stay "in a letter" until the rider says so */
export function letterHazards(ids: string[], note?: string): Send {
  const on = today();
  const next = { ...saved.patch };
  ids.forEach((id) => {
    next[id] = { ...(next[id] || {}), letterOn: on, channel: 'email' };
  });
  const send: Send = { id: 's' + Date.now().toString(36), channel: 'email', date: on, ids, note: note?.trim() || undefined, pending: true };
  saved = { ...saved, patch: next, sends: [send, ...saved.sends] };
  commit();
  return send;
}

/** the rider's answer to "did you send it?": yes, and the letter's reports are sent by
 *  email; no, and they are new again */
export function confirmLetter(sendId: string, sent: boolean) {
  const send = saved.sends.find((x) => x.id === sendId);
  if (!send) return;
  if (!sent) return unsend(sendId);
  const on = today();
  const next = { ...saved.patch };
  send.ids.forEach((id) => {
    next[id] = { ...(next[id] || {}), status: 'sent', sentOn: on, channel: 'email' };
  });
  saved = { ...saved, patch: next, sends: saved.sends.map((x) => (x.id === sendId ? { ...x, pending: false } : x)) };
  commit();
}

/** every send, newest first: yours, then the sample week's (one per day it went) */
export function useSends(): Send[] {
  const all = useAllHazards();
  return useMemo(() => {
    const own = saved.sends;
    const covered = new Set(own.flatMap((x) => x.ids));
    const byDay = new Map<string, MyHazard[]>();
    all.filter((h) => h.week && h.sentOn && !covered.has(h.id)).forEach((h) => byDay.set(h.sentOn!, [...(byDay.get(h.sentOn!) || []), h]));
    const sample: Send[] = [...byDay.entries()].map(([date, hs]) => ({
      id: 'sample-' + date.replace(' ', ''),
      channel: hs[0].channel || 'dashboard',
      date,
      ids: hs.map((h) => h.id),
      sample: true,
    }));
    return [...own, ...sample].sort((a, b) => dateValue(b.date) - dateValue(a.date) || (a.sample ? 1 : 0) - (b.sample ? 1 : 0));
  }, [all]);
}

/** "nov 27" as a day number this year, for ordering and for the chart */
export function dateValue(label: string): number {
  const [m, d] = label.split(' ');
  const mi = MONTHS.indexOf(m);
  if (mi < 0) return 0;
  const now = new Date();
  let y = now.getFullYear();
  // a december label seen in january belongs to last year
  if (mi > now.getMonth() + 1) y -= 1;
  return Math.round(new Date(y, mi, Number(d)).getTime() / 86400000);
}

/** a send's short title, as a chat list names a conversation: what went, and where */
export function sendTitle(send: Send, all: MyHazard[]): { title: string; line: string } {
  const hs = send.ids.map((id) => all.find((h) => h.id === id)).filter(Boolean) as MyHazard[];
  const kinds = [...new Set(hs.map((h) => SHORT_TAG[h.tag] || h.tag))];
  const title = kinds.length <= 2 ? kinds.join(' and ') : `${kinds.slice(0, 2).join(', ')} and ${kinds.length - 2} more`;
  const street = (p: string) => p.split(' at ')[0];
  const streets = [...new Set(hs.map((h) => street(h.place)))];
  const where = streets.length <= 2 ? streets.join(' and ') : `${streets[0]} and ${streets.length - 1} more streets`;
  return {
    title: title || 'reports',
    line: `${send.channel === 'email' ? (send.pending ? 'in a letter' : 'sent by email') : 'sent'} · ${hs.length} ${hs.length === 1 ? 'report' : 'reports'} · ${where}`,
  };
}

// the short names the lists use (the same as HazardPicker's; kept here so the store has no ui import)
const SHORT_TAG: Record<string, string> = {
  'pothole or surface defect': 'pothole',
  debris: 'debris',
  'vehicle in bike lane': 'car in bike lane',
  'door zone': 'door zone',
  'close pass': 'close pass',
  'blocked or missing lane': 'blocked lane',
  'dangerous intersection': 'intersection',
  construction: 'construction',
  other: 'other',
};

/** what a report's status is called, the same words on the phone and on the city's
 *  dashboard, so a rider and a planner name each step alike */
export const STATUS_WORDS: Record<string, string> = {
  draft: 'not sent yet',
  sent: 'sent',
  acknowledged: 'seen',
  'in progress': 'being worked on',
  resolved: 'fixed',
  'closed without action': 'closed, no change',
};

/** rows the city has been given, newest first */
export function sentHazards(all: MyHazard[]): MyHazard[] {
  return all.filter((h) => h.sentOn).sort((a, b) => (a.sentOn! < b.sentOn! ? 1 : -1));
}

/* ---------------- the bike collection ---------------- */

/* reporting unlocks bikes, one in each of the six stops, and the one you ride colours the
   mark at the top of the app. the community it compares you with is made-up sample data:
   report counts for 240 riders, most of whom report a few, a handful many. counts only. */
export interface Bike {
  id: string;
  name: string;
  stop: 0 | 20 | 40 | 60 | 80 | 100;
  at: number;
}

export const BIKES: Bike[] = [
  { id: 'ink', name: 'ink', stop: 0, at: 1 },
  { id: 'indigo', name: 'indigo', stop: 20, at: 3 },
  { id: 'harbor', name: 'harbor', stop: 40, at: 6 },
  { id: 'river', name: 'river', stop: 60, at: 10 },
  { id: 'sky', name: 'sky', stop: 80, at: 15 },
  { id: 'chalk', name: 'chalk', stop: 100, at: 25 },
];

export const bikeColor = (b: Bike) => `var(--stop-${b.stop})`;

const COMMUNITY = Array.from({ length: 240 }, (_, i) => Math.round(Math.pow(((i * 7919) % 240) / 240, 2.2) * 30));

/** share of the sample community with fewer reports than n, in percent */
export function betterThan(n: number): number {
  return Math.round((100 * COMMUNITY.filter((c) => c < n).length) / COMMUNITY.length);
}

const BIKE_KEY = 'colook-m-bike';
const SEEN_KEY = 'colook-m-bikes-seen';
let riding: string | null = (() => {
  try {
    return localStorage.getItem(BIKE_KEY);
  } catch {
    return null;
  }
})();
const bikeListeners = new Set<() => void>();

export function useRiding(): string | null {
  return useSyncExternalStore(
    (l) => {
      bikeListeners.add(l);
      return () => bikeListeners.delete(l);
    },
    () => riding,
  );
}

export function ride(id: string) {
  riding = id;
  try {
    localStorage.setItem(BIKE_KEY, id);
  } catch {
    /* in memory only */
  }
  bikeListeners.forEach((l) => l());
}

/** how many unlocks you have already been told about; the hazards screen announces the rest */
export function seenUnlocks(): number {
  try {
    return Number(localStorage.getItem(SEEN_KEY) || 0);
  } catch {
    return 0;
  }
}
export function markUnlocksSeen(n: number) {
  try {
    localStorage.setItem(SEEN_KEY, String(n));
  } catch {
    /* fine */
  }
}

/* ---------------- the sample week ---------------- */

/* a made-up week of riding around putnam avenue in cambridge, where the real rides were
   recorded (anqi's call, nov 29: the samples live where the rides are, so a flag, a report
   and the city's dashboard are one place), for the report screen, dated relative to today
   so it always reads as "this week". fixture data: labelled as a sample wherever it shows. */
/* some of the week has already gone to the city, so the dashboard at /city opens on a
   real queue rather than an empty one: three rows a planner has not looked at, one seen
   and one already being worked on with the line the city wrote back. every one of these
   rows shows "sample" wherever it appears, here and on the city's dashboard. the frames
   are real camera frames from the november rides, carried over so the planner's screen
   shows what a sent hazard actually looks like. every place is a corner on the cambridge
   plate, so each lands on the map. */
interface WeekSeed {
  tag: string;
  place: string;
  /** where the frame was taken, for a seed with a still */
  lat?: number;
  lon?: number;
  daysAgo: number;
  confirmations: number;
  sent?: boolean;
  status?: ReportStatus;
  cityNote?: string;
  still?: string;
  crash?: boolean;
  who?: string;
  toCity?: boolean;
  note?: string;
}

const WEEK_HAZARDS: WeekSeed[] = [
  {
    tag: 'vehicle in bike lane',
    place: 'putnam avenue at callender street', lat: 42.365803, lon: -71.113615,
    daysAgo: 1,
    confirmations: 7,
    sent: true,
    still: '/rides/r-2026-11-15-1413/e5.jpg',
    who: 'company vehicle',
    toCity: true,
    note: 'a delivery van parks here most mornings, in the lane, by the hydrant.',
  },
  {
    tag: 'door zone',
    place: 'callender street at putnam avenue', lat: 42.365561, lon: -71.11353,
    daysAgo: 1,
    confirmations: 9,
    sent: true,
    still: '/rides/r-2026-11-15-1413/e12.jpg',
    who: 'private car',
    crash: false,
  },
  { tag: 'pothole or surface defect', place: 'franklin street at bay street', lat: 42.367341, lon: -71.111758, daysAgo: 2, confirmations: 5, sent: true, still: '/rides/r-2026-11-15-1413/e38.jpg' },
  {
    tag: 'dangerous intersection',
    place: 'putnam avenue at kinnaird street', lat: 42.367862, lon: -71.113294,
    daysAgo: 5,
    confirmations: 11,
    sent: true,
    status: 'in progress',
    cityNote: 'the crossing is being reviewed with the vision zero team.',
    still: '/rides/r-2026-11-15-1413/e54.jpg',
    crash: true,
  },
  {
    tag: 'debris',
    place: 'putnam avenue at callender street', lat: 42.3654, lon: -71.11373,
    daysAgo: 6,
    confirmations: 6,
    sent: true,
    status: 'acknowledged',
    still: '/rides/r-2026-11-15-1409/e6.jpg',
  },
  { tag: 'door zone', place: 'mount auburn street at putnam avenue', daysAgo: 2, confirmations: 3 },
  { tag: 'vehicle in bike lane', place: 'massachusetts avenue at bow street', daysAgo: 3, confirmations: 4 },
  { tag: 'pothole or surface defect', place: 'river street at howard street', daysAgo: 4, confirmations: 3 },
  { tag: 'door zone', place: 'putnam avenue at surrey street', daysAgo: 5, confirmations: 2 },
  { tag: 'pothole or surface defect', place: 'western avenue at dodge street', daysAgo: 6, confirmations: 2 },
];

const dayLabel = (daysAgo: number) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
};

export function sampleWeek() {
  const hazards: MyHazard[] = WEEK_HAZARDS.map((h, i) => ({
    // a stable id, so what the city did with a sample-week report outlives midnight
    id: `wk-${i}`,
    tag: h.tag,
    place: h.place,
    date: dayLabel(h.daysAgo),
    confirmations: h.confirmations,
    status: h.sent ? h.status || 'sent' : 'draft',
    source: 'fixture',
    week: true,
    sentOn: h.sent ? dayLabel(Math.max(0, h.daysAgo - 1)) : undefined,
    channel: h.sent ? 'dashboard' : undefined,
    cityNote: h.cityNote,
    still: h.still,
    lat: h.lat,
    lon: h.lon,
    crash: h.crash,
    who: h.who,
    toCity: h.toCity,
    note: h.note,
  }));
  return { from: dayLabel(6), to: dayLabel(0), rides: 6, km: 17.2, hazards };
}

/* other riders' reports for the community map (anqi's call, nov 28: the map is mostly
   what other riders sent, together). made up for the studio and labelled as samples
   wherever they show: counts and places only, never a rider, a route or a name. all of
   them around putnam avenue in cambridge, on corners the cambridge plate has (nov 29). */
const OTHER_RIDERS: { tag: string; place: string; daysAgo: number; riders: number; status: ReportStatus; cityNote?: string }[] = [
  { tag: 'vehicle in bike lane', place: 'massachusetts avenue at hancock street', daysAgo: 2, riders: 18, status: 'acknowledged' },
  { tag: 'close pass', place: 'western avenue at howard street', daysAgo: 3, riders: 11, status: 'sent' },
  { tag: 'door zone', place: 'putnam avenue at flagg street', daysAgo: 4, riders: 8, status: 'sent' },
  {
    tag: 'dangerous intersection',
    place: 'western avenue at putnam avenue',
    daysAgo: 9,
    riders: 27,
    status: 'in progress',
    cityNote: 'a leading pedestrian and bike interval is being added to the signal.',
  },
  {
    tag: 'blocked or missing lane',
    place: 'mount auburn street at holyoke street',
    daysAgo: 12,
    riders: 15,
    status: 'resolved',
    cityNote: 'the construction barrier was moved off the bike lane.',
  },
  { tag: 'pothole or surface defect', place: 'river street at blackstone street', daysAgo: 6, riders: 9, status: 'acknowledged' },
  { tag: 'debris', place: 'magazine street at kelly road', daysAgo: 1, riders: 4, status: 'sent' },
  { tag: 'vehicle in bike lane', place: 'massachusetts avenue at plympton street', daysAgo: 1, riders: 21, status: 'sent' },
  { tag: 'door zone', place: 'putnam avenue at magee street', daysAgo: 3, riders: 6, status: 'sent' },
  { tag: 'close pass', place: 'putnam avenue at callender street', daysAgo: 5, riders: 12, status: 'acknowledged' },
  { tag: 'pothole or surface defect', place: 'river street at kinnaird street', daysAgo: 8, riders: 7, status: 'in progress' },
  { tag: 'dangerous intersection', place: 'mount auburn street at banks street', daysAgo: 10, riders: 19, status: 'sent' },
  { tag: 'vehicle in bike lane', place: 'western avenue at soden street', daysAgo: 2, riders: 24, status: 'acknowledged' },
  { tag: 'door zone', place: 'river street at cottage street', daysAgo: 7, riders: 5, status: 'resolved' },
];

export function communityReports(): MyHazard[] {
  return OTHER_RIDERS.map((c, i) => ({
    id: `cm-${i}`,
    tag: c.tag,
    place: c.place,
    date: dayLabel(c.daysAgo),
    confirmations: c.riders,
    status: c.status,
    source: 'fixture',
    sentOn: dayLabel(c.daysAgo),
    channel: 'dashboard',
    cityNote: c.cityNote,
  }));
}

/* the many riders on the community map (anqi's call, nov 29: picture thousands): made-up
   reports along real streets from scripts/build-crowd.py, loaded only by the map tab and
   labelled as samples there. counts and places only. */
interface Crowd {
  tags: string[];
  statuses: ReportStatus[];
  places: string[];
  rows: [number, number, number, number, number, number, number][];
}
let crowdCache: Promise<MyHazard[]> | null = null;
export function loadCrowd(): Promise<MyHazard[]> {
  if (!crowdCache)
    crowdCache = getJson<Crowd>('/plates/crowd.json').then((c) =>
      c.rows.map(([lat, lon, tag, riders, status, days, place], i) => ({
        id: `cr-${i}`,
        tag: c.tags[tag],
        place: c.places[place],
        date: dayLabel(days),
        confirmations: riders,
        status: c.statuses[status],
        source: 'fixture' as const,
        sentOn: dayLabel(days),
        channel: 'dashboard' as const,
        lat,
        lon,
        crowd: true,
      })),
    );
  return crowdCache;
}

/** every hazard the map shows: yours, plus this week's sample, older sample weeks dropped */
export function useAllHazards(): WithCity[] {
  const mine = useHazards();
  // what the city did with each, from its dashboard (cityActs.ts), laid over every row
  const acts = useCityActs();
  return useMemo(() => {
    const week = sampleWeek();
    const ids = new Set(week.hazards.map((h) => h.id));
    const own = mine.filter((h) => !h.id.startsWith('wk-') || ids.has(h.id));
    const have = new Set(own.map((h) => h.id));
    // the week's rows are made fresh each day; what was done to them (sent, a city note) is
    // kept beside them as a patch, like any fixture row
    return [...own, ...week.hazards.filter((h) => !have.has(h.id)).map((h) => ({ ...h, ...(saved.patch[h.id] || {}) })), ...communityReports()]
      .filter((h) => !h.removed)
      .map((h) => withCity(h, acts));
  }, [mine, acts]);
}

/* ---------------- the street behind every pin ---------------- */

/* every hazard opens on what the street looked like (anqi's call, nov 28: tapping a pin's
   drawing should show the real place, other riders' frames too). a hazard from your own
   flag carries its own frame. the sample rows, and anything without a frame, borrow one
   from anqi's november rides that fits the type, and say so wherever they show. the
   "other riders" frames are the same kind of stand-in: the counts are the hazard's, the
   pictures are hers. real frames from other riders would need their consent and faces and
   plates blurred before they could show here (the design system keeps another rider's
   footage off the screen). */



/** yours, or another rider's. the reference sample's older rows stand for other riders'
 *  reports (anqi's call, nov 28: the report tab lists only yours, the map shows everyone's);
 *  the sample week is yours */
export const isMine = (h: MyHazard) => h.source !== 'fixture' || !!h.week;

/* a report of yours with no frame (placed by hand, or a ride without the camera) has no
   photo, and never borrows a stand-in as if it were the rider's (dec 13 walk). anything
   that draws its src gets this plain tile, which says so. */
const NO_PHOTO =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 400'%3E%3Crect width='300' height='400' fill='%23f6fcfe'/%3E%3Ctext x='150' y='206' text-anchor='middle' font-family='Arial' font-size='22' font-weight='700' fill='%234c5aa2'%3Eno photo%3C/text%3E%3C/svg%3E"; // brand-ok: a tile in two of the six stops, for screens that draw any src

/** the frame a hazard opens on, and whether it is a stand-in from anqi's own rides. `none`:
 *  the rider's own report has no photo; src is then the "no photo" tile */
export function photoOf(h: MyHazard): { src: string; sample: boolean; none?: boolean; line?: string; near?: number; on?: string } {
  if (h.photo) return { src: h.photo, sample: false };
  if (h.still) return { src: h.still, sample: h.source === 'fixture' };
  // a sample report shows a real frame only where one of its kind was taken (frames.ts)
  const f = h.source === 'fixture' ? framesNear(h.lat, h.lon, h.tag)[0] : undefined;
  if (f) return { src: f.src, sample: true, line: f.line, near: Math.round(f.d), on: f.on };
  return { src: NO_PHOTO, sample: h.source === 'fixture', none: true };
}

/** a photo the rider picked, made small enough to keep in this browser */
export function shrinkPhoto(file: File, max = 720): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('not an image'));
    };
    img.src = url;
  });
}

/** the copy of a photo that leaves the phone: faces and plates blurred, from the unit's own
 *  detector boxes (scripts/blur-frames.py; nov 30). anyone but the rider who took it, the
 *  city and other riders, only ever sees this copy */
export const shared = (src: string) => src.replace(/\.jpg$/, '.blur.jpg');
export function sharedPhotoOf(h: MyHazard): ReturnType<typeof photoOf> {
  const p = photoOf(h);
  return { ...p, src: shared(p.src) };
}

/** the frames of the other riders who saw the same hazard (up to four): only real frames of
 *  that kind taken near it (frames.ts), never a frame from somewhere else */
export function othersPhotos(h: MyHazard): string[] {
  const own = photoOf(h).src;
  const list = framesNear(h.lat, h.lon, h.tag).map((f) => f.src).filter((x) => x !== own);
  const n = Math.min(4, Math.max(0, h.confirmations - 1), list.length);
  return list.slice(0, n);
}


/** the nearest lidar return within two seconds of a moment, leaving out the rays that
 *  always see the rider (lidar.ts) and anything under 0.3 m; metres, or null */
export function nearestAround(ride: Ride, t: number): number | null {
  const g = ride.lidarGram;
  if (!g) return null;
  const self = selfRays(g.grid);
  let near: number | null = null;
  for (let k = Math.floor((t - 2) / g.dt); k <= Math.floor((t + 2) / g.dt); k++) {
    (g.grid[k] || []).forEach((dm, i) => {
      if (dm > 3 && !self[i] && (near === null || dm / 10 < near)) near = dm / 10;
    });
  }
  return near;
}

/** what the unit's own data points to at a flag: a jolt reads as the road surface, a
 *  vehicle the camera tracked passing close as a close pass. a suggestion only: the rider
 *  picks. */
export function suggestFor(ride: Ride, e: RideEvent): { tag: string; why: string } | null {
  if (e.readout.jolt >= 0.5) return { tag: 'pothole or surface defect', why: `a ${e.readout.jolt} g jolt at the flag` };
  const near = nearestAround(ride, e.t);
  const vehicle = (ride.tracks?.tracks || []).some((tr) => ['car', 'truck', 'bus'].includes(tr.cls) && tr.boxes.some((b) => Math.abs(b[0] - e.t) < 2));
  if (near !== null && near < 1.2 && vehicle) return { tag: 'close pass', why: `a vehicle on camera, ${near.toFixed(1)} m away on the lidar` };
  return null;
}
