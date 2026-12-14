import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import './unit-line.css';
import { useLocation } from 'react-router-dom';
import { cx } from '../lib/util';
import { TextLink } from '../components/TextLink';
import { useRideIndex, type RideEntry } from './store';
import { SETUP_STEPS, setSetupDone, useSetup, type SetupStep } from './settings';
import type { UnitSpot } from './UnitModel';
import './fix-me.css';

// three.js and the model load only here, in their own chunk
const UnitModel = lazy(() => import('./UnitModel'));

/* your unit: the device page, reached from the line mark at the top and from the unit card
   on the me tab. dec 13 (anqi): the team's blender renders in place of the sketches (front
   and back, the unit taken apart, the unit on a bar), the steps on the bike as small moving
   drawings rather than lines of text, and after a ride, the street the camera filmed.
   dec 13, later (after garmin's device page and the wahoo and hammerhead first-run
   screens): what the phone knows of the unit, then a set up checklist a new owner ticks
   off, before the steps on the bike. every fact here is from unit/README.md and
   unit/HARDWARE.md: no screen, no buzzer in the unit built so far, two buttons on the back
   of the case. what only the unit could say (its battery, its software) says so.
   dec 14 (anqi): none of the earlier renders. at the top, anqi's v14 case model in 3d, in the
   blue aluminium of her render r01, turning; a tap takes it apart along the parts manifest
   and numbers the parts as the list below does. on the bike, r01 itself, cut out of its
   white ground. the after-a-ride film is gone; the line-drawing steps stay. */

const DEVICE = '/device/';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "nov 15, 2026" as a number to order by */
function dayOf(label: string): number {
  const x = /^([a-z]{3})\s+(\d{1,2}),?\s*(\d{4})?/.exec(label.trim());
  if (!x) return 0;
  return Number(x[3] || 0) * 400 + MONTHS.indexOf(x[1]) * 32 + Number(x[2]);
}

/** the newest real ride in the ride index (the fixture ride left out): every ride the app
 *  has came off the unit, so this is the last one that did. "nov 15", or null */
export function lastRideOff(index: RideEntry[] | null): string | null {
  const real = (index || []).filter((e) => !e.fixture);
  if (!real.length) return null;
  const last = real.reduce((a, b) => (dayOf(b.date) > dayOf(a.date) || (dayOf(b.date) === dayOf(a.date) && b.id > a.id) ? b : a));
  return last.date.replace(/,?\s*\d{4}$/, '');
}

/** where WebGL can run; where it cannot, the stills of the same model stand in */
function canGl(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** the unit in 3d: it turns slowly; a tap on it, or on "take it apart", moves each part out
 *  along anqi's manifest, and once apart the parts carry the numbers of the list below.
 *  until the model is in (and where WebGL cannot run) two stills of the same model stand
 *  in, together and apart, rendered from it on a clear ground */
function Unit3D() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>(() => (canGl() ? 'loading' : 'failed'));
  const toggle = () => setOpen((o) => !o);
  return (
    <div className={cx('cl-un3d', open && 'cl-un3d--open', state === 'ready' && 'cl-un3d--ready')}>
      <div className="cl-un3d__box">
        {state !== 'ready' ? (
          <button type="button" className="cl-un3d__stills" onClick={toggle} aria-pressed={open} aria-label={open ? 'the unit taken apart. tap to put it back together' : 'the unit. tap to take it apart'}>
            <img className="cl-un3d__still cl-un3d__still--shut" src={DEVICE + 'unit-v14-shut.webp'} alt="" />
            <img className="cl-un3d__still cl-un3d__still--open" src={DEVICE + 'unit-v14-open.webp'} alt="" />
          </button>
        ) : null}
        {state !== 'failed' ? (
          <Suspense fallback={null}>
            <UnitModel src={DEVICE + 'unit-v14.gltf.json'} open={open} spots={SPOTS_3D} onToggle={toggle} onReady={() => setState('ready')} onFail={() => setState('failed')} />
          </Suspense>
        ) : null}
      </div>
      <p className="cl-un3d__acts">
        <TextLink onClick={toggle} aria-pressed={open}>
          {open ? 'put it back together' : 'take it apart'}
        </TextLink>
        <span className="cl-sv-label">{open ? (state === 'ready' ? 'the numbers match the parts list below' : 'the parts are listed below') : 'or tap the unit'}</span>
      </p>
    </div>
  );
}

/* ---------------- set up ---------------- */

/* the five first-run steps, from unit/README.md ("riding" and "getting rides off") and the
   boot-order rule in unit/HARDWARE.md. the unit's own page is the dashboard colook_unit.py
   serves: a row per sensor with a dot that turns green, and a line at the top that reads
   "idle", or "rec" and the time while it records. */
const SETUP: Record<SetupStep, { title: string; line: string }> = {
  hotspot: {
    title: 'turn on your phone’s hotspot first',
    line: 'open the hotspot screen and keep it open. the unit only joins a hotspot that is awake when it starts.',
  },
  power: {
    title: 'power the unit, then wait about 90 seconds',
    line: 'it starts up and joins the hotspot. on this phone, open the unit’s page at 172.20.10.2:8800: when the lidar, camera, gps and motion sensor all show green, it is ready.',
  },
  mount: {
    title: 'mount it on the bar',
    line: 'the camera to the road, the two buttons toward you. if the mount changed, set the camera’s turn and the lidar’s angle on the unit’s page.',
  },
  record: {
    title: 'record a first ride',
    line: 'hold the left button about 1.5 seconds. the top of the unit’s page changes from “idle” to “rec” with the time counting up: it is recording. hold it again to stop; then it is safe to switch off.',
  },
  pull: {
    title: 'take the ride off the unit',
    line: 'a computer on the same wifi copies it off with the team’s pull script (unit/tools/pull_rides.sh). the unit stays on the bar and keeps its own copy. over a phone hotspot this takes about 20 minutes per hour of riding; home wifi is faster.',
  },
};

function SetUp() {
  const done = useSetup();
  const all = done.length === SETUP_STEPS.length;
  return (
    <section className="cl-sv-panel" id="set-up">
      <p className="subheading cl-sv-h2">
        set up{' '}
        <span className="cl-sv-label">
          {all ? `all ${SETUP_STEPS.length} done` : `${done.length} of ${SETUP_STEPS.length} done`}
        </span>
      </p>
      <ol className="cl-un-setup">
        {SETUP_STEPS.map((id, i) => {
          const on = done.includes(id);
          return (
            <li key={id} className={cx('cl-un-setup__step', on && 'cl-un-setup__step--done')}>
              <span className="cl-un-setup__n" aria-hidden>
                {i + 1}
              </span>
              <span className="cl-un-setup__text">
                <span className="ui-strong">{SETUP[id].title}</span>
                <span className="cl-sv-label">{SETUP[id].line}</span>
              </span>
              <span className="cl-un-setup__act">
                {on ? (
                  <TextLink quiet onClick={() => setSetupDone(id, false)} aria-label={`done. undo: ${SETUP[id].title}`}>
                    undo
                  </TextLink>
                ) : (
                  <TextLink onClick={() => setSetupDone(id, true)} aria-label={`done: ${SETUP[id].title}`}>
                    done
                  </TextLink>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ---------------- on the bike ---------------- */

/** one step on the bike, as the rider sees the unit from the saddle: the bar across, the
 *  case on it, the lidar on top, and the two buttons side by side on the back of the case
 *  (the back render shows them there). the button in use moves: a hold fills a ring round
 *  it, a press sends out a ripple. starting draws the lidar's sweep above it; stopping
 *  takes it away; a flag drops beside the case at a press. */
function Step({ n, button, act, side, children }: { n: number; button: 'left' | 'right'; act: 'start' | 'flag' | 'stop'; side: 'l' | 'r'; children: string }) {
  const ref = useRef<HTMLLIElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return setSeen(true);
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && setSeen(true), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const bx = button === 'left' ? 68 : 79;
  return (
    <li ref={ref} className={cx('cl-un-step', `cl-un-step--${side}`, seen && 'cl-un-step--in')}>
      <svg viewBox="0 0 120 70" className={cx('cl-un-bar', `cl-un-bar--${button}`, `cl-un-bar--${act === 'flag' ? 'press' : 'hold'}`, `cl-un-bar--${act}`)} aria-hidden>
        {/* the bar, its grips at either end */}
        <path className="cl-un-bar__line" d="M2 62 C30 58 44 57 60 57 C76 57 90 58 118 62" />
        <path className="cl-un-bar__grip" d="M3 61.8 L17 59.9 M103 59.9 L117 61.8" />
        {/* the two clamps, the case, the lidar on top */}
        <rect className="cl-un-bar__clamp" x="34" y="53" width="10" height="6" />
        <rect className="cl-un-bar__clamp" x="76" y="53" width="10" height="6" />
        <rect className="cl-un-bar__unit" x="24" y="28" width="72" height="26" />
        <rect className="cl-un-bar__lidar" x="42" y="19" width="26" height="9" />
        {act !== 'flag' ? (
          <g className="cl-un-bar__waves">
            <path d="M41 14 Q55 6 69 14" />
            <path d="M35 10 Q55 -1 75 10" />
          </g>
        ) : (
          <g className="cl-un-bar__flag">
            <path className="cl-un-bar__pole" d="M108 34 L108 58" />
            <polygon points="108,34 117,38 108,42" />
          </g>
        )}
        {/* the buttons on the back of the case: left starts and stops, right flags */}
        <circle className="cl-un-bar__btn cl-un-bar__btn--left" cx="68" cy="41" r="4" />
        <circle className="cl-un-bar__btn cl-un-bar__btn--right" cx="79" cy="41" r="4" />
        <circle className="cl-un-bar__ring" cx={bx} cy="41" r="8" pathLength={1} />
      </svg>
      <span className="cl-un-step__text">
        <span className="cl-un-step__n">{n}</span>
        <span className="ui">{children}</span>
      </span>
    </li>
  );
}

/* ---------------- inside ---------------- */

/* the parts, as text under the exploded render (its own captions are too small to read on
   a phone). from unit/HARDWARE.md, verified on the unit; the buzzers are in the case
   design and the render, not in the unit built so far. */
const PARTS: [string, string][] = [
  ['lidar (rplidar c1)', 'measures distance all the way round, about 10 turns a second'],
  ['ai camera (sony imx500)', 'films at 2028 by 1520, 25 frames a second, and boxes what it sees on the chip itself'],
  ['raspberry pi 5', 'the computer: runs the one program on the bike and keeps every ride on its 32 gb card'],
  ['gps and its antenna', 'where you are, once a second'],
  ['motion sensor (bno08x)', 'bumps and tilt, kept 50 times a second'],
  ['two buttons', 'on the back: left starts and stops a ride, right flags a moment'],
  ['usb board', 'carries the lidar to the pi'],
  ['lid and body', 'the case; the unit built so far is sealed'],
];

/* where each part's number sits on the real exploded render (dec 14, late, anqi: "not the
   line drawing; the real render for the inside"). the render is the team's r02 with its
   printed labels and leader lines taken out (unit-v14-exploded.webp, on a clear ground); its
   pixel box is 955 by 1695. the numbers follow PARTS; 9 is the planned buzzers and driver */
const SPOTS: [number, number, number][] = [
  [1, 676, 470],
  [2, 410, 922],
  [3, 872, 800],
  [4, 150, 440],
  [4, 24, 1104],
  [5, 112, 1176],
  [6, 142, 662],
  [7, 52, 1000],
  [8, 900, 52],
  [8, 908, 1400],
  [9, 840, 690],
  [9, 92, 870],
];

/* the same numbers on the 3d model, by the node names in enclosure/v14_parts_manifest.json:
   4 sits on the gps board and on its antenna, 8 on the lid and on the body, 9 on the
   buzzers and on their driver board (the uln2803a) */
const SPOTS_3D: UnitSpot[] = [
  { n: 1, parts: ['rplidar_c1'] },
  { n: 2, parts: ['ai_camera'] },
  { n: 3, parts: ['raspberry_pi_5'] },
  { n: 4, parts: ['gps_board'] },
  { n: 4, parts: ['gps_antenna'] },
  { n: 5, parts: ['bno085_imu'] },
  { n: 6, parts: ['button_1', 'button_2'] },
  { n: 7, parts: ['c1_usb_board'] },
  { n: 8, parts: ['lid'] },
  { n: 8, parts: ['tub_feet'] },
  { n: 9, parts: ['coin_buzzer_1', 'coin_buzzer_2'] },
  { n: 9, parts: ['uln2803a'] },
];

function ExplodedLine() {
  return (
    <div className="cl-un-line cl-un-line--render" role="img" aria-label="the unit taken apart, the team's render; the numbered parts are listed below">
      <img className="cl-un-line__img" src={DEVICE + 'unit-v14-exploded.webp'} alt="" width={716} height={1271} loading="lazy" />
      <svg className="cl-un-line__nums" viewBox="0 0 955 1695" aria-hidden>
        {SPOTS.map(([n, x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r={26} />
            <text x={x} y={y + 11} textAnchor="middle">
              {n}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function Unit() {
  const index = useRideIndex();
  const last = lastRideOff(index);
  // the me tab's "set up" lands on the checklist; the app moves every new page to the top
  // first, so this waits a beat
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const id = window.setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }), 60);
    return () => window.clearTimeout(id);
  }, [hash]);
  return (
    <div className="cl-m-page cl-sv cl-un">
      <section className="cl-sv-panel cl-sv-head">
        <h1 className="heading cl-sv-title">your unit</h1>
        <p className="cl-sv-label">one case on the bar: 15 by 8 cm, the lidar on top, the camera to the front, two buttons on the back toward you.</p>
        <Unit3D />
        <p className="cl-sv-label cl-un-versions">the case design (v14) as the team modelled it, in the blue aluminium skin of the team&apos;s render.</p>
      </section>

      {/* what the phone knows of the unit, as garmin's device page opens */}
      <section className="cl-sv-panel">
        <p className="subheading cl-sv-h2">status</p>
        <div className="cl-me-rows cl-un-status">
          <div className="cl-me-row">
            <span className="cl-me-row__k">last ride off the unit</span>
            <span className="cl-me-row__v">{index === null ? '' : last || 'none yet'}</span>
          </div>
          <div className="cl-me-row">
            <span className="cl-me-row__k">battery</span>
            <span className="cl-me-row__v cl-sv-label">needs data from the unit</span>
          </div>
          <div className="cl-me-row">
            <span className="cl-me-row__k">software</span>
            <span className="cl-me-row__v cl-sv-label">needs data from the unit</span>
          </div>
        </div>
      </section>

      <SetUp />

      <section className="cl-sv-panel">
        <p className="subheading cl-sv-h2">on the bike</p>
        <img className="cl-un-onbar" src={DEVICE + 'unit-on-bar.webp'} alt="the unit on a handlebar, held by two rubber straps" width={760} height={285} />
        <p className="cl-sv-label cl-un-caption">below, the unit as you see it from the saddle: the bar across, the case on it, its two buttons on the back.</p>
        <ol className="cl-un-steps">
          <Step n={1} button="left" act="start" side="l">
            hold the left button a second and a half: it starts recording.
          </Step>
          <Step n={2} button="right" act="flag" side="r">
            press the right button when something happens: a flag drops there.
          </Step>
          <Step n={3} button="left" act="stop" side="l">
            hold the left button again to stop. then it is safe to switch off.
          </Step>
        </ol>
        <p className="cl-sv-label">no screen and no sound: the unit’s page on your phone shows “rec” while it records. buzzers that warn you are planned, and are not in the unit yet.</p>
      </section>

      <section className="cl-sv-panel">
        <p className="subheading cl-sv-h2">inside</p>
        <ExplodedLine />
        <ol className="cl-un-parts cl-un-parts--num">
          {PARTS.map(([name, what], i) => (
            <li key={name}>
              <span className="ui-strong">
                <span className="cl-un-num">{i + 1}</span>
                {name}
              </span>
              <span className="cl-sv-label">{what}</span>
            </li>
          ))}
          <li>
            <span className="ui-strong">
              <span className="cl-un-num">9</span>two buzzers and their driver, planned
            </span>
            <span className="cl-sv-label">in the case design and the render, not in the unit built so far</span>
          </li>
        </ol>
      </section>
    </div>
  );
}
