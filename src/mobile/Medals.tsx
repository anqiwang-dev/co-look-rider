import { useEffect, useRef, useState } from 'react';
import { cx } from '../lib/util';
import { MedalBadge, MedalRibbon, hangTop } from '../pl/MedalBadge';
import { SpinMedal } from '../pl/SpinMedal';
import { PER, STEPS, progressOf } from './points';

/* medals on the me tab (anqi's call, nov 29), after codoon, which gives every race its own
   medal: here every one carries the co-look bike, dressed for the occasion: candy
   colours, a christmas hat, new year's confetti, night lights. six placeholders for now;
   the designs and the events will change. the event medals are the one place colours
   outside the six stops are allowed, and each such colour is marked so the brand check
   lets it through. each is earned from what you have really done (your rides, your first
   send), worked out below; the rest wait for their day or their ride.

   dec 14 (anqi: "a bit smaller; show a count like 2 of 20, not every medal"): the medals
   that count are now the twenty point steps in points.ts, the same rule the report tab's
   bar uses. the first, "first report", wears anqi's candy medal (it was the first send);
   the rest are the co-look medal in five tiers of the brand blues and gold. the occasion
   medals (first ride, winter lights, new year, night rider, bike to work day) stay, apart
   from the twenty: one hangs on the wall once earned, and all are listed in "see all". */

export interface Medal {
  id: string;
  name: string;
  /** how it is earned, in a line */
  how: string;
  /** when, for the event ones */
  when?: string;
  theme: 'first' | 'candy' | 'christmas' | 'newyear' | 'night' | 'work' | 'step';
  /** a point medal's tier, 0 to 4, four medals to a tier */
  tier?: number;
}

export const MEDALS: Medal[] = [
  { id: 'first', name: 'first ride', how: 'ride once with the unit on the bar.', theme: 'first' },
  { id: 'candy', name: 'candy', how: 'send your first report to the city.', theme: 'candy' },
  { id: 'christmas', name: 'winter lights', how: 'ride in the week before christmas.', when: 'dec 20 to 26', theme: 'christmas' },
  { id: 'newyear', name: 'new year ride', how: 'ride on the first day of the year.', when: 'jan 1', theme: 'newyear' },
  { id: 'night', name: 'night rider', how: 'ride after dark with the unit on.', theme: 'night' },
  { id: 'work', name: 'bike to work day', how: 'ride to work on bike to work day.', when: 'in may', theme: 'work' },
];

/** one medal, drawn (dec 14, round 3): each its own enamel pin, its own shape and colours
 *  (medalArt.tsx) */
export function MedalArt({ medal, size = 96, locked = false }: { medal: Medal; size?: number; locked?: boolean }) {
  return <MedalBadge id={medal.id} size={size} locked={locked} />;
}

/* ---------------- what is earned, and how far along the rest are ---------------- */

/* dec 13 (after strava's trophy case and its challenges): an earned medal says so with its
   day ("earned nov 9"); the rest say when they can be had ("jan 1, not yet") and, under
   each, how to earn it, counted from the rider's real rides where that can be counted
   ("0 of 1 ride after dark"). grey alone could not say it: night rider and new year are
   black and white to begin with. */

/** what the shelf is told: the rider's own rides (never the fixture ride) and the first
 *  send to the city */
export interface MedalFacts {
  /** "nov 9, 2026", and the clock time it started, "08:05", once the ride is loaded */
  rides: { date: string; start?: string }[];
  /** the day of the first send, and whether that send is the sample week's */
  firstSend?: { date: string; sample: boolean };
}

interface MedalState {
  /** the day it was earned, "nov 9" */
  earned?: string;
  /** earned by the sample week, not by the rider */
  sample?: boolean;
  /** how far along, from real data: "0 of 1 ride after dark" */
  progress?: string;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "nov 15, 2026" as year, month (0 to 11) and day */
function parts(label: string): { y: number; m: number; d: number } | null {
  const x = /^([a-z]{3})\s+(\d{1,2}),?\s*(\d{4})?/.exec(label.trim());
  if (!x || MONTHS.indexOf(x[1]) < 0) return null;
  return { y: Number(x[3] || new Date().getFullYear()), m: MONTHS.indexOf(x[1]), d: Number(x[2]) };
}
const short = (p: { m: number; d: number }) => `${MONTHS[p.m]} ${p.d}`;
const order = (p: { y: number; m: number; d: number }) => p.y * 400 + p.m * 32 + p.d;

const RAD = Math.PI / 180;
/** civil dawn and dusk (the sun 6 degrees under the horizon) in cambridge, ma, as local
 *  clock hours, by the us naval observatory's almanac method. every ride so far is in
 *  cambridge or boston, and the importer writes each ride's start in local time */
function twilight(y: number, m: number, d: number): { dawn: number; dusk: number } {
  const lat = 42.37;
  const lngHour = -71.11 / 15;
  const n = Math.round((Date.UTC(y, m, d) - Date.UTC(y, 0, 0)) / 86400000);
  const utc = (rising: boolean) => {
    const t = n + ((rising ? 6 : 18) - lngHour) / 24;
    const mean = 0.9856 * t - 3.289;
    const l = (((mean + 1.916 * Math.sin(mean * RAD) + 0.02 * Math.sin(2 * mean * RAD) + 282.634) % 360) + 360) % 360;
    let ra = (((Math.atan(0.91764 * Math.tan(l * RAD)) / RAD) % 360) + 360) % 360;
    ra = (ra + Math.floor(l / 90) * 90 - Math.floor(ra / 90) * 90) / 15;
    const sinDec = 0.39782 * Math.sin(l * RAD);
    const cosDec = Math.cos(Math.asin(sinDec));
    const cosH = (Math.cos(96 * RAD) - sinDec * Math.sin(lat * RAD)) / (cosDec * Math.cos(lat * RAD));
    const h = (rising ? 360 - Math.acos(cosH) / RAD : Math.acos(cosH) / RAD) / 15;
    return (((h + ra - 0.06571 * t - 6.622 - lngHour) % 24) + 24) % 24;
  };
  let off = -5;
  try {
    off = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(Date.UTC(y, m, d, 12)))) - 12;
  } catch {
    /* eastern standard time */
  }
  return { dawn: (utc(true) + off + 24) % 24, dusk: (utc(false) + off + 24) % 24 };
}

/** a ride that started after dusk or before dawn */
function afterDark(r: { date: string; start?: string }): boolean {
  const p = parts(r.date);
  const hm = r.start && /^(\d{1,2}):(\d{2})$/.exec(r.start);
  if (!p || !hm) return false;
  const h = Number(hm[1]) + Number(hm[2]) / 60;
  const { dawn, dusk } = twilight(p.y, p.m, p.d);
  return h >= dusk || h < dawn;
}

const one = (n: number, what: string) => `${Math.min(n, 1)} of 1 ${what}`;

function stateOf(m: Medal, f: MedalFacts): MedalState {
  const dated = f.rides.map((r) => ({ r, p: parts(r.date) })).filter((x) => x.p) as { r: { date: string; start?: string }; p: { y: number; m: number; d: number } }[];
  dated.sort((a, b) => order(a.p) - order(b.p));
  const firstOf = (l: typeof dated) => (l.length ? short(l[0].p) : undefined);
  if (m.theme === 'first') {
    return { earned: firstOf(dated), progress: one(dated.length, 'ride with the unit') };
  }
  if (m.theme === 'candy') {
    const s = f.firstSend;
    return { earned: s ? s.date : undefined, sample: s?.sample, progress: one(s ? 1 : 0, 'report sent to the city') };
  }
  if (m.theme === 'christmas') {
    const l = dated.filter((x) => x.p.m === 11 && x.p.d >= 20 && x.p.d <= 26);
    return { earned: firstOf(l), progress: one(l.length, 'ride that week') };
  }
  if (m.theme === 'newyear') {
    const l = dated.filter((x) => x.p.m === 0 && x.p.d === 1);
    return { earned: firstOf(l), progress: one(l.length, 'ride that day') };
  }
  if (m.theme === 'night') {
    // the start time comes with each ride's own record: until then there is nothing to count
    if (!dated.some((x) => x.r.start)) return {};
    const l = dated.filter((x) => afterDark(x.r));
    return { earned: firstOf(l), progress: one(l.length, 'ride after dark') };
  }
  // bike to work day moves each may; the app has no date for it, so nothing to count
  return {};
}

const statusLine = (m: Medal, s: MedalState) => (s.earned ? `earned ${s.earned}${s.sample ? ', sample week' : ''}` : m.when ? `${m.when}, not yet` : 'not yet');

/* ---------------- the twenty point medals ---------------- */

export interface StepMedal extends Medal {
  at: number;
}

/** the twenty steps of points.ts as medals: the first wears the candy medal, the rest the
 *  co-look medal in their tier */
export const STEP_MEDALS: StepMedal[] = STEPS.map((s, i) => ({
  id: `step-${s.at}`,
  name: s.medal,
  how: `reach ${s.at} points.`,
  theme: i === 0 ? 'candy' : 'step',
  tier: Math.floor(i / 4),
  at: s.at,
}));

/** the occasion medals, apart from the twenty (the candy medal is now "first report") */
const OCCASIONS = MEDALS.filter((m) => m.theme !== 'candy');

/** what the wall is told: your points, and whether any of them are the sample week's */
export interface MedalPoints {
  points: number;
  /** some of the points come from the sample week's sends */
  sample: boolean;
}

const pointsLine = `a report sent to the city ${PER.sent} points, ${PER.acted} more once the city acts on it, a ride ${PER.rides}.`;

type Shown = { medal: Medal; state: MedalState; step?: StepMedal };

function stepState(m: StepMedal, points: number, nextAt: number | null): MedalState {
  if (points >= m.at) return { earned: 'earned' };
  return { progress: m.at === nextAt ? `${points} of ${m.at} points` : `at ${m.at} points` };
}

const stepStatus = (s: MedalState) => (s.earned ? 'earned' : s.progress || 'not yet');

/** what is struck into a medal's back: its name, in lines that fit, then earned or not */
function backLines(m: Medal, s: MedalState): string[] {
  const out: string[] = [];
  for (const w of m.name.split(' ')) {
    const last = out[out.length - 1];
    if (last && (last + ' ' + w).length <= 12) out[out.length - 1] = last + ' ' + w;
    else out.push(w);
  }
  return [...out.slice(0, 2), s.earned ? (s.earned === 'earned' ? 'earned' : `earned ${s.earned}`) : 'not yet'];
}



/** the shelf on the me tab (dec 14): the count, the points bar toward the next medal, and a
 *  wall of only what is earned and the next one or two, on the two wooden rods. "see all
 *  20" opens every medal, with how each is earned */
export function MedalShelf({ facts, points }: { facts: MedalFacts; points: MedalPoints }) {
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const pr = progressOf(points.points);
  const nextAt = pr.next ? pr.next.at : null;
  const occ: Shown[] = OCCASIONS.map((m) => ({ medal: m, state: stateOf(m, facts) }));
  const steps: Shown[] = STEP_MEDALS.map((m) => ({ medal: m, step: m, state: stepState(m, points.points, nextAt) }));
  const earnedSteps = steps.filter((x) => x.state.earned);
  const earnedOcc = occ.filter((x) => x.state.earned);
  // the wall: the latest four point medals earned, the occasions earned, then the next two
  const ahead = steps.filter((x) => !x.state.earned).slice(0, 2);
  const wall: Shown[] = [...earnedSteps.slice(-4), ...earnedOcc, ...ahead];
  const sel = [...steps, ...occ].find((x) => x.medal.id === open) || null;
  return (
    <div className="cl-md">
      {/* dec 14, late (anqi: fewer words; medals that look like medals): the count, the bar
          to the next one, and a case of what is earned and the next two, pressed pale */}
      <div className="pl-mdhead">
        <p className="pl-mdhead__n">
          <b>{pr.earned}</b>
          <span> / {pr.total}</span>
        </p>
        <p className="pl-mdhead__next">
          {pr.next ? (
            <>
              <b>{pr.toGo}</b> points to {pr.next.medal}
              {points.sample ? <span className="pl-cap"> · sample</span> : null}
            </>
          ) : (
            'every medal earned'
          )}
        </p>
      </div>
      <div className="cl-md-bar" role="img" aria-label={pr.next ? `${points.points} of ${pr.next.at} points to the next medal, ${pr.next.medal}` : `${points.points} points: every medal earned`}>
        <span className="cl-md-bar__fill" style={{ width: `${Math.round(pr.frac * 100)}%` }} />
      </div>
      {/* dec 15 (anqi: "奖牌我还是想有两根棍子挂在上面那种", and a picture of the old ones):
          each medal on two wide straps again, tucked behind its top; drag one to turn it */}
      <div className="pl-mdcase">
        {wall.map(({ medal: m, state: s }, i) => (
          <button key={m.id} type="button" className={cx('pl-mdcase__cell', !s.earned && 'pl-mdcase__cell--locked')} onClick={() => setOpen(m.id)} aria-haspopup="dialog" aria-label={`${m.name}, ${s.earned ? 'earned' : 'not yet'}`}>
            <span className="pl-mdhang" style={{ animationDelay: `${-i * 1.4}s` }}>
              <MedalRibbon id={m.id} locked={!s.earned} w={44} />
              <SpinMedal id={m.id} size={64} locked={!s.earned} lines={backLines(m, s)} className="pl-mdhang__medal" style={{ marginTop: -Math.round((hangTop(m.id) * 64) / 120 + 10) }} />
            </span>
            <span className="pl-mdcase__name">{m.name}</span>
          </button>
        ))}
      </div>
      <p className="cl-md-all__go">
        <button type="button" className="cl-link cl-md-all__open" onClick={() => setAll(true)} aria-haspopup="dialog">
          see all {pr.total}
        </button>
      </p>
      {all ? <AllMedals steps={steps} occ={occ} points={points.points} onOpen={(id) => setOpen(id)} onClose={() => setAll(false)} /> : null}
      {sel ? <MedalSheet medal={sel.medal} state={sel.state} status={sel.step ? stepStatus(sel.state) : statusLine(sel.medal, sel.state)} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

/** every medal, compact: the twenty with the points each needs, then the occasions */
function AllMedals({ steps, occ, points, onOpen, onClose }: { steps: Shown[]; occ: Shown[]; points: number; onOpen: (id: string) => void; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const row = ({ medal: m, state: s, step }: Shown) => (
    <li key={m.id}>
      <button type="button" className={cx('cl-md-line', !s.earned && 'cl-md-line--locked')} onClick={() => onOpen(m.id)} aria-haspopup="dialog">
        <MedalArt medal={m} size={34} locked={!s.earned} />
        <span className="cl-md-line__text">
          <span className="cl-md-line__name">{m.name}</span>
          <span className="cl-sv-label">{step ? `${step.at} points` : m.how.replace(/\.$/, '')}</span>
        </span>
        <span className={cx('cl-md-line__state', s.earned && 'cl-md-line__state--earned')}>{s.earned ? (step ? 'earned' : `earned ${s.earned}`) : step && s.progress?.includes(' of ') ? s.progress.replace(' points', '') : 'not yet'}</span>
      </button>
    </li>
  );
  return (
    <div className="cl-sv-sheet cl-sv-sheet--over cl-md-all" role="dialog" aria-modal="true" aria-label="all medals">
      <div className="cl-sv-sheet__in cl-sv">
        <p className="cl-sv-sheet__top">
          <span className="cl-sv-label">all medals</span>
          <button ref={close} type="button" className="cl-sv-sheet__close" onClick={onClose}>
            close
          </button>
        </p>
        <section className="cl-sv-panel">
          <p className="subheading cl-sv-h2">
            the {steps.length} <span className="cl-sv-label">{points} points so far</span>
          </p>
          <p className="cl-sv-label cl-md-all__rule">{pointsLine}</p>
          <ol className="cl-md-lines">{steps.map(row)}</ol>
        </section>
        <section className="cl-sv-panel">
          <p className="subheading cl-sv-h2">
            for the day <span className="cl-sv-label">apart from the {steps.length}</span>
          </p>
          <ol className="cl-md-lines">{occ.map(row)}</ol>
        </section>
      </div>
    </div>
  );
}

/** one medal, big, over the page: what it is, whether it is earned, and how */
function MedalSheet({ medal, state, status, onClose }: { medal: Medal; state: MedalState; status: string; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const earned = !!state.earned;
  const step = medal.id.startsWith('step-');
  return (
    <div className="cl-sv-sheet cl-sv-sheet--over cl-md-sheet" role="dialog" aria-modal="true" aria-label={medal.name}>
      <div className="cl-sv-sheet__in cl-sv">
        <p className="cl-sv-sheet__top">
          <span className="cl-sv-label">medals</span>
          <button ref={close} type="button" className="cl-sv-sheet__close" onClick={onClose}>
            close
          </button>
        </p>
        <section className="cl-sv-panel cl-md-sheet__body">
          <span className={cx('cl-md-sheet__art pl-mdbig', !earned && 'cl-md-sheet__art--locked')}>
            <MedalRibbon id={medal.id} locked={!earned} w={92} />
            <SpinMedal id={medal.id} size={140} locked={!earned} lines={backLines(medal, state)} spinOnTap spinOnShow={earned} className="pl-mdbig__medal" style={{ marginTop: -Math.round((hangTop(medal.id) * 140) / 120 + 20) }} />
          </span>
          <p className="cl-sv-label pl-spin__hint">drag it round, or tap to spin it</p>
          <p className="heading cl-md-sheet__name">{medal.name}</p>
          <p className={cx('cl-md-sheet__status', earned && 'cl-md-sheet__status--earned')}>{status}</p>
          <p className="cl-md-how">{medal.how}</p>
          {step ? <p className="cl-sv-label cl-md-sheet__progress">{pointsLine}</p> : null}
          {!step && !earned && state.progress ? <p className="cl-sv-label cl-md-sheet__progress">so far: {state.progress}</p> : null}
          {state.sample ? <p className="meta cl-sv-label cl-md-sheet__fine">earned by a send in the sample week, a fixture: it stays when you clear your data.</p> : null}
        </section>
      </div>
    </div>
  );
}
