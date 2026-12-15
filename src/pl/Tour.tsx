import { useEffect, useRef, useState, type RefObject } from 'react';
import { HASH_ROUTES, hrefFor, routeOf } from '../lib/hrefFor';
import { guideFor, type GuideAct } from './guides';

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
  const [ptr, setPtr] = useState<{ x: number; y: number; press: boolean; tip?: string } | null>(null);
  const run = useRef(0);
  // the screen the device is on, for its guide
  const [route, setRoute] = useState(start.split(/[?&]tour=/)[0]);
  const [gAt, setGAt] = useState<number | null>(null);
  const [gPlaying, setGPlaying] = useState(false);
  const guide = guideFor(device, route);
  useEffect(() => {
    const t = window.setInterval(() => {
      try {
        const w = frame.current?.contentWindow;
        if (w && w.document.querySelector('#root > *')) setRoute(routeOf(w));
      } catch {
        /* another origin */
      }
    }, 400);
    return () => window.clearInterval(t);
  }, [frame]);
  // a new screen: its own guide, from the top
  const gKey = guide?.key || '';
  useEffect(() => {
    setGAt(null);
    if (!playing) setPtr(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gKey]);
  // the pointer left resting on a guide's thing goes when the person scrolls or touches the app
  const resting = !!ptr && !playing && !gPlaying;
  useEffect(() => {
    if (!resting) return;
    const w = frame.current?.contentWindow;
    if (!w) return;
    const clear = () => setPtr(null);
    const opts = { capture: true, once: true } as const;
    w.addEventListener('wheel', clear, opts);
    w.addEventListener('pointerdown', clear, opts);
    w.addEventListener('touchmove', clear, opts);
    return () => {
      w.removeEventListener('wheel', clear, opts);
      w.removeEventListener('pointerdown', clear, opts);
      w.removeEventListener('touchmove', clear, opts);
    };
  }, [resting, frame]);

  const toOther = (n: number, play: boolean) => {
    const s = STEPS[n - 1];
    const p = s.start + (s.start.includes('?') ? '&' : '?') + `tour=${n}${play ? '&play=1' : ''}`;
    window.location.href = hrefFor(p);
  };

  /** point at a control in the device, from the page round it */
  const pointAt = async (el: HTMLElement, press: boolean, tip?: string) => {
    const f = frame.current;
    if (!f) return;
    // a tall thing shows its top; anything else comes to the middle
    const vh = el.ownerDocument.defaultView?.innerHeight || 800;
    el.scrollIntoView({ block: el.getBoundingClientRect().height > vh * 0.7 ? 'start' : 'center', behavior: 'smooth' });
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
    const y = fr.top + Math.max(12, Math.min(r.top + Math.min(r.height / 2, 40), (f.offsetHeight || fr.height) - 12)) * k;
    setPtr({ x, y, press: false, tip });
    await sleep(700);
    if (press) {
      setPtr({ x, y, press: true, tip });
      await sleep(220);
      el.click();
      await sleep(260);
      setPtr({ x, y, press: false, tip });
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
      await pointAt(el, !!a.press, s.title);
      await sleep(a.rest ?? 1000);
    }
    return run.current === me;
  };

  /** one of the guide's things on this screen: point at it, with its line */
  const guideStep = async (i: number, me: number): Promise<boolean> => {
    const g = guide;
    const w = frame.current?.contentWindow;
    if (!g || !w) return false;
    setGAt(i);
    const st = g.steps[i];
    let shown = false;
    for (const a of st.acts as GuideAct[]) {
      if (run.current !== me) return false;
      const el = await waitFor(() => a.find(w.document), a.optional ? 600 : 2500);
      if (run.current !== me) return false;
      if (!el) continue;
      await pointAt(el, !!a.press, st.tip);
      shown = true;
      await sleep(a.rest ?? 300);
    }
    return shown && run.current === me;
  };
  const showGuide = async (from: number | null) => {
    if (!guide) return;
    const me = ++run.current;
    setPlaying(false);
    if (from !== null) {
      setGPlaying(false);
      await guideStep(from, me);
      return;
    }
    setGPlaying(true);
    for (let i = 0; i < guide.steps.length; i++) {
      if (run.current !== me) return;
      await guideStep(i, me);
      await sleep(2200);
    }
    if (run.current === me) {
      setGPlaying(false);
      setPtr(null);
    }
  };

  const playFrom = async (n: number, auto: boolean) => {
    const me = ++run.current;
    setGPlaying(false);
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
    setGPlaying(false);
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

  const guideEl = guide ? (
    <section className={`pl-guide pl-guide--${layout}`} aria-label={`a guide to this screen: ${guide.name}`}>
      <div className="pl-guide__head">
        <span className="pl-guide__name">
          <span className="pl-lbl">this screen</span>
          <span className="pl-guide__title">{guide.name}</span>
        </span>
        {gPlaying ? (
          <button type="button" className="pl-btn2 pl-btn--s" onClick={stop}>
            stop
          </button>
        ) : (
          <button type="button" className="pl-btn2 pl-btn--s pl-guide__show" onClick={() => showGuide(null)}>
            <svg width="9" height="11" viewBox="0 0 10 12" aria-hidden>
              <path d="M1 1 L9 6 L1 11 Z" />
            </svg>
            show me
          </button>
        )}
      </div>
      {layout === 'column' ? <p className="pl-cap pl-guide__line">{guide.line}</p> : null}
      <ol className="pl-guide__steps">
        {guide.steps.map((g, i) => (
          <li key={guide.key + i}>
            <button type="button" className={`pl-guide__step${gAt === i ? ' pl-guide__step--on' : ''}`} onClick={() => showGuide(i)}>
              <span className="pl-guide__n">{'abc'[i]}</span>
              <span className="pl-guide__text">
                <span className="pl-guide__t">{g.title}</span>
                {layout === 'column' ? <span className="pl-cap">{g.tip}</span> : null}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  ) : null;

  const tipAt = ptr?.tip
    ? {
        left: Math.max(12, Math.min(ptr.x - 24, window.innerWidth - 272)),
        top: ptr.y + 26 + 70 > window.innerHeight ? ptr.y - 26 - 56 : ptr.y + 26,
      }
    : null;

  return (
    <>
      {layout === 'column' ? guideEl : null}
      <div className={`pl-tour pl-tour--${layout}`}>
        <div className="pl-tour__head">
          <span className="pl-lbl">the whole story</span>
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
                  {layout === 'column' && at === i + 1 ? <span className="pl-cap">{s.line}</span> : null}
                </span>
                <span className="pl-tour__dev">{s.device === 'phone' ? 'phone' : 'desk'}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      {layout === 'row' ? guideEl : null}
      {ptr ? <span className={`pl-pointer${ptr.press ? ' pl-pointer--press' : ''}`} style={{ left: ptr.x, top: ptr.y }} aria-hidden /> : null}
      {ptr?.tip && tipAt ? (
        <span className="pl-pointip" style={tipAt} role="status">
          {ptr.tip}
        </span>
      ) : null}
    </>
  );
}
