import { useEffect, useState } from 'react';
import type { ReportStatus } from '../data/types';
import { dateValue, today, type MyHazard } from './store';

/* what the city does with a report, and what the rider sees of it (anqi's call, nov 30:
   show the city's feedback on the phone: that the city looked at it, a thumbs up). the
   planner's dashboard writes here; the phone reads it. the same browser stands in for a
   backend in this build, so a report backed on /city shows on the phone at once.

   dec 13 (the city walk): every act carries its own day (a reply written today says today
   on the phone and sorts to the top), a new reply keeps the earlier ones, and what the
   dashboard writes for many reports at once (a relook) goes with the status, never over a
   planner's reply. opening a report tells the rider nothing: "mark seen" does.

   for the sample reports the city's side is made up the same way every time, from the
   report's own status: anything past "sent" was seen the day after it went; some of those
   were backed. labelled sample wherever it shows. */

export interface CityAct {
  /** the day a planner marked it seen */
  seen?: string;
  /** the day a planner backed it */
  thumbs?: string;
  status?: ReportStatus;
  /** the day the status was set */
  statusOn?: string;
  /** a line that goes with the status, written by the dashboard (a relook), not a reply */
  statusNote?: string;
  /** the planner's latest line back to the riders */
  note?: string;
  /** the day that line was sent */
  noteOn?: string;
  /** the lines sent before it, oldest first: a new line never loses an old one */
  earlier?: { on: string; text: string }[];
}

const KEY = 'colook-city';
function read(): Record<string, CityAct> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, CityAct>;
  } catch {
    return {};
  }
}
let acts = read();
const listeners = new Set<() => void>();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(acts));
  } catch {
    /* kept for this visit */
  }
  listeners.forEach((f) => f());
}

/** what the city did with one report, as stored (undefined: nothing yet) */
export const cityActOf = (id: string): CityAct | undefined => acts[id];

/** the city does something with a report. a status or a line is dated the day it is given;
 *  a new line keeps the one before it */
export function cityAct(id: string, patch: Partial<CityAct>) {
  const was = acts[id] || {};
  const next: CityAct = { ...was, ...patch };
  if ('status' in patch && patch.status && patch.status !== was.status && !patch.statusOn) next.statusOn = today();
  if ('status' in patch && patch.status !== was.status && !('statusNote' in patch)) delete next.statusNote;
  if ('note' in patch && patch.note && patch.note !== was.note) {
    if (!patch.noteOn) next.noteOn = today();
    if (was.note) next.earlier = [...(was.earlier || []), { on: was.noteOn || was.statusOn || was.seen || today(), text: was.note }];
  }
  (Object.keys(next) as (keyof CityAct)[]).forEach((k) => next[k] === undefined && delete next[k]);
  acts = { ...acts, [id]: next };
  save();
}

/** put one report's city side back as it was (an undo); undefined clears it */
export function citySet(id: string, act: CityAct | undefined) {
  const next = { ...acts };
  if (act) next[id] = act;
  else delete next[id];
  acts = next;
  save();
}

export function clearCityActs() {
  acts = {};
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing kept */
  }
  listeners.forEach((f) => f());
}

export function useCityActs(): Record<string, CityAct> {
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

/* ---------------- inside the city: what riders never see ---------------- */

/* the planner's own working state (dec 13): which reports they have opened, who a report is
   assigned to, an internal note, a reply not sent yet, a place sent to planning, a push
   merged into another. kept apart from the acts above so nothing here can reach a phone. */
export interface DeskAct {
  /** the day a planner here first opened it (the rider is not told) */
  opened?: string;
  /** the team it is assigned to, from the desks' own names */
  assign?: string;
  /** an internal note */
  memo?: string;
  /** a line back to the riders, written and not sent yet */
  draft?: string;
  /** a place (key "place:<name>") sent to planning, and the day */
  planning?: string;
  /** this push was merged into that one (the same kind at the same place) */
  into?: string;
}

const DESK_KEY = 'colook-city-desk';
function readDesk(): Record<string, DeskAct> {
  try {
    return JSON.parse(localStorage.getItem(DESK_KEY) || '{}') as Record<string, DeskAct>;
  } catch {
    return {};
  }
}
let desk = readDesk();
const deskListeners = new Set<() => void>();

export function deskAct(id: string, patch: Partial<DeskAct>) {
  const next: DeskAct = { ...(desk[id] || {}), ...patch };
  (Object.keys(next) as (keyof DeskAct)[]).forEach((k) => (next[k] === undefined || next[k] === '') && delete next[k]);
  desk = { ...desk, [id]: next };
  if (!Object.keys(next).length) delete desk[id];
  try {
    localStorage.setItem(DESK_KEY, JSON.stringify(desk));
  } catch {
    /* kept for this visit */
  }
  deskListeners.forEach((f) => f());
}

export function useDeskActs(): Record<string, DeskAct> {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    deskListeners.add(f);
    return () => {
      deskListeners.delete(f);
    };
  }, []);
  return desk;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "nov 27" moved by some days, never past today */
export function dayAfter(label: string, n = 1): string {
  const v = Math.min(dateValue(label) + n, dateValue(today()));
  const d = new Date(v * 86400000 + 12 * 3600000);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

const hashOf = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
};

export interface WithCity extends MyHazard {
  /** the day a planner marked it seen */
  seenOn?: string;
  /** the day a planner backed it */
  thumbsOn?: string;
  /** the day its status was set, when the city set it */
  statusOn?: string;
  /** a line that goes with the status (a relook) */
  statusNote?: string;
  /** the day the city's latest line was sent */
  noteOn?: string;
  /** the city's earlier lines, oldest first */
  earlierNotes?: { on: string; text: string }[];
  /** the city's side here is made up (a sample row with nothing done to it on /city) */
  citySample?: boolean;
}

/** a report with the city's side laid over it: what a planner did on /city, else, for a
 *  sample, what the sample says */
export function withCity(h: MyHazard, all: Record<string, CityAct> = acts): WithCity {
  const a = all[h.id];
  if (a) {
    const status = a.status || (a.seen && h.status === 'sent' ? 'acknowledged' : h.status);
    return {
      ...h,
      status,
      cityNote: a.note ?? h.cityNote,
      seenOn: a.seen,
      thumbsOn: a.thumbs,
      statusOn: a.status ? a.statusOn : undefined,
      statusNote: a.status ? a.statusNote : undefined,
      noteOn: a.note ? a.noteOn : undefined,
      earlierNotes: a.earlier,
    };
  }
  if (!h.sentOn || h.channel === 'email' || h.status === 'sent') return h;
  // a sample past "sent": seen the day after; two in three backed two days on
  const r = hashOf(h.id);
  const sample = h.source === 'fixture';
  return {
    ...h,
    seenOn: dayAfter(h.sentOn, 1),
    thumbsOn: sample && r % 3 !== 1 ? dayAfter(h.sentOn, 2) : undefined,
    citySample: sample,
  };
}

export type CityEventKind = 'seen' | 'thumbs' | 'note' | 'working' | 'fixed' | 'closed';

export interface CityEvent {
  kind: CityEventKind;
  h: WithCity;
  date: string;
  text: string;
}

/** the city's side of your reports, newest first: what the phone shows under "from the city".
 *  each step carries its own day; a sample without one falls back to the last day the city
 *  is known to have touched it */
export function cityEvents(list: WithCity[]): CityEvent[] {
  const out: CityEvent[] = [];
  list.forEach((h) => {
    if (!h.sentOn) return;
    if (h.seenOn) out.push({ kind: 'seen', h, date: h.seenOn, text: 'a planner marked it seen' });
    if (h.thumbsOn) out.push({ kind: 'thumbs', h, date: h.thumbsOn, text: 'a planner backed it' });
    const later = h.thumbsOn || h.seenOn || h.sentOn;
    const on = h.statusOn || later;
    const why = h.statusNote ? `: ${h.statusNote}` : '';
    if (h.status === 'in progress') out.push({ kind: 'working', h, date: on, text: `being worked on${why}` });
    if (h.status === 'resolved') out.push({ kind: 'fixed', h, date: on, text: `fixed${why}` });
    if (h.status === 'closed without action') out.push({ kind: 'closed', h, date: on, text: `closed, no change${why}` });
    if (h.cityNote) out.push({ kind: 'note', h, date: h.noteOn || on, text: `the city wrote: ${h.cityNote}` });
  });
  const rank: Record<CityEventKind, number> = { fixed: 0, closed: 0, note: 1, working: 2, thumbs: 3, seen: 4 };
  return out.sort((a, b) => dateValue(b.date) - dateValue(a.date) || rank[a.kind] - rank[b.kind]);
}
