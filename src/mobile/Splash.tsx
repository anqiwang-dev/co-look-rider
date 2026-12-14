import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cx } from '../lib/util';
import { RETURNS, STROKES, UNIT } from './BikeMark';
import './Splash.css';

/* the opening of the phone app: one line draws the bike, carries on up the stem
   into the handlebar unit, the unit blinks while a few lidar returns land ahead
   of it, the name sets in, and the sheet lifts away to the rides feed.
   tap anywhere to skip. with reduced motion the drawing appears whole. */

// the drawing is shared with the mark at the top of the app (BikeMark.tsx)

const BIKE_START = 150;
const BIKE_MS = 1100;
const TOTAL_MS = 2700;
const REDUCED_MS = 1100;

/* when it plays (dec 13 walk: 2.7 s on every open, deep links too): once a session, and
   only when the app is opened at its front door (/m or the rides list). a link straight to
   a ride, a report or the map opens on what it points at. */
const SEEN_KEY = 'colook-intro-seen';
/** asked once, as the app loads: is this the session's first open, at the front door? the
 *  session counts as opened either way, so a link followed first means no opening later */
export function introDue(path: string = window.location.pathname): boolean {
  try {
    if (window.sessionStorage.getItem(SEEN_KEY)) return false;
    window.sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* no session storage: the front door rule alone */
  }
  return /^\/m\/?(rides\/?)?$/.test(path);
}
export function introSeen() {
  try {
    window.sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* no session storage */
  }
}

export interface SplashProps {
  onDone: () => void;
}

export function Splash({ onDone }: SplashProps) {
  const [out, setOut] = useState(false);
  const done = useRef(false);
  const svg = useRef<SVGSVGElement>(null);

  // share the bike's drawing time between the strokes by their length, one after another
  useLayoutEffect(() => {
    const paths = Array.from(svg.current?.querySelectorAll<SVGPathElement>('.cl-splash__line--bike') || []);
    const lens = paths.map((p) => p.getTotalLength());
    const total = lens.reduce((a, b) => a + b, 0) || 1;
    let at = BIKE_START;
    paths.forEach((p, i) => {
      const ms = (lens[i] / total) * BIKE_MS;
      p.style.animationDelay = `${at.toFixed(0)}ms`;
      p.style.animationDuration = `${ms.toFixed(0)}ms`;
      at += ms;
    });
  }, []);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    setOut(true);
    window.setTimeout(onDone, 300);
  };
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = window.setTimeout(finish, reduced ? REDUCED_MS : TOTAL_MS);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={cx('cl-splash', out && 'cl-splash--out')} onClick={finish} role="presentation">
      <div className="cl-splash__mid">
        <svg ref={svg} className="cl-splash__bike" viewBox="0 0 260 160" aria-label="a bicycle with the co-look unit on its handlebar">
          {STROKES.map((d, i) => (
            <path key={i} d={d} pathLength={1} className="cl-splash__line cl-splash__line--bike" />
          ))}
          <rect x={190} y={41} width={18} height={11} className="cl-splash__blink" />
          <path d={UNIT} pathLength={1} className="cl-splash__line cl-splash__line--unit" />
          {RETURNS.map(([x, y, w], i) => (
            <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r={1.3} className={`cl-splash__ret cl-splash__ret--${w}`} />
          ))}
        </svg>
        <p className="cl-splash__name">co-look</p>
        <p className="cl-splash__long meta">cyclist based oncoming lidar obstacle and overwatch kit</p>
      </div>
      <button type="button" className="cl-splash__skip cl-link cl-link--quiet" onClick={finish}>
        skip
      </button>
    </div>
  );
}
