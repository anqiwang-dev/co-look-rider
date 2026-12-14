import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { usePlate } from '../theme';
import { OptionList } from '../components/OptionList';
import { cx } from '../lib/util';
import { useMediaQuery } from '../lib/useMediaQuery';
import { Splash, introDue, introSeen } from './Splash';
import { BikeMark } from './BikeMark';
import { PhoneStage } from '../pl/Devices';
import { frameKind, noFrameAsked } from '../lib/hrefFor';
import { RidesFeed } from './RidesFeed';
import { RideDetail } from './RideDetail';
import { ReportHazard } from './ReportHazard';
import { MapPage } from './MapPage';
import { Unit } from './Unit';
import { MePage } from './MePage';
import { CityDash } from '../pages/CityDash';
import { TabIcon } from '../pl/glyphs';
import { PlRides } from '../pl/PlRides';
import './mobile-app.css';
import './rides.css';

/* the phone app, at /m. its own shell: the line mark centred at the top with the plate at
   right (anqi's call: the mark replaces the set name inside the app), the four sections as
   plain text at the bottom where a thumb reaches them: your rides, your reports, the map
   where everyone's reports land, and me, after strava's "you" (nov 29): your progress,
   your unit and the settings. same tokens and rules as the desktop app; only the
   arrangement is for a phone. */

const SECTIONS = ['rides', 'report', 'map', 'me'] as const;
// wider than the app's one phone breakpoint: show it in a phone frame
const WIDE_QUERY = '(min-width: 701px)';

// the opening plays the first time the app is opened in a session, at its front door
// (dec 13 walk: not on every load, and never on a link straight to a screen), never on
// moves between sections. tap to skip.
// asked when the app's screens first show (not at load: on a laptop the page that holds the
// phone frame is not the app, and must not use up the session's opening)
let introPlayed: boolean | null = null;
const introListeners = new Set<() => void>();
export function replayIntro() {
  introPlayed = false;
  introListeners.forEach((l) => l());
}

/* on a phone, or inside the frame, the app itself. on a laptop, the app inside a phone
   frame; add ?noframe to the address to see it bare. */
export function MobileApp() {
  const wide = useMediaQuery(WIDE_QUERY);
  const { pathname, search } = useLocation();
  // inside the phone's frame (Devices.tsx), by the frame's own name: the hosted copy itself
  // runs inside a frame of claude.ai's, which must not count
  const inFrame = frameKind() === 'phone';
  useEffect(() => {
    // inside the frame, scroll like a phone: no desktop scrollbar
    if (inFrame) document.documentElement.classList.add('cl-m-framed');
  }, [inFrame]);
  if (wide && !inFrame && !noFrameAsked(search)) return <PhoneStage start={pathname + search} />;
  return <MobileScreens />;
}

/* where you were (dec 13 walk: back from a ride, the list began again at the top). each
   history entry's scroll is kept as it changes; going back (or forward) to an entry puts
   the page where it was, once the screen has drawn tall enough. the trail is what each
   history step held, so a "back" link that points at the step before goes back to it. */
const spots = new Map<string, number>();
const trail = new Map<number, string>();
const histIdx = (): number | null => {
  const i = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof i === 'number' ? i : null;
};
/** the screen, without what opens over it (a moment, the full map) or the pill picked: a
 *  change to those keeps the page where it is */
const screenOf = (pathname: string, search: string) => {
  const q = new URLSearchParams(search);
  ['moment', 'map', 'pick'].forEach((k) => q.delete(k));
  const s = q.toString();
  return pathname + (s ? '?' + s : '');
};
function scrollBack(y: number) {
  let tries = 0;
  let stop = false;
  const quit = () => (stop = true);
  window.addEventListener('touchstart', quit, { once: true, passive: true });
  window.addEventListener('wheel', quit, { once: true, passive: true });
  const step = () => {
    if (stop) return;
    window.scrollTo(0, y);
    // the screen may still be loading: try again until it is tall enough, for a second or so
    if (Math.abs(window.scrollY - y) > 2 && tries++ < 90) requestAnimationFrame(step);
    else {
      window.removeEventListener('touchstart', quit);
      window.removeEventListener('wheel', quit);
    }
  };
  step();
}

function MobileScreens() {
  const location = useLocation();
  const { pathname, search } = location;
  const navigate = useNavigate();
  const navType = useNavigationType();
  const [plate, setPlate] = usePlate();
  const [splash, setSplash] = useState(() => {
    if (introPlayed === null) introPlayed = !introDue();
    return !introPlayed;
  });
  useEffect(() => {
    const l = () => setSplash(true);
    introListeners.add(l);
    return () => {
      introListeners.delete(l);
    };
  }, []);
  useEffect(() => {
    try {
      if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    } catch {
      /* the browser keeps its own */
    }
  }, []);
  // keep this entry's scroll as it changes; a layout effect, so the old entry stops
  // listening before the new screen's shorter page clamps the scroll
  useLayoutEffect(() => {
    const k = location.key;
    const i = histIdx();
    if (i !== null) trail.set(i, pathname + search);
    const keep = () => spots.set(k, window.scrollY);
    window.addEventListener('scroll', keep, { passive: true });
    return () => window.removeEventListener('scroll', keep);
  }, [location.key, pathname, search]);
  // a new screen starts at the top (the screens inside report are told apart by the query,
  // so a new query is a new screen); going back puts the page where it was; a moment or the
  // map opening over a ride, or a pill, leaves it where it is
  const screen = screenOf(pathname, search);
  const lastScreen = useRef(screen);
  useLayoutEffect(() => {
    if (lastScreen.current === screen) return;
    lastScreen.current = screen;
    const y = spots.get(location.key);
    if (navType === 'POP' && y !== undefined) scrollBack(y);
    else window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

  // the unit and the city's dashboard are reached from me, so me stays lit there
  const at = pathname.split('/')[2] || 'rides';
  const section = at === 'unit' || at === 'city' ? 'me' : at;
  // the way back sits at the left of the top bar (dec 13: no text floating on maps): to
  // where a link said it came from (?from=/m/...), from a ride to the list, from the unit
  // to me
  const from = new URLSearchParams(search).get('from');
  const back =
    from && /^\/(?![/\\])/.test(from)
      ? { to: from, label: 'back' }
      : /^\/m\/rides\/[^/]+/.test(pathname)
        ? { to: '/m/rides', label: 'rides' }
        : pathname === '/m/unit'
          ? { to: '/m/me', label: 'me' }
          : null;
  // when the step before is where the link points, go back to it, so it comes back as it was
  const goBack = (to: string) => {
    const i = histIdx();
    const prev = i !== null && i > 0 ? trail.get(i - 1) : undefined;
    if (prev && (prev === to || (!to.includes('?') && prev.split('?')[0] === to))) navigate(-1);
    else navigate(to);
  };
  // a ride keeps its page while a moment or the full map opens over it (both are in the
  // address, so the phone's back closes them); every other visit is its own screen
  const mainKey = /^\/m\/rides\/[^/]+/.test(pathname) ? pathname : location.key;

  return (
    <div className="cl-m">
      <header className="cl-m-top">
        {back ? (
          <button type="button" className="cl-m-top__back" onClick={() => goBack(back.to)}>
            {back.label}
          </button>
        ) : (
          <span aria-hidden />
        )}
        <button type="button" className="cl-m-top__mark" onClick={() => navigate('/m/unit')} aria-label="co-look, your unit">
          <BikeMark width={60} />
        </button>
        <OptionList
          className="cl-m-top__plate"
          direction="row"
          size="small"
          separator="·"
          options={['light', 'dark']}
          value={plate}
          onChange={(v: string) => setPlate(v === 'dark' ? 'dark' : 'light')}
          label="plate"
        />
      </header>
      {/* keyed by the visit: a tap on a tab always lands on that tab's own screen, closing
          whatever was open over it (nov 29: the four tabs are always there, and always work).
          a ride is keyed by its path instead, so a moment or the map opening over it keeps it */}
      <main className="cl-m-main" key={mainKey}>
        <Routes>
          <Route index element={<Navigate to="rides" replace />} />
          <Route path="rides" element={<RidesOrClassic />} />
          <Route path="rides/:rideId" element={<RideDetail />} />
          <Route path="report" element={<ReportHazard />} />
          <Route path="report/new" element={<KeepQuery to="/m/report" />} />
          <Route path="map" element={<MapPage />} />
          <Route path="unit" element={<Unit />} />
          <Route path="me" element={<MePage />} />
          <Route path="city" element={<CityDash embedded />} />
          <Route path="hazards" element={<KeepQuery to="/m/map" />} />
          <Route path="*" element={<Navigate to="rides" replace />} />
        </Routes>
      </main>
      <nav className="cl-m-nav" aria-label="sections">
        {SECTIONS.map((s) => (
          <button key={s} type="button" className={cx('cl-m-nav__item', s === section && 'cl-m-nav__item--on')} aria-current={s === section ? 'page' : undefined} onClick={() => (s === 'rides' ? goBack('/m/rides') : navigate('/m/' + s))}>
            <TabIcon name={s} />
            {s}
          </button>
        ))}
      </nav>
      {splash ? (
        <Splash
          onDone={() => {
            introPlayed = true;
            introSeen();
            setSplash(false);
          }}
        />
      ) : null}
    </div>
  );
}

/** your rides in the new structure; ?classic=1 keeps the strava-style feed reachable */
function RidesOrClassic() {
  const { search } = useLocation();
  return new URLSearchParams(search).has('classic') ? <RidesFeed /> : <PlRides />;
}

/** old addresses (report/new, hazards) move on with their query intact */
function KeepQuery({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={to + search} replace />;
}
