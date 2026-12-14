import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import type { City, Ride, RideEvent } from '../data/types';
import { rideKit } from '../data/rideKit';
import { EventInspector } from '../components/EventInspector';
import { Duotone } from '../components/Duotone';
import { TextLink } from '../components/TextLink';
import { EmptyLine } from '../components/EmptyLine';
import { ProgressLine } from '../components/ProgressLine';
import { cx } from '../lib/util';
import { mmss, shortDate, shortLabel, stillFor, useRide } from './store';
import { SHORT } from './HazardPicker';
import { AREA_CREDIT, MapCredit } from './PanMap';
import { RideMap } from './RideMap';
import { RideCharts } from './RideCharts';
import { BikeMark } from './BikeMark';
import { OnYourWay } from './OnYourWay';
import { MeName } from './Faces';
import { familyOf } from './families';
import { suggestionsOf, sureLine } from '../pl/suggest';
import { Chevron } from '../pl/glyphs';
import { CAR_KINDS, SAME_M, SAME_S, closestPass, highlightsOf, momentsOf, nearOf, placesOf, type Moment } from './moments';
import { STOPPED_KMH } from './reading';
import './fix-rides.css';

// the street loads on its own when a moment is opened
const StreetView = lazy(() => import('./StreetView'));

/* one ride, laid out as strava lays out an activity (anqi's call, nov 27), in co-look's
   purple: the map first, then who and when, the name, what the ride held (strava's
   highlights: each kind the unit read, counted by place), the way to the city, the
   figures in a grid, the analysis (speed, and how close things came), the moments the
   unit noticed as strava lists segments, and the way to the city again at the foot.
   tapping anything on the map or in the list opens what the camera saw.

   what is open lives in the address (dec 13 walk): ?moment= for the moment open over the
   page, ?map=1 for the map full screen, ?pick= for the pill. the phone's back closes the
   moment or the map, not the ride, and a pill survives a trip to the report tab and back. */

/** a ride with no flags shows the closest moments the unit noticed instead */
const FRAMES = 3;
/** the list shows your flags and this many of the closest other moments until asked for all */
const CLOSEST = 4;

/** the map's sources: the ride plate's own credit; the drawn back bay plate has none */
function creditFor(city: City): string | undefined {
  if (city.attribution) return city.attribution;
  return city.schematic ? 'a drawn map of back bay for the sample ride, not survey data' : undefined;
}

/** what a list row shows: the moment, and for a kind's places its number and how many
 *  moments the place holds */
interface Row {
  m: Moment;
  n?: number;
  count?: number;
}

export function RideDetail() {
  const { rideId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const { data, failed } = useRide(rideId);
  const [time, setTime] = useState<number | null>(null);
  const [tags, setTags] = useState<Record<string, string>>({});
  const [details, setDetails] = useState(false);
  // the place a row moved the map to
  const [focus, setFocus] = useState<{ id: string; at: number } | null>(null);
  // another ride in the same page: start it fresh
  useEffect(() => {
    setTime(null);
    setDetails(false);
    setFocus(null);
  }, [rideId]);

  const openId = params.get('moment');
  const fullMap = params.get('map') === '1';
  const overState = (location.state as { over?: boolean } | null)?.over;

  /** change the address's query: a moment or the map open on top (back closes them), the
   *  pill in place */
  const go = (change: Record<string, string | null>, how: { replace?: boolean; over?: boolean } = {}) => {
    const q = new URLSearchParams(location.search);
    Object.entries(change).forEach(([k, v]) => (v === null ? q.delete(k) : q.set(k, v)));
    const s = q.toString();
    navigate({ pathname: location.pathname, search: s ? '?' + s : '' }, { replace: how.replace, state: how.over ? { over: true } : location.state });
  };
  const openMoment = (id: string) => (openId ? go({ moment: id }, { replace: true }) : go({ moment: id }, { over: true }));
  // opened from this page, back is one step; opened from a link, the link loses its moment
  const closeOver = (key: 'moment' | 'map') => (overState ? navigate(-1) : go({ [key]: null }, { replace: true }));

  // escape closes the full map (a moment open over it closes first, on its own)
  useEffect(() => {
    if (!fullMap || openId) return;
    const onKey = (k: KeyboardEvent) => k.key === 'Escape' && closeOver('map');
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const ms = useMemo(() => (data ? momentsOf(data.ride) : []), [data]);
  const highlights = useMemo(() => highlightsOf(ms), [ms]);
  const flags = useMemo(() => ms.filter((m) => m.flag), [ms]);
  const pills = useMemo(
    () => [
      { id: 'closest', name: 'closest cars', n: null as number | null },
      ...(flags.length ? [{ id: 'flags', name: flags.length === 1 ? 'your flag' : 'your flags', n: flags.length }] : []),
      ...highlights.map((h) => ({ id: h.kind, name: SHORT[h.kind] || h.kind, n: h.n })),
      { id: 'all', name: 'all', n: ms.length },
    ],
    [flags, highlights, ms],
  );
  // which moments the list shows, picked by a pill (anqi's call, nov 29)
  const asked = params.get('pick') || 'closest';
  const pick = pills.some((p) => p.id === asked) ? asked : 'closest';
  const kindPicked = pick !== 'closest' && pick !== 'all' && pick !== 'flags';

  const [hideWorth, setHideWorth] = useState(false);
  const worth = useMemo(() => (data ? suggestionsOf(data.ride, data.city) : []), [data]);
  const stats = useMemo(() => {
    if (!data) return null;
    const r = data.ride;
    const avg = r.durationS > 0 ? r.distanceKm / (r.durationS / 3600) : 0;
    return { closest: closestPass(ms), avg };
  }, [data, ms]);

  // the moments that carry a frame on the map: your flags, else the closest moment you were
  // moving for in each third of the ride
  const bubbles = useMemo(() => {
    if (!data) return [];
    if (flags.length) return flags.slice(0, 5).map((m) => m.e);
    const dur = data.ride.durationS || 1;
    const out: RideEvent[] = [];
    for (let i = 0; i < FRAMES; i++) {
      // a moment the unit named (a parked car's door, a bump, a car in the way), not a kerb or
      // a fence at the rider's elbow (dec 14 photo check: the map's photos showed pavements)
      const part = ms.filter((m) => m.e.t >= (dur * i) / FRAMES && m.e.t < (dur * (i + 1)) / FRAMES && !m.stopped && !!m.kind);
      const best = part.sort((a, b) => (a.near ?? 9) - (b.near ?? 9))[0]?.e;
      if (best) out.push(best);
    }
    return out.sort((a, b) => a.t - b.t);
  }, [data, ms, flags]);

  // the list: your flags and the closest few you were moving for, one kind's places, or
  // everything
  const rows = useMemo<Row[]>(() => {
    if (pick === 'all') return ms.map((m) => ({ m }));
    if (pick === 'flags') return flags.map((m) => ({ m }));
    if (kindPicked) return placesOf(ms, pick).map((p) => ({ m: p.lead, n: p.n, count: p.members.length }));
    const closest = ms
      .filter((m) => !m.flag && !m.stopped && m.near !== null && !!m.kind && CAR_KINDS.has(m.kind))
      .sort((a, b) => (a.near as number) - (b.near as number))
      .slice(0, CLOSEST);
    const byNear = (a: Moment, b: Moment) => (a.near ?? 99) - (b.near ?? 99) || a.e.t - b.e.t;
    return [...flags, ...closest].sort(byNear).map((m) => ({ m }));
  }, [ms, flags, pick, kindPicked]);

  if (failed) return <EmptyLine>this ride could not be opened.</EmptyLine>;
  if (!data || !stats) return <ProgressLine />;
  const { ride, city, entry } = data;
  const kit = rideKit(ride);
  const open = ride.events.find((e) => e.id === openId) || null;
  // the moment nearest the second the charts are on, for "see what the camera saw here"
  const nearestEvent = time === null ? null : ms.reduce<RideEvent | null>((b, m) => (!b || Math.abs(m.e.t - time) < Math.abs(b.t - time) ? m.e : b), null);
  const inspect = (time !== null && nearestEvent) || flags[0]?.e || ms[0]?.e || ride.events[0];
  const closestM = stats.closest;
  const noticed = ms.length - flags.length;
  const marks = kindPicked ? rows.map((r) => ({ e: r.m.e, n: r.n as number })) : [];
  const markLine = kindPicked && marks.length ? `${marks.length} ${SHORT[pick] || pick} ${marks.length === 1 ? 'place' : 'places'} marked, numbered as in the list` : null;
  const blank = rows.filter((r) => r.m.blank).length;

  // the moment viewer steps through the list the pill shows; a moment opened from the map
  // or the charts that the list does not hold steps through every moment
  const inList = open ? rows.findIndex((r) => r.m.e.id === open.id) : -1;
  const seq = inList >= 0 ? rows.map((r) => r.m.e) : ms.map((m) => m.e);
  const at = open ? seq.findIndex((e) => e.id === open.id) : -1;
  const steps =
    at >= 0 && seq.length > 1
      ? {
          i: at,
          n: seq.length,
          prev: at > 0 ? () => openMoment(seq[at - 1].id) : undefined,
          next: at < seq.length - 1 ? () => openMoment(seq[at + 1].id) : undefined,
        }
      : undefined;

  const setPick = (p: string) => go({ pick: p === 'closest' ? null : p }, { replace: true });
  const toList = (p: string) => {
    setPick(p);
    window.setTimeout(() => document.getElementById('cl-noticed')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };
  // a row's number: the map moves to its place, and the page goes up to the map
  const showOnMap = (e: RideEvent) => {
    setFocus({ id: e.id, at: Date.now() });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const report = (e: RideEvent, suggested?: string | null) => {
    const tag = tags[e.id] || e.tag || suggested || '';
    navigate(`/m/report?ride=${ride.id}&event=${e.id}${tag ? '&tag=' + encodeURIComponent(tag) : ''}`);
  };
  const reportRide = () => navigate('/m/report?ride=' + ride.id);

  const mapProps = {
    ride,
    city,
    bubbles,
    time,
    onOpen: (e: RideEvent) => openMoment(e.id),
    marks,
    markKind: kindPicked ? pick : null,
    focus,
  };

  return (
    <div className="cl-sv cl-sv--ride">
      <div className="cl-sv-map__wrap">
        <RideMap {...mapProps} />
      </div>

      {/* under the map, never on it: the full map, what the marks are, and a ride without
          the camera says so (the bubbles carry real frames only, anqi's call, nov 29) */}
      <div className="cl-sv-under">
        <p className="cl-sv-under__line">
          <TextLink onClick={() => go({ map: '1' }, { over: true })}>full map</TextLink>
          {markLine ? <span className="cl-sv-label">{markLine}</span> : null}
        </p>
        {!ride.media ? <p className="meta cl-sv-label cl-sv-under__cam">no camera on this ride: the drawings on the map stand in for photos, at what the unit noticed.</p> : null}
      </div>

      {/* the palantir version's head (dec 14, anqi: "his looks more like a finished
          product"): who and when, the name, three figures, every moment in one line, and the
          few worth a report with the way to review them */}
      <section className="pl pl-ride">
        <p className="pl-lbl pl-ride__who">
          {shortDate(ride.date)} · {ride.start} · <MeName />
          {entry?.fixture ? ' · sample ride on a drawn back bay map' : ''}
        </p>
        <h1 className="pl-h1 pl-h1--big">{shortLabel(ride.label)}</h1>
        <div className="pl-figs">
          <div className="pl-fig">
            <span className="pl-lbl">distance</span>
            <span className="pl-num">
              {ride.distanceKm}
              <span className="pl-unit">km</span>
            </span>
          </div>
          <div className="pl-fig">
            <span className="pl-lbl">time</span>
            <span className="pl-num">{mmss(ride.durationS)}</span>
          </div>
          {closestM?.near != null ? (
            <button type="button" className="pl-fig" onClick={() => openMoment(closestM.e.id)}>
              <span className="pl-lbl">closest car</span>
              <span className="pl-num">
                {closestM.near.toFixed(1)}
                <span className="pl-unit">m</span>
              </span>
            </button>
          ) : (
            <div className="pl-fig">
              <span className="pl-lbl">avg speed</span>
              <span className="pl-num">
                {stats.avg.toFixed(1)}
                <span className="pl-unit">km/h</span>
              </span>
            </div>
          )}
        </div>
        <button type="button" className="pl-line" onClick={() => toList('all')}>
          <span>
            {ms.length} moments{highlights.length ? ` · mostly ${SHORT[highlights[0].kind] || highlights[0].kind}` : ''}
          </span>
          <span className="pl-line__end">
            {flags.length} {flags.length === 1 ? 'flag' : 'flags'} <Chevron />
          </span>
        </button>
        {!hideWorth ? (
          <div className="pl-ride__worth">
            <p className="pl-h3">{worth.length ? `${worth.length} ${worth.length === 1 ? 'moment looks' : 'moments look'} worth reporting` : 'nothing here looks worth a report'}</p>
            <p className="pl-body pl-muted">
              basis: the whole ride, {ride.start} to {laterClock(ride.start, ride.durationS)}
              {worth.length ? (
                <>
                  <br />
                  confidence: {sureLine(worth)}
                </>
              ) : null}
            </p>
            <div className="pl-row">
              <button type="button" className="pl-btn pl-btn--grow" onClick={reportRide}>
                {worth.length ? `review ${worth.length} suggested ${worth.length === 1 ? 'report' : 'reports'}` : 'report from this ride'}
              </button>
              <button type="button" className="pl-btn2" onClick={() => setHideWorth(true)}>
                not now
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <section className="cl-sv-panel">
        <p className="subheading cl-sv-h2">analysis</p>
        <RideCharts ride={ride} flags={flags.map((m) => m.e)} time={time} onScrub={setTime} />
        {nearestEvent ? (
          <p className="cl-sv-links">
            <TextLink onClick={() => openMoment(nearestEvent.id)}>see what the camera saw here</TextLink>
            <span className="cl-sv-label"> {kit.clock(nearestEvent.t)}</span>
          </p>
        ) : null}
      </section>

      <section className="cl-sv-panel" id="cl-noticed">
        <div className="cl-sv-listhead">
          {/* the same two counts as the figures above: what the unit noticed by itself, and
              the flags you pressed, which the list shows among them */}
          <p className="subheading cl-sv-h2">
            what the unit noticed <span className="cl-sv-label">{noticed}</span>
            {flags.length ? <span className="cl-sv-label"> · {flags.length === 1 ? 'your flag' : `your ${flags.length} flags`}</span> : null}
          </p>
        </div>
        <p className="cl-st-pills cl-st-pills--pick" role="radiogroup" aria-label="which moments to list">
          {pills.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={pick === x.id} className={cx('cl-st-pill', pick === x.id && 'cl-st-pill--on')} onClick={() => setPick(x.id)}>
              {x.name}
              {x.n !== null ? <span className="cl-st-pill__n">{x.n}</span> : null}
            </button>
          ))}
        </p>
        {kindPicked ? <p className="cl-sv-label cl-sv-listnote">one row per place: moments of the same kind within {SAME_S} s or {SAME_M} m of each other count once.</p> : null}
        {pick === 'closest' && ms.some((m) => m.stopped && !m.flag && m.near !== null) ? <p className="cl-sv-label cl-sv-listnote">moments under {STOPPED_KMH} km/h are left out: a car beside you then is traffic you were stopped in.</p> : null}
        <div className="cl-sv-list">
          {rows.map((r) => (
            <MomentRow
              key={r.m.e.id}
              ride={ride}
              row={r}
              kind={kindPicked ? pick : null}
              clock={kit.clock(r.m.e.t, false)}
              onOpen={() => {
                if (kindPicked) setFocus({ id: r.m.e.id, at: Date.now() });
                openMoment(r.m.e.id);
              }}
              onShow={() => showOnMap(r.m.e)}
            />
          ))}
        </div>
        {blank ? (
          <p className="cl-sv-label cl-sv-listnote cl-sv-listnote--foot">
            {blank === rows.length ? (rows.length === 1 ? 'the sensors do not name a cause for this moment.' : 'the sensors do not name a cause for these moments.') : `the sensors do not name a cause for ${blank} of these.`}
          </p>
        ) : null}
      </section>

      <OnYourWay ride={ride} city={city} />

      <section className="cl-sv-panel cl-sv-foot">
        <button type="button" className="cl-sv-cta" onClick={reportRide}>
          report from this ride
        </button>
        <p className="cl-sv-links cl-sv-links--center">
          <TextLink quiet onClick={() => setDetails(!details)}>
            {details ? 'hide the sensor details' : 'sensor details'}
          </TextLink>
        </p>
        <MapCredit text={creditFor(city)} />
        {details && inspect ? (
          <div className="cl-m-moment">
            <EventInspector
              key={inspect.id}
              event={inspect}
              ride={ride}
              time={time ?? inspect.t}
              onScrub={setTime}
              onSelectEvent={(e) => setTime(e.t)}
              onTagChange={(t) => setTags({ ...tags, [inspect.id]: t })}
              onAction={(a, e) => {
                if (a === 'add to report' || a === 'confirm') report(e);
              }}
            />
          </div>
        ) : null}
      </section>

      {fullMap ? (
        <div className="cl-sv-fullmap" role="dialog" aria-label="the ride's map, full screen">
          <p className="cl-sv-fullmap__top">
            <span className="meta cl-sv-fullmap__name">{shortLabel(ride.label)}</span>
            <button type="button" className="cl-m-seen-moment__close cl-sv-fullmap__close" onClick={() => closeOver('map')}>
              close
            </button>
          </p>
          <div className="cl-sv-fullmap__map">
            <RideMap {...mapProps} full height="100%" />
          </div>
          <p className="meta cl-sv-label cl-sv-fullmap__foot">
            {markLine ? `${markLine}. ` : ''}maps: {creditFor(city) || AREA_CREDIT}
          </p>
        </div>
      ) : null}

      {open ? (
        <Suspense fallback={<Seen ride={ride} e={open} clock={kit.clock(open.t, false)} onReport={() => report(open)} onClose={() => closeOver('moment')} />}>
          <StreetView
            key={open.id}
            ride={ride}
            city={city}
            plateName={city.geo && entry?.plate ? entry.plate : null}
            e={open}
            steps={steps}
            onReport={(e2, tag) => report(e2, tag)}
            onClose={() => closeOver('moment')}
          />
        </Suspense>
      ) : null}
    </div>
  );
}

/** you, as strava puts the athlete over an activity: the co-look mark in a purple disc */
export function Avatar() {
  return (
    <span className="cl-sv-avatar" aria-hidden>
      <BikeMark width={24} color="var(--stop-100)" />
    </span>
  );
}


/** one moment, as strava lists a segment: the frame, what the unit read, where, how near.
 *  a kind's place carries its number from the map; tapping the number shows it there */
function MomentRow({ ride, row, kind, clock, onOpen, onShow }: { ride: Ride; row: Row; kind: string | null; clock: string; onOpen: () => void; onShow: () => void }) {
  const { m, n, count } = row;
  const { e, near } = m;
  const pic = stillFor(ride, e);
  return (
    <div className={cx('cl-sv-rowwrap', n !== undefined && 'cl-sv-rowwrap--n')}>
      {n !== undefined && kind ? (
        <button type="button" className={cx('cl-sv-rownum', `cl-sv-kmark--${familyOf(kind)}`)} onClick={onShow} aria-label={`show place ${n} on the map`}>
          <span className="cl-sv-kmark__n">{n}</span>
        </button>
      ) : null}
      <button type="button" className={cx('cl-sv-row', near === null && 'cl-sv-row--nofig')} onClick={onOpen}>
      <span className="cl-sv-row__pic">{pic ? <img src={pic} alt="" loading="lazy" /> : null}</span>
      <span className="cl-sv-row__body">
        {/* the sensors' "no cause" is said once, under the list; such a row is its place */}
        <span className="cl-sv-row__read">{m.blank ? e.place : m.read.headline}</span>
        <span className="cl-sv-label">
          {m.flag ? <span className="cl-st-pill cl-st-pill--ink">your flag</span> : null}
          {m.kind ? <span className="cl-st-pill">{SHORT[m.kind] || m.kind}</span> : null}
          {m.blank ? '' : `${e.place} · `}
          {clock}
          {m.stopped ? ` · ${Math.round(e.readout.speed) === 0 ? 'stopped' : `${Math.round(e.readout.speed)} km/h`}` : ''}
          {count && count > 1 ? ` · ${count} moments here` : ''}
        </span>
      </span>
      {near !== null ? (
        <span className="cl-sv-row__fig">
          <span className="cl-sv-row__n">{near.toFixed(1)} m</span>
          <span className="cl-sv-label">nearest</span>
        </span>
      ) : null}
      </button>
    </div>
  );
}

/** what the camera saw at one moment, while the street loads */
function Seen({ ride, e, clock, onReport, onClose }: { ride: Ride; e: RideEvent; clock: string; onReport: () => void; onClose: () => void }) {
  const src = stillFor(ride, e);
  const near = nearOf(ride, e);
  useEffect(() => {
    const onKey = (k: KeyboardEvent) => k.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="cl-m-seen-moment" role="dialog" aria-label="what the camera saw">
      <p className="cl-m-seen-moment__top">
        <span className="meta">
          {clock} · {e.kind === 'confirm' ? 'your flag' : 'the unit noticed this'}
        </span>
        <button type="button" className="cl-m-seen-moment__close" onClick={onClose}>
          close
        </button>
      </p>
      <div className="cl-m-seen-moment__frame">{src ? <Duotone src={src} defaultTrueColor /> : <EmptyLine>no frame for this moment.</EmptyLine>}</div>
      <div className="cl-m-pad">
        <p className="ui-strong">{e.place}</p>
        <p className="small cl-m-muted">
          {near !== null ? `nearest thing ${near.toFixed(1)} m away` : 'no distance for this moment'} · {e.readout.speed.toFixed(0)} km/h
        </p>
        <p className="cl-row-inline cl-m-seen-moment__acts">
          <TextLink onClick={onReport}>report this</TextLink>
          <TextLink quiet onClick={onClose}>
            back to the map
          </TextLink>
        </p>
      </div>
    </div>
  );
}

/** "14:13" plus seconds, as a clock */
function laterClock(start: string, s: number): string {
  const [h, m] = start.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return '';
  const t = h * 60 + m + Math.round(s / 60);
  return `${Math.floor(t / 60) % 24}:${String(t % 60).padStart(2, '0')}`;
}
