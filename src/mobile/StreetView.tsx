import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { City, Ride, RideEvent } from '../data/types';
import { rideKit } from '../data/rideKit';
import { TextLink } from '../components/TextLink';
import { cx } from '../lib/util';
import { useSize } from '../lib/useSize';
import { addHazard, mmss, patchHazard, shared, shortDate, useHazards } from './store';
import { SHORT } from './HazardPicker';
import { CAM, OBSTACLE, FRAME_WIN, FRAME_RANGE, fuse, objectsAt, problemFor, readAt, readMoment, nearestLidar, type Reading, type Seen } from './reading';
import { selfRays } from './lidar';
import './street.css';

/* tapping a frame on a ride opens what the camera saw at that second, in two dimensions
   (anqi's call, nov 28: the 3d street did not read; decide, and 2d it is). two views of the
   same second, top to bottom:
   - the frame itself, in true colour, with the detector's boxes drawn where it drew them
     and the range the reading gives each one: what the camera saw.
   - the second from above: the rider at the middle, the camera's view as a wedge, the
     lidar's returns as dots all the way round, and the things the camera found placed at
     their bearing and range: what was around you, including beside and behind, where the
     camera cannot see.
   the reel under them is every frame of the ride; scroll it and both views ride on. then
   the reading for that second, and the two ways to the city. */

export interface StreetViewProps {
  ride: Ride;
  city: City;
  plateName: string | null;
  e: RideEvent;
  onReport: (e: RideEvent, tag: string | null) => void;
  onClose: () => void;
  /** where this moment sits in the list the ride page shows, and the moments either side
   *  (dec 13 walk: "previous · 3 of 12 · next", and a swipe on the photo) */
  steps?: { i: number; n: number; prev?: () => void; next?: () => void };
}

const SURE: Record<Reading['sure'], string> = { clear: 'clear', likely: 'likely', unsure: 'not sure' };
const FW = 72; // a reel frame, px
const GAP = 4;
// what counts as an obstacle on a street: things that move or stand in your way. signs and
// lights are the street's furniture, not obstacles
// what a thing is, seen from above, metres across and along
const FOOT: Record<string, [number, number]> = {
  car: [1.8, 4.4],
  truck: [2.4, 7],
  bus: [2.5, 11],
  motorcycle: [0.8, 2.1],
  bicycle: [0.6, 1.8],
  person: [0.5, 0.5],
  dog: [0.4, 0.8],
};

interface Frame {
  id: string;
  t: number;
  src: string;
  flag: boolean;
}

export function StreetView({ ride, city, e, onReport, onClose, steps }: StreetViewProps) {
  const kit = rideKit(ride);
  const [t, setT] = useState(e.t);
  const [full, setFull] = useState<string | null>(null);
  // one view at a time (anqi's call, nov 29: the page held too much): the frame, or the
  // second from above
  const [view, setView] = useState<'photo' | 'sent' | 'above'>('photo');
  const [how, setHow] = useState(false);
  // at the moment's own second, the reading the ride's list printed for it (its own speed
  // and the same distance); anywhere else on the reel, the reading for that second
  const reading = useMemo(() => (Math.abs(t - e.t) < 0.3 ? readMoment(ride, e) : readAt(ride, t)), [ride, t, e]);
  const navigate = useNavigate();
  const hazards = useHazards();

  // the reel: the stills the importer cut at every event, and its evenly spaced thumbs
  const frames = useMemo<Frame[]>(() => {
    const m = ride.media;
    if (!m) return [];
    const byId = new Map(ride.events.map((x) => [x.id, x]));
    const out: Frame[] = m.stills.map((s) => ({ id: s.id, t: byId.get(s.id)?.t ?? 0, src: s.src, flag: byId.get(s.id)?.kind === 'confirm' }));
    m.thumbs.forEach((src, i) => out.push({ id: `th${i}`, t: ((i + 0.5) / m.thumbs.length) * ride.durationS, src, flag: false }));
    return out.sort((a, b) => a.t - b.t);
  }, [ride]);

  // the event nearest the second you are at: what "report this" files
  const nearest = useMemo(() => ride.events.reduce((p, q) => (Math.abs(q.t - t) < Math.abs(p.t - t) ? q : p), ride.events[0]), [ride, t]);
  const atFlag = ride.events.find((x) => x.kind === 'confirm' && Math.abs(x.t - t) < 1);
  const current = frames.length ? frames.reduce((p, q) => (Math.abs(q.t - t) < Math.abs(p.t - t) ? q : p)) : null;
  const fullSrc = full ? frames.find((f) => f.id === full)?.src : null;

  // where you were, for the street view link: the plate's own metres turned back to degrees
  const where = useMemo(() => {
    const g = city.geo;
    if (!g) return null;
    const p = kit.posAt(t);
    const M = 111320;
    const lat = g.north - p.y / M;
    const lon = g.west + p.x / (M * Math.cos((((g.north + g.south) / 2) * Math.PI) / 180));
    const deg = (((90 + (p.ang * 180) / Math.PI) % 360) + 360) % 360;
    return { lat, lon, deg };
  }, [city, kit, t]);

  useEffect(() => {
    const onKey = (k: KeyboardEvent) => {
      if (k.key === 'Escape') (full ? setFull(null) : onClose());
      else if (k.key === 'ArrowLeft' && steps?.prev && !full) steps.prev();
      else if (k.key === 'ArrowRight' && steps?.next && !full) steps.next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, full, steps]);

  // a swipe across the photo goes to the moment either side; the tap that ends a swipe does
  // not also open the photo whole
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const swiped = useRef(0);
  const onSwipeDown = (ev: RPointerEvent) => {
    if (!steps) return;
    swipe.current = { x: ev.clientX, y: ev.clientY, id: ev.pointerId };
  };
  const onSwipeUp = (ev: RPointerEvent) => {
    const s0 = swipe.current;
    swipe.current = null;
    if (!s0 || !steps || s0.id !== ev.pointerId) return;
    const dx = ev.clientX - s0.x;
    const dy = ev.clientY - s0.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swiped.current = performance.now();
    if (dx < 0) steps.next?.();
    else steps.prev?.();
  };

  /* report this (anqi's call, nov 29): this second becomes a new report (what the reading
     named, the frame under the line, the spot it stood you on, the reading in its own
     words) and the report tab opens with it in yellow on the map, where it is pushed to the
     city's dashboard or written up as an email. a second already filed from this ride's
     same event is reused, not doubled. */
  const report = () => {
    if (!nearest) return;
    const had = hazards.find((h) => h.rideId === ride.id && h.eventId === nearest.id);
    const fields = { reading: reading.headline, still: current?.src, lat: where?.lat, lon: where?.lon };
    const id = had
      ? (had.sentOn ? undefined : patchHazard(had.id, fields), had.id)
      : addHazard({
          tag: reading.tag || 'other',
          place: nearest.place,
          confirmations: nearest.shared ? nearest.shared.count : 1,
          source: 'ride',
          rideId: ride.id,
          eventId: nearest.id,
          t,
          date: shortDate(ride.date),
          ...fields,
        }).id;
    navigate(`/m/report?saved=${id}`);
  };

  /* the strava pattern (anqi's call, nov 29): the picture first, then a short summary, the
     figures as small cards, and the long words a tap away. pills sort what the moment is:
     your flag or the ride, the kind of hazard the unit reads, and how sure it is */
  return (
    <div className="cl-m-seen-moment cl-m-street cl-sv-street" role="dialog" aria-label="what the camera saw at this moment">
      <div className="cl-m-seen-moment__top cl-sv-steptop">
        {steps && !full ? (
          <p className="cl-sv-steps" aria-label="the moments in the list">
            <button type="button" className="cl-sv-steps__go" onClick={steps.prev} disabled={!steps.prev}>
              previous
            </button>
            <span className="cl-sv-steps__at">
              {' · '}
              {steps.i + 1} of {steps.n}
              {' · '}
            </span>
            <button type="button" className="cl-sv-steps__go" onClick={steps.next} disabled={!steps.next}>
              next
            </button>
          </p>
        ) : (
          <span aria-hidden />
        )}
        <button type="button" className="cl-m-seen-moment__close cl-sv-steptop__close" onClick={full ? () => setFull(null) : onClose}>
          {full ? 'back' : 'close'}
        </button>
        <span className="meta cl-sv-steptop__when">
          {kit.clock(t, false)} · {nearest?.place}
        </span>
      </div>

      {fullSrc ? (
        <div className="cl-m-seen-moment__frame">
          <img className="cl-m-seen-moment__img" src={fullSrc} alt="the camera's frame, whole" />
        </div>
      ) : (
        <div className="cl-sv cl-sv--street">
          <section
            className={cx('cl-sv-panel cl-st-view', steps && 'cl-st-view--swipe')}
            onPointerDown={onSwipeDown}
            onPointerUp={onSwipeUp}
            onPointerCancel={() => (swipe.current = null)}
            onClickCapture={(ev) => {
              if (performance.now() - swiped.current < 400) {
                ev.stopPropagation();
                ev.preventDefault();
              }
            }}
          >
            <div className="cl-st-tabs" role="tablist" aria-label="how to see this second">
              {(
                [
                  ['photo', 'photo'],
                  ['sent', 'as sent'],
                  ['above', 'from above'],
                ] as const
              ).map(([id, name]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={view === id}
                  className={cx('cl-st-tab', view === id && 'cl-st-tab--on')}
                  onClick={() => setView(id)}
                >
                  {name}
                </button>
              ))}
            </div>
            {view === 'photo' || view === 'sent' ? (
              current ? (
                view === 'sent' ? (
                  <SentShot frame={current} />
                ) : (
                  <Shot ride={ride} frame={current} />
                )
              ) : (
                <p className="cl-sv-label cl-st-noframe">no camera footage on this ride. the reading below comes from the lidar and the motion sensor.</p>
              )
            ) : (
              <Above ride={ride} t={t} reading={reading} />
            )}
          </section>
        </div>
      )}

      {/* right under the photo: what it is, and what the problem is */}
      {!fullSrc ? (
        <div className="cl-sv cl-sv--street">
          <section className="cl-sv-panel cl-st-sum">
            <p className="cl-st-pills">
              {atFlag ? <span className="cl-st-pill cl-st-pill--ink">your flag</span> : null}
              {reading.tag ? <span className="cl-st-pill cl-st-pill--accent">{SHORT[reading.tag] || reading.tag}</span> : null}
              <span className={cx('cl-st-pill', `cl-st-pill--${reading.sure}`)}>{SURE[reading.sure]}</span>
            </p>
            <p className="heading cl-st-head">{reading.headline}</p>
            <p className="cl-st-problem">{problemFor(reading)}</p>
          </section>
        </div>
      ) : null}

      {frames.length ? (
        <Reel frames={frames} t={t} dur={ride.durationS} startT={e.t} onScrub={setT} onOpen={setFull} clock={(x) => kit.clock(x, false)} />
      ) : null}

      <div className="cl-sv cl-sv--street">
        <section className="cl-sv-panel cl-st-sum">
          <p className="cl-sv-label cl-st-cardshead">what each sensor read</p>
          <div className="cl-st-cards">
            {reading.evidence.map((x) => (
              <span key={x.label} className="cl-st-card">
                <span className="cl-st-card__k">{x.label}</span>
                <span className="cl-st-card__v">{x.big}</span>
                <span className="cl-st-card__s">{x.small}</span>
              </span>
            ))}
          </div>
          <p className="cl-st-more">
            <TextLink quiet onClick={() => setHow(!how)}>
              {how ? 'hide how it reads this' : 'how the unit reads this'}
            </TextLink>
          </p>
          {how ? (
            <p className="meta cl-sv-label cl-st-how">
              the camera&apos;s detector ({ride.tracks?.model?.replace(/\.pt$/, '') || 'none on this ride'}) finds the objects; the reading puts them together with the
              lidar and the motion sensor. it is a guess to check against the frame, not a verdict.
            </p>
          ) : null}
        </section>

        <section className="cl-sv-panel cl-sv-foot">
          <button type="button" className="cl-sv-cta" onClick={report}>
            report this
          </button>
          <p className="cl-sv-links cl-sv-links--split">
            <TextLink quiet onClick={() => nearest && onReport(nearest, reading.tag)}>
              add details
            </TextLink>
            {where ? (
              <a
                className="cl-link cl-link--quiet"
                href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${where.lat.toFixed(6)},${where.lon.toFixed(6)}&heading=${Math.round(where.deg)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                street view
              </a>
            ) : null}
            <TextLink quiet onClick={onClose}>
              back to the ride
            </TextLink>
          </p>
        </section>
      </div>
    </div>
  );
}

/* ---------------- the frame, with what the detector found ---------------- */

interface Box {
  cls: string;
  x: number;
  y: number;
  w: number;
  h: number;
  d: number;
}

/** the detector's boxes on a frame, in display pixels, nearest first: obstacles within 20 m */
function boxesOn(ride: Ride, ft: number): Box[] {
  const seen = fuse(objectsAt(ride, ft, FRAME_WIN), nearestLidar(ride, ft));
  const range = new Map(seen.map((x) => [x.id, x.dist]));
  return (ride.tracks?.tracks || [])
    .map((tr) => {
      const near = tr.boxes.filter((b) => Math.abs(b[0] - ft) <= FRAME_WIN);
      if (!near.length) return null;
      const b = near.reduce((p, q) => (Math.abs(q[0] - ft) < Math.abs(p[0] - ft) ? q : p));
      return { cls: tr.cls, x: b[1], y: b[2], w: b[3], h: b[4], d: range.get(`t${tr.id}`) ?? 99 };
    })
    .filter((b): b is Box => !!b && OBSTACLE.has(b.cls) && b.d <= FRAME_RANGE)
    .sort((a, b) => a.d - b.d)
    .slice(0, 6);
}

const metres = (d: number) => `${d < 10 ? d.toFixed(1) : Math.round(d)} m`;

/** the frame in true colour, the boxes drawn where the detector drew them */
function Shot({ ride, frame }: { ride: Ride; frame: Frame }) {
  const boxes = useMemo(() => boxesOn(ride, frame.t), [ride, frame.t]);
  // square at first, so what the problem is shows right under it; a tap shows it whole.
  // the boxes are drawn with the same crop as the photo (slice = cover, centred)
  const [whole, setWhole] = useState(false);
  const shot = (
    <button
      type="button"
      className={cx('cl-sv-shot', whole && 'cl-sv-shot--whole')}
      onClick={() => setWhole(!whole)}
      aria-label={whole ? 'show the frame square' : 'show the whole frame'}
    >
      <img src={frame.src} alt="the camera's frame" />
      <svg viewBox={`0 0 ${CAM.W} ${CAM.H}`} preserveAspectRatio="xMidYMid slice" aria-hidden>
        {boxes.map((b, i) => (
          <g key={i} className={i === 0 ? 'cl-sv-box cl-sv-box--near' : 'cl-sv-box'}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} className="cl-sv-box__case" />
            <rect x={b.x} y={b.y} width={b.w} height={b.h} className="cl-sv-box__line" />
            {i < 4 ? (
              <>
                <rect x={b.x - 2} y={Math.max(0, b.y - 50)} width={Math.max(150, (b.cls.length + 7) * 21)} height={46} className="cl-sv-box__tag" />
                <text x={b.x + 10} y={Math.max(0, b.y - 50) + 33} className="cl-sv-box__text">
                  {b.cls} {metres(b.d)}
                </text>
              </>
            ) : null}
          </g>
        ))}
      </svg>
    </button>
  );
  // what the photo needs saying sits under it, never on it
  return (
    <>
      {shot}
      {!boxes.length ? <p className="meta cl-sv-shot__cap">the detector found nothing in the way in this frame.</p> : null}
    </>
  );
}

/** the same frame as it leaves the phone: the detector's people and plates blurred
 *  (scripts/blur-frames.py), no boxes; what the city and other riders get */
function SentShot({ frame }: { frame: Frame }) {
  const [whole, setWhole] = useState(false);
  const shot = (
    <button type="button" className={cx('cl-sv-shot', whole && 'cl-sv-shot--whole')} onClick={() => setWhole(!whole)} aria-label={whole ? 'show the frame square' : 'show the whole frame'}>
      <img src={shared(frame.src)} alt="the frame as it is sent, faces and plates blurred" />
    </button>
  );
  return (
    <>
      {shot}
      <p className="meta cl-sv-shot__cap">faces and plates blurred on the phone, before it is sent</p>
    </>
  );
}

/* ---------------- the second from above ---------------- */

/** the lidar's returns at t, as metres across (right +) and along (ahead +) */
function returnsAt(ride: Ride, t: number): { x: number; y: number; d: number }[] {
  const g = ride.lidarGram;
  if (!g) return [];
  const self = selfRays(g.grid);
  const col = g.grid[Math.max(0, Math.min(g.grid.length - 1, Math.floor(t / g.dt)))] || [];
  const rays = col.length || ride.rays || 120;
  const out: { x: number; y: number; d: number }[] = [];
  col.forEach((dm, i) => {
    if (dm <= 3 || self[i]) return;
    const d = dm / 10;
    let a = (i * 360) / rays;
    if (a > 180) a -= 360;
    if (d < 0.6 && Math.abs(a) > 120) return;
    const r = (a * Math.PI) / 180;
    out.push({ x: Math.sin(r) * d, y: Math.cos(r) * d, d });
  });
  return out;
}

/** a thing the camera found, placed from above at its bearing and range */
function place(s: Seen) {
  const r = (s.angle * Math.PI) / 180;
  return { x: Math.sin(r) * s.dist, y: Math.cos(r) * s.dist };
}

function Above({ ride, t, reading }: { ride: Ride; t: number; reading: Reading }) {
  const wrap = useRef<HTMLDivElement>(null);
  const { w } = useSize(wrap);
  const H = 300;
  const AHEAD = 9; // metres shown ahead of the rider
  const BEHIND = 3;
  const k = (H - 20) / (AHEAD + BEHIND); // px per metre
  const cx0 = w / 2;
  const cy0 = 10 + AHEAD * k;
  const P = (x: number, y: number): [number, number] => [cx0 + x * k, cy0 - y * k];
  const pts = useMemo(() => returnsAt(ride, t), [ride, t]);
  const things = reading.seen.filter((s) => s.dist <= AHEAD + 1 && OBSTACLE.has(s.cls)).slice(0, 6);
  const near = reading.lidar;
  const half = (CAM.HFOV / 2) * (Math.PI / 180);
  const fov = (() => {
    const L = AHEAD + 2;
    const [ax, ay] = P(-Math.tan(half) * L, L);
    const [bx, by] = P(Math.tan(half) * L, L);
    return `M${cx0} ${cy0}L${ax} ${ay}L${bx} ${by}Z`;
  })();
  return (
    <div className="cl-sv-above" ref={wrap}>
      {w ? (
        <svg
          width={w}
          height={H}
          viewBox={`0 0 ${w} ${H}`}
          role="img"
          aria-label="the second from above: lidar returns and the things the camera found around the rider"
        >
          <defs>
            <clipPath id="cl-sv-above-clip">
              <rect x={0} y={0} width={w} height={H} />
            </clipPath>
          </defs>
          <g clipPath="url(#cl-sv-above-clip)">
            <path d={fov} className="cl-sv-above__fov" />
            {[1, 2, 4, 8].map((r) => (
              <g key={r}>
                <circle cx={cx0} cy={cy0} r={r * k} className="cl-sv-above__ring" />
                <text x={cx0 + 4} y={cy0 - r * k - 3} className="cl-sv-chart__scale">
                  {r} m
                </text>
              </g>
            ))}
            {pts.map((p, i) => {
              const [x, y] = P(p.x, p.y);
              return (
                <circle key={i} cx={x} cy={y} r={p.d < 1.5 ? 3.4 : 2.4} className={p.d < 1.5 ? 'cl-sv-above__pt cl-sv-above__pt--close' : 'cl-sv-above__pt'} />
              );
            })}
            {things.map((s, i) => {
              const c = place(s);
              const [fw, fl] = FOOT[s.cls] || [0.6, 0.6];
              const [x, y] = P(c.x - fw / 2, c.y + fl / 2);
              return (
                <g key={s.id + i}>
                  {s.cls === 'person' || s.cls === 'dog' ? (
                    <circle cx={P(c.x, c.y)[0]} cy={P(c.x, c.y)[1]} r={(fw / 2) * k + 2} className="cl-sv-above__thing" />
                  ) : (
                    <rect x={x} y={y} width={fw * k} height={fl * k} className="cl-sv-above__thing" />
                  )}
                  {i < 4 ? (
                    <text x={x + fw * k + 4} y={y + 10} className="cl-sv-above__label">
                      {s.cls} {metres(s.dist)}
                    </text>
                  ) : null}
                </g>
              );
            })}
            {near
              ? (() => {
                  const r = (near.angle * Math.PI) / 180;
                  const [x, y] = P(Math.sin(r) * near.dist, Math.cos(r) * near.dist);
                  return (
                    <g>
                      <line x1={cx0} y1={cy0} x2={x} y2={y} className="cl-sv-above__near" />
                      <text x={(cx0 + x) / 2 + 6} y={(cy0 + y) / 2} className="cl-sv-above__nearlabel">
                        {metres(near.dist)}
                      </text>
                    </g>
                  );
                })()
              : null}
            {/* the rider, from above: the bike and the bar */}
            <g className="cl-sv-above__me" transform={`translate(${cx0} ${cy0})`}>
              <path d={`M0 ${-0.9 * k} V${0.9 * k} M${-0.32 * k} ${-0.62 * k} H${0.32 * k}`} />
              <circle r={3.5} />
            </g>
          </g>
        </svg>
      ) : null}
      {/* the key as short pills, each with the mark the drawing uses */}
      <p className="cl-st-key">
        <span className="cl-st-key__i">
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
            <circle cx="5" cy="5" r="3" className="cl-sv-above__pt" />
          </svg>
          lidar
        </span>
        <span className="cl-st-key__i">
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
            <circle cx="5" cy="5" r="3.6" className="cl-sv-above__pt cl-sv-above__pt--close" />
          </svg>
          within 1.5 m
        </span>
        <span className="cl-st-key__i">
          <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden>
            <rect x="1.5" y="1.5" width="9" height="7" className="cl-sv-above__thing" />
          </svg>
          camera found
        </span>
        <span className="cl-st-key__i">
          <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden>
            <path d="M6 9L1 1H11Z" className="cl-sv-above__fov cl-st-key__fov" />
          </svg>
          camera&apos;s view
        </span>
      </p>
    </div>
  );
}

/* ---------------- the reel ---------------- */

function Reel({
  frames,
  t,
  dur,
  startT,
  onScrub,
  onOpen,
  clock,
}: {
  frames: Frame[];
  t: number;
  dur: number;
  startT: number;
  onScrub: (t: number) => void;
  onOpen: (id: string) => void;
  clock: (t: number) => string;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const lastSent = useRef(0);
  const times = frames.map((f) => f.t);

  // scroll position <-> ride time: frames sit evenly, time runs between their centres
  const toTime = (left: number) => {
    const f = left / (FW + GAP);
    const i = Math.max(0, Math.min(frames.length - 1, Math.floor(f)));
    const j = Math.min(frames.length - 1, i + 1);
    const u = Math.max(0, Math.min(1, f - i));
    return times[i] + (times[j] - times[i]) * u;
  };
  const toLeft = (sec: number) => {
    let i = 0;
    while (i < times.length - 1 && times[i + 1] <= sec) i++;
    const j = Math.min(times.length - 1, i + 1);
    const u = j === i ? 0 : (sec - times[i]) / (times[j] - times[i] || 1);
    return (i + Math.max(0, Math.min(1, u))) * (FW + GAP);
  };

  useLayoutEffect(() => {
    if (strip.current) strip.current.scrollLeft = toLeft(startT);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onScroll = () => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const el = strip.current;
      if (!el) return;
      const now = performance.now();
      // the street re-stands the rider; a few times a second is plenty while a finger moves
      if (now - lastSent.current < 90) {
        raf.current = requestAnimationFrame(() => onScrub(toTime(el.scrollLeft)));
        return;
      }
      lastSent.current = now;
      onScrub(toTime(el.scrollLeft));
    });
  };

  const current = frames.reduce((p, q, k) => (Math.abs(q.t - t) < Math.abs(frames[p].t - t) ? k : p), 0);

  return (
    <div className="cl-m-reel">
      <p className="cl-m-reel__time meta">
        <span>
          <b>{mmss(t)}</b> of {mmss(dur)} <span className="cl-m-muted">· {clock(t)}</span>
        </span>
        <span className="cl-m-muted">scroll to ride on · tap a frame to see it whole</span>
      </p>
      <div className="cl-m-reel__wrap">
        <div className="cl-m-reel__strip" ref={strip} onScroll={onScroll}>
          {frames.map((f, k) => (
            <button
              key={f.id}
              type="button"
              className={cx('cl-m-reel__f', f.flag && 'cl-m-reel__f--flag', k === current && 'cl-m-reel__f--on')}
              onClick={() => onOpen(f.id)}
              aria-label={`frame at ${clock(f.t)}${f.flag ? ', your flag' : ''}`}
            >
              <img src={f.src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
        <span className="cl-m-reel__head" aria-hidden />
      </div>
    </div>
  );
}

export default StreetView;
