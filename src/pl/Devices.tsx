import { useEffect, useRef, useState } from 'react';
import { FRAME_NAMES, hrefFor, routeOf } from '../lib/hrefFor';
import { Chevron } from './glyphs';
import { Tour } from './Tour';
import './pl.css';
import './devices.css';

/* the two ends in their own devices (dec 14, anqi: "start as a rider" in a phone, "start as
   a planner" in a laptop, after apple's): on a laptop or a big screen, the rider's app runs
   in an iphone-style frame at a real phone's size, the planner's desk in a macbook-style
   frame at a real laptop's. each is the same page in a frame of its own, so its fixed bars,
   its breakpoints and its scrolling behave as on the device. a link inside one that goes to
   the other end swaps the device (App.tsx, FrameEscape). presentation mockups, not ui: no
   maker's logo anywhere. */

/** fit a device of this size into the window, never larger than life */
function useFit(w: number, h: number, room: { x: number; y: number }) {
  const [s, setS] = useState(1);
  useEffect(() => {
    const fit = () => setS(Math.min(1, (window.innerWidth - room.x) / w, (window.innerHeight - room.y) / h));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [w, h, room.x, room.y]);
  return s;
}

/** the plate chosen inside the device; the page round it follows */
function usePlateFollow() {
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key === 'colook-plate') document.documentElement.setAttribute('data-theme', e.newValue === 'dark' ? 'dark' : 'light');
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);
}

const go = (path: string, noframe = false) => {
  window.location.href = hrefFor(path, { noframe });
};

/* ---------------- the phone ---------------- */

const PW = 390;
const PH = 844;
const P_BEZEL = 12;
const P_BAND = 5;
const PDW = PW + (P_BEZEL + P_BAND) * 2;
const PDH = PH + (P_BEZEL + P_BAND) * 2;

export function PhoneStage({ start }: { start: string }) {
  usePlateFollow();
  const s = useFit(PDW + 24, PDH, { x: 32, y: 48 });
  const [src] = useState(() => hrefFor(start));
  const [load] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const inner = () => {
    try {
      return frame.current?.contentWindow ? routeOf(frame.current.contentWindow) : start;
    } catch {
      return start;
    }
  };
  return (
    <div className="pl pl-stage pl-stage--phone">
      <div className="pl-stage__slot" style={{ width: (PDW + 24) * s, height: PDH * s }}>
        <div className="pl-iphone" style={{ width: PDW, height: PDH, transform: `scale(${s})` }}>
          <span className="pl-iphone__btn pl-iphone__btn--action" aria-hidden />
          <span className="pl-iphone__btn pl-iphone__btn--up" aria-hidden />
          <span className="pl-iphone__btn pl-iphone__btn--down" aria-hidden />
          <span className="pl-iphone__btn pl-iphone__btn--side" aria-hidden />
          <div className="pl-iphone__body" style={{ padding: P_BEZEL }}>
            <div className="pl-iphone__screen" style={{ width: PW, height: PH }}>
              <div className="pl-iphone__status" aria-hidden>
                <span className="pl-iphone__time">9:41</span>
                <span className="pl-iphone__icons">
                  <svg width="18" height="11" viewBox="0 0 18 11">
                    <rect x="0" y="7" width="3" height="4" rx="1" />
                    <rect x="5" y="5" width="3" height="6" rx="1" />
                    <rect x="10" y="2.5" width="3" height="8.5" rx="1" />
                    <rect x="15" y="0" width="3" height="11" rx="1" />
                  </svg>
                  <svg width="16" height="11" viewBox="0 0 16 11">
                    <path d="M8 10.6 5.6 8.2a3.4 3.4 0 0 1 4.8 0Z" />
                    <path d="M3.4 6A6.5 6.5 0 0 1 12.6 6l-1.3 1.3a4.6 4.6 0 0 0-6.6 0Z" />
                    <path d="M1.2 3.8a9.6 9.6 0 0 1 13.6 0l-1.3 1.3a7.8 7.8 0 0 0-11 0Z" />
                  </svg>
                  <span className="pl-iphone__batt">
                    <span />
                  </span>
                </span>
              </div>
              <span className="pl-iphone__island" aria-hidden />
              <iframe key={load} ref={frame} name={FRAME_NAMES.phone} className="pl-iphone__app" src={src} title="co-look for riders, on a phone" />
              <span className="pl-iphone__homebar" aria-hidden>
                <span className="pl-iphone__home" />
              </span>
            </div>
          </div>
        </div>
      </div>
      <div className="pl-stage__cap pl-stage__cap--tour">
        <p className="pl-h2">co-look for riders</p>
        <p className="pl-cap">the rider’s app · a guide for each screen, or the whole story as a demo</p>
        <Tour device="phone" frame={frame} start={start} layout="column" />
        <p className="pl-stage__links">
          <button type="button" className="pl-link" onClick={() => go('/city')}>
            the planner’s desk <Chevron />
          </button>
          <button type="button" className="pl-link pl-link--quiet" onClick={() => go(inner(), true)}>
            without the frame
          </button>
          <button type="button" className="pl-link pl-link--quiet" onClick={() => go('/')}>
            the cover
          </button>
        </p>
      </div>
    </div>
  );
}

/* ---------------- the laptop ---------------- */

const MW = 1440;
const MH = 900;
const M_MENU = 26;
const M_BAR = 44;
const M_SIDE = 18;
const M_TOP = 20;
const M_CHIN = 22;
const M_EDGE = 3;
const LID_W = MW + (M_SIDE + M_EDGE) * 2;
const LID_H = MH + M_TOP + M_CHIN + M_EDGE * 2;
const BASE_W = Math.round(LID_W * 1.1);
const BASE_H = 22;
const MDW = BASE_W;
const MDH = LID_H + BASE_H;

export function MacStage({ start }: { start: string }) {
  usePlateFollow();
  const s = useFit(MDW, MDH + 124, { x: 48, y: 24 });
  const [src] = useState(() => hrefFor(start));
  const frame = useRef<HTMLIFrameElement>(null);
  const [addr, setAddr] = useState(start);
  // the address bar follows the desk inside
  useEffect(() => {
    const t = window.setInterval(() => {
      try {
        const w = frame.current?.contentWindow;
        if (w) setAddr(routeOf(w));
      } catch {
        /* another origin: keep the last */
      }
    }, 600);
    return () => window.clearInterval(t);
  }, []);
  const when = new Date();
  const day = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][when.getDay()];
  const mon = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'][when.getMonth()];
  return (
    <div className="pl pl-stage pl-stage--mac">
      <div className="pl-stage__slot" style={{ width: MDW * s, height: MDH * s }}>
        <div className="pl-mac" style={{ width: MDW, height: MDH, transform: `scale(${s})` }}>
          <div className="pl-mac__lid" style={{ width: LID_W, height: LID_H, left: (MDW - LID_W) / 2, padding: `${M_TOP + M_EDGE}px ${M_SIDE + M_EDGE}px ${M_CHIN + M_EDGE}px` }}>
            <div className="pl-mac__screen" style={{ width: MW, height: MH }}>
              <div className="pl-mac__menu" style={{ height: M_MENU }} aria-hidden>
                <span className="pl-mac__menuL">
                  <b>co-look</b>
                  <span>file</span>
                  <span>edit</span>
                  <span>view</span>
                  <span>window</span>
                </span>
                <span className="pl-mac__menuR">
                  {day} {mon} {when.getDate()} &nbsp;9:41
                </span>
              </div>
              <span className="pl-mac__notch" aria-hidden />
              <div className="pl-mac__bar" style={{ height: M_BAR }} aria-hidden>
                <span className="pl-mac__lights">
                  <span />
                  <span />
                  <span />
                </span>
                <span className="pl-mac__addr">
                  <svg width="10" height="12" viewBox="0 0 10 12">
                    <rect x="1" y="5" width="8" height="6.5" rx="1.5" />
                    <path d="M3 5V3.6a2 2 0 0 1 4 0V5" fill="none" strokeWidth="1.3" />
                  </svg>
                  co-look for the city · {addr.replace(/^\//, '').replace(/[?&]noframe=?/, '') || 'city'}
                </span>
              </div>
              <iframe ref={frame} name={FRAME_NAMES.mac} className="pl-mac__app" src={src} style={{ height: MH - M_MENU - M_BAR }} title="co-look for the city, on a laptop" />
            </div>
            <span className="pl-mac__cam" aria-hidden />
          </div>
          <div className="pl-mac__base" style={{ width: BASE_W, height: BASE_H, top: LID_H }}>
            <span className="pl-mac__lip" aria-hidden />
          </div>
        </div>
      </div>
      <div className="pl-stage__cap pl-stage__cap--row">
        <p className="pl-h2">co-look for the city</p>
        <Tour device="mac" frame={frame} start={start} layout="row" />
        <span className="pl-sp" />
        <button type="button" className="pl-link" onClick={() => go('/m/rides')}>
          the rider’s app <Chevron />
        </button>
        <button type="button" className="pl-link pl-link--quiet" onClick={() => go(addr, true)}>
          without the frame
        </button>
        <button type="button" className="pl-link pl-link--quiet" onClick={() => go('/')}>
          the cover
        </button>
      </div>
    </div>
  );
}
