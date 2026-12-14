import { useEffect, useRef, useState, type RefObject } from 'react';
import { HASH_ROUTES, hrefFor, routeOf } from '../lib/hrefFor';

/* the walkthrough beside the devices (dec 14, anqi: "a walkthrough of the main workflow in
   words beside it, that can be clicked, or a 'watch a demo' that plays like a screen
   recording"). five steps, from a ride to the rider hearing back. a step clicked opens its
   screen in the device; "watch" plays all five in the real app: a pointer moves to each
   control and presses it, as a person would, and the device changes from phone to laptop
   and back where the story does. it is the live app, not a recording, so it never goes out
   of date; stop takes the controls back. */

export type Device = 'phone' | 'mac';

interface Act {
  /** the control to point at */
  find: (d: Document) => HTMLElement | null;
  /** press it, or only point */
  press?: boolean;
  /** when it is not there (already done), go here instead */
  else?: string;
  /** ms to rest after */
  rest?: number;
  /** only if it is there: skip it quickly when it is not */
  optional?: boolean;
}

export interface Step {
  device: Device;
  title: string;
  /** a word or two, for the row under the laptop */
  short: string;
  line: string;
  /** where the step starts, when it is not where the step before left off */
  start: string;
  /** the path the step before leaves the device on counts as its start */
  from?: RegExp;
  acts: Act[];
}

const RIDE = 'r-2026-11-15-1409';
const byText = (d: Document, sel: string, re: RegExp) => [...d.querySelectorAll<HTMLElement>(sel)].find((e) => re.test(e.textContent || '')) || null;
const live = (e: HTMLElement | null) => (e && !(e as HTMLButtonElement).disabled ? e : null);

export const STEPS: Step[] = [
  {
    device: 'phone',
    title: 'a ride comes off the unit',
    short: 'a ride',
    line: 'the handlebar unit noticed 45 moments on the way to class',
    start: '/m/rides',
    acts: [{ find: (d) => byText(d, '.pl-ridecard__open', /hingham street/), press: true, rest: 1600 }],
  },
  {
    device: 'phone',
    title: 'co-look suggests what to report',
    short: 'suggestions',
    line: 'the few moments worth sending, each with how sure it is',
    start: `/m/rides/${RIDE}`,
    from: new RegExp(`/m/rides/${RIDE}`),
    acts: [
      { find: (d) => d.querySelector('.pl-figs'), rest: 1200 },
      { find: (d) => live(d.querySelector<HTMLElement>('.pl-ride__worth .pl-btn')), press: true, else: `/m/report?ride=${RIDE}`, rest: 1800 },
    ],
  },
  {
    device: 'phone',
    title: 'one tap sends them',
    short: 'one tap',
    line: 'to the city’s dashboard, faces and plates blurred',
    start: `/m/report?ride=${RIDE}`,
    from: /\/m\/report\?ride=/,
    acts: [{ find: (d) => live(d.querySelector<HTMLElement>('.pl-review__foot .pl-btn')), press: true, else: '/m/report', rest: 2000 }],
  },
  {
    device: 'mac',
    title: 'a planner weighs the evidence',
    short: 'the evidence',
    line: 'reports grouped into one place, with what argues against it',
    start: '/city',
    acts: [
      { find: (d) => byText(d, '.pl-table tbody tr', /a report from this phone/) || d.querySelector('.pl-table tbody tr'), press: true, rest: 900 },
      { find: (d) => byText(d, '.pl-sugg .pl-btn', /review the evidence/), press: true, rest: 1800 },
      { find: (d) => d.querySelector('.pl-case__against'), rest: 1600 },
    ],
  },
  {
    device: 'mac',
    title: 'one decision tells every rider',
    short: 'the decision',
    line: 'sent to planning; each rider behind it hears',
    start: '/city',
    from: /\/city\?place=/,
    acts: [
      // opened on its own: first to the place from the queue
      { find: (d) => (d.querySelector('.pl-decide') ? null : byText(d, '.pl-table tbody tr', /a report from this phone/) || d.querySelector('.pl-table tbody tr')), press: true, optional: true, rest: 700 },
      { find: (d) => byText(d, '.pl-sugg .pl-btn', /review the evidence/), press: true, optional: true, rest: 1600 },
      { find: (d) => byText(d, '.pl-decide .pl-btn', /send to planning/), press: true, optional: true, rest: 1400 },
      { find: (d) => d.querySelector('.pl-tell--done'), rest: 1800 },
    ],
  },
  {
    device: 'phone',
    title: 'the rider hears back',
    short: 'the reply',
    line: 'on the phone: the city’s reply, on their report',
    start: '/m/report',
    acts: [{ find: (d) => d.querySelector('.pl-said'), rest: 2600 }],
  },
];

/** move a device's app to a path, through its own router, without reloading it */
function go(w: Window, path: string) {
  if (HASH_ROUTES) w.location.hash = path;
  else {
    w.history.pushState({}, '', path);
    w.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }
}

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
async function waitFor<T>(f: () => T | null, ms = 6000): Promise<T | null> {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    const v = f();
    if (v) return v;
    await sleep(120);
  }
  return null;
}

/** the tour's place in the address of the page round the device: ?tour=n, &play=1 */
export function tourOf(start: string): { at: number | null; play: boolean } {
  const q = new URLSearchParams(start.split('?')[1] || '');
  const n = Number(q.get('tour'));
  return { at: q.has('tour') && n >= 1 && n <= STEPS.length ? n : null, play: q.has('play') };
}

/** the steps beside a device, and the pointer over it */
export function Tour({ device, frame, start, layout }: { device: Device; frame: RefObject<HTMLIFrameElement>; start: string; layout: 'column' | 'row' }) {
  const first = tourOf(start);
  const [at, setAt] = useState<number | null>(first.at);
  const [playing, setPlaying] = useState(false);
  const [ptr, setPtr] = useState<{ x: number; y: number; press: boolean } | null>(null);
  const run = useRef(0);

  const toOther = (n: number, play: boolean) => {
    const s = STEPS[n - 1];
    const p = s.start + (s.start.includes('?') ? '&' : '?') + `tour=${n}${play ? '&play=1' : ''}`;
    window.location.href = hrefFor(p);
  };

  /** point at a control in the device, from the page round it */
  const pointAt = async (el: HTMLElement, press: boolean) => {
    const f = frame.current;
    if (!f) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    // wait for the scroll to come to rest before measuring
    let last = -1;
    for (let i = 0; i < 20; i++) {
      await sleep(90);
      const t = el.getBoundingClientRect().top;
      if (Math.abs(t - last) < 0.5) break;
      last = t;
    }
    const fr = f.getBoundingClientRect();
    const k = fr.width / (f.offsetWidth || fr.width);
    const r = el.getBoundingClientRect();
    const x = fr.left + (r.left + Math.min(r.width / 2, 120)) * k;
    const y = fr.top + (r.top + Math.min(r.height / 2, 40)) * k;
    setPtr({ x, y, press: false });
    await sleep(700);
    if (press) {
      setPtr({ x, y, press: true });
      await sleep(220);
      el.click();
      await sleep(260);
      setPtr({ x, y, press: false });
    }
  };

  /** play one step in this device; true when it ran to the end */
  const playStep = async (n: number, me: number): Promise<boolean> => {
    const s = STEPS[n - 1];
    const w = await waitFor(() => frame.current?.contentWindow || null);
    if (!w || run.current !== me) return false;
    // wait for the app inside to be up
    await waitFor(() => (w.document.querySelector('#root > *') ? true : null));
    const here = routeOf(w);
    if (here !== s.start && !(s.from && s.from.test(here))) {
      go(w, s.start);
      await sleep(900);
    }
    for (const a of s.acts) {
      if (run.current !== me) return false;
      const el = await waitFor(() => a.find(w.document), a.optional ? 1200 : a.else ? 2500 : 5000);
      if (run.current !== me) return false;
      if (!el) {
        if (a.else) {
          go(w, a.else);
          await sleep(1200);
        }
        continue;
      }
      await pointAt(el, !!a.press);
      await sleep(a.rest ?? 1000);
    }
    return run.current === me;
  };

  const playFrom = async (n: number, auto: boolean) => {
    const me = ++run.current;
    setPlaying(auto);
    for (let k = n; k <= STEPS.length; k++) {
      if (run.current !== me) return;
      if (STEPS[k - 1].device !== device) {
        toOther(k, auto);
        return;
      }
      setAt(k);
      const done = await playStep(k, me);
      if (!done || !auto) break;
    }
    if (run.current === me) {
      setPlaying(false);
      setPtr(null);
    }
  };

  const stop = () => {
    run.current++;
    setPlaying(false);
    setPtr(null);
  };

  // arriving from the other device mid-tour: carry on
  useEffect(() => {
    if (first.at) {
      const t = window.setTimeout(() => playFrom(first.at!, first.play), 900);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div className={`pl-tour pl-tour--${layout}`}>
        <div className="pl-tour__head">
          <span className="pl-lbl">how it works</span>
          {playing ? (
            <button type="button" className="pl-btn2 pl-btn--s" onClick={stop}>
              stop
            </button>
          ) : (
            <button type="button" className="pl-btn pl-btn--s" onClick={() => playFrom(at && at < STEPS.length ? at : 1, true)}>
              <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden>
                <path d="M1 1 L9 6 L1 11 Z" />
              </svg>
              {at && at > 1 && at < STEPS.length ? 'play from here' : 'watch a demo'}
            </button>
          )}
        </div>
        <ol className="pl-tour__steps">
          {STEPS.map((s, i) => (
            <li key={i}>
              <button type="button" className={`pl-tour__step${at === i + 1 ? ' pl-tour__step--on' : ''}`} onClick={() => playFrom(i + 1, false)}>
                <span className="pl-tour__n">{i + 1}</span>
                <span className="pl-tour__text">
                  <span className="pl-tour__title">{layout === 'row' ? s.short : s.title}</span>
                  {layout === 'column' ? <span className="pl-cap">{s.line}</span> : null}
                </span>
                <span className="pl-tour__dev">{s.device === 'phone' ? 'phone' : 'desk'}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      {ptr ? <span className={`pl-pointer${ptr.press ? ' pl-pointer--press' : ''}`} style={{ left: ptr.x, top: ptr.y }} aria-hidden /> : null}
    </>
  );
}
