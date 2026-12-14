import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { City, Ride, RideEvent } from '../data/types';
import { rideKit } from '../data/rideKit';
import { TAGS } from '../data/tags';
import { TextLink } from '../components/TextLink';
import { EmptyLine } from '../components/EmptyLine';
import { cx } from '../lib/util';
import { addHazard, isMine, loadCrowd, nearestAround, sendHazards, shortDate, shortLabel, stillFor, useAllHazards, useHazards, useRide, type MyHazard } from './store';
import { readMoment } from './reading';
import { Picto, SHORT } from './HazardPicker';
import { BatchMap, placeNear, useAreas, type BatchMark } from './FlatMap';
import { MapCredit } from './PanMap';
import { hazardOn, plateToLatLon } from './geo';
import { toggleSeen, useRiderActs } from './riders';
import { reporterOf } from './people';
import { OFFICE_LINE } from './ReportFlow';
import './fix-report.css';

/* reporting from a ride, on one screen (anqi's call, nov 29). the unit recommends what to
   report, already ticked: every flag you pressed, then one moment of each kind it read, then
   the closest of the rest. untick what you do not want; tap the map to add one more and say
   what kind it was in the row right under the map (dec 13 walk, after waze: tap the map,
   tap "pothole", done). everything ticked goes to the city's dashboard in one tap (dec 14,
   anqi: "report should be a very easy thing"), or, by the quiet link, to your reports first
   as new. with no ride (placing a hazard by hand), the same screen on the cambridge map,
   empty.

   what other riders already sent shows on the map as small grey rings (after fixmystreet
   and seeclickfix): when one you add is the same kind within about 40 m of one of theirs,
   the line under the map offers to add yours to it instead of sending it twice. */

interface Item {
  key: string;
  x: number;
  y: number;
  tag: string | null;
  on: boolean;
  place: string;
  /** what the unit read there, in its own words */
  why?: string;
  when?: string;
  still?: string | null;
  e?: RideEvent;
  flag?: boolean;
  added?: boolean;
  lat?: number;
  lon?: number;
  /** added to another rider's report instead (their id) */
  joined?: string;
}

/** another rider's report, placed on this screen's plate */
interface Other {
  h: MyHazard;
  x: number;
  y: number;
}

const MAX_SUGGESTED = 5;
/** how close another rider's report of the same kind has to be to count as this one */
const SAME_SPOT_M = 40;
/** on a ride's map, other riders' reports within this of the route are drawn */
const ALONG_M = 60;

function itemFor(ride: Ride, e: RideEvent, on: boolean, tag?: string | null): Item {
  const r = readMoment(ride, e);
  const read = r.tag && r.tag !== 'other' ? r.tag : null;
  return {
    key: e.id,
    x: e.x,
    y: e.y,
    tag: tag || read || e.tag || null,
    on,
    place: e.place,
    why: r.headline,
    when: rideKit(ride).clock(e.t, false),
    still: stillFor(ride, e),
    e,
    flag: e.kind === 'confirm',
  };
}

/** what the unit recommends from a ride: your flags first, then one moment of each kind it
 *  read (the closest call of that kind), then the closest of the rest, leaving out what is
 *  already reported. the unsure ones come unticked. (dec 13 walk: ranking only by how close
 *  a car came left a ride with four pothole moments with no pothole suggested) */
export function recommend(ride: Ride, done: Set<string>, focus?: string | null, focusTag?: string | null): Item[] {
  const out: Item[] = ride.events.filter((e) => e.kind === 'confirm' && !done.has(e.id)).map((e) => itemFor(ride, e, true));
  const best = new Map<string, { e: RideEvent; d: number; sure: string; tag: string }>();
  ride.events
    .filter((e) => e.kind !== 'confirm' && !done.has(e.id))
    .forEach((e) => {
      const r = readMoment(ride, e);
      if (!r.tag || r.tag === 'other') return;
      const k = `${r.tag}|${e.place}`;
      const d = nearestAround(ride, e.t) ?? 99;
      const had = best.get(k);
      if (!had || d < had.d) best.set(k, { e, d, sure: r.sure, tag: r.tag });
    });
  const cands = [...best.values()].sort((a, b) => a.d - b.d);
  // the best of each kind first: a sure one over an unsure one, then the closest
  const sureRank = (s: string) => (s === 'clear' ? 0 : s === 'likely' ? 1 : 2);
  const ofKind = new Map<string, (typeof cands)[number]>();
  [...cands]
    .sort((a, b) => sureRank(a.sure) - sureRank(b.sure) || a.d - b.d)
    .forEach((c) => {
      if (!ofKind.has(c.tag)) ofKind.set(c.tag, c);
    });
  const firsts = [...ofKind.values()].sort((a, b) => a.d - b.d);
  const rest = cands.filter((c) => !firsts.includes(c));
  [...firsts, ...rest].slice(0, Math.max(MAX_SUGGESTED, firsts.length)).forEach((x) => out.push(itemFor(ride, x.e, x.sure !== 'unsure')));
  // a moment opened from the street ("add details") comes first, ticked
  if (focus) {
    const at = out.findIndex((x) => x.key === focus);
    if (at >= 0) {
      const [f] = out.splice(at, 1);
      out.unshift({ ...f, on: true, tag: focusTag || f.tag });
    } else {
      const e = ride.events.find((x) => x.id === focus);
      if (e && !done.has(e.id)) out.unshift(itemFor(ride, e, true, focusTag));
    }
  }
  return out.sort((a, b) => (a.key === focus ? -1 : b.key === focus ? 1 : 0));
}

const riders = (n: number) => `${n} ${n === 1 ? 'rider' : 'riders'}`;

export function ReportBatch({ rideId, focus }: { rideId: string | null; focus?: string | null }) {
  const navigate = useNavigate();
  const [q] = useSearchParams();
  const { data, failed } = useRide(rideId || undefined);
  const areas = useAreas();
  const hazards = useHazards();
  const all = useAllHazards();
  const acts = useRiderActs();
  const [items, setItems] = useState<Item[] | null>(null);
  const [sel, setSel] = useState<string | null>(focus || null);
  const [crowd, setCrowd] = useState<MyHazard[]>([]);
  // the last report you added yours to, for its line and its undo
  const [joined, setJoined] = useState<{ item: Item; other: Other; at: number } | null>(null);
  const added = useRef<string | null>(null);
  const kindRow = useRef<HTMLDivElement | null>(null);
  const rows = useRef<Record<string, HTMLDivElement | null>>({});

  const ride = rideId ? data?.ride ?? null : null;
  const city: City | null = rideId ? data?.city ?? null : areas?.[0]?.city ?? null;

  // the recommendations, once the ride is in
  useEffect(() => {
    if (items) return;
    if (!rideId) {
      setItems([]);
      return;
    }
    if (!ride) return;
    const done = new Set(hazards.filter((h) => h.rideId === ride.id && h.eventId).map((h) => h.eventId!));
    setItems(recommend(ride, done, focus, q.get('tag')));
  }, [rideId, ride, items, hazards, focus, q]);

  // the many sample reports of the community map, for what is already reported nearby
  useEffect(() => {
    let on = true;
    loadCrowd()
      .then((l) => on && setCrowd(l))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);

  // other riders' sent reports, on this plate
  const others = useMemo<Other[]>(() => {
    if (!city?.geo) return [];
    const out: Other[] = [];
    [...all.filter((h) => !isMine(h) && h.sentOn), ...crowd].forEach((h) => {
      const at = hazardOn(city, h);
      if (at) out.push({ h, x: at[0], y: at[1] });
    });
    return out;
  }, [city, all, crowd]);
  // drawn quiet: on a ride, only those along its route, so the map stays calm
  const route = ride?.route;
  const marks = useMemo<BatchMark[]>(() => {
    const near = (o: Other) => {
      if (!route || route.length < 2) return true;
      for (let i = 1; i < route.length; i++) {
        const [ax, ay] = route[i - 1];
        const dx = route[i][0] - ax;
        const dy = route[i][1] - ay;
        const L2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.y - ay) * dy) / L2));
        if (Math.hypot(ax + t * dx - o.x, ay + t * dy - o.y) <= ALONG_M) return true;
      }
      return false;
    };
    return others.filter(near).map((o) => ({ key: o.h.id, x: o.x, y: o.y, tag: o.h.tag }));
  }, [others, route]);

  /** another rider's report of the same kind within about 40 m, the nearest */
  const sameAs = (it: Item | null | undefined): Other | null => {
    if (!it || !it.tag) return null;
    let best: { o: Other; d: number } | null = null;
    for (const o of others) {
      if (o.h.tag !== it.tag) continue;
      const d = Math.hypot(o.x - it.x, o.y - it.y);
      if (d <= SAME_SPOT_M && (!best || d < best.d)) best = { o, d };
    }
    return best ? best.o : null;
  };

  // one more, just added: the kinds under the map are next
  useEffect(() => {
    const k = added.current;
    if (!k) return;
    added.current = null;
    kindRow.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [items]);

  const pins = useMemo(() => (items || []).map((it) => ({ key: it.key, x: it.x, y: it.y, tag: it.tag, on: it.on })), [items]);
  const set = (key: string, patch: Partial<Item>) => setItems((l) => (l || []).map((it) => (it.key === key ? { ...it, ...patch } : it)));
  const selItem = (items || []).find((it) => it.key === sel) || null;
  const needsKind = !!selItem && (selItem.added || !selItem.tag);

  const pick = (key: string) => {
    setSel(key);
    const it = (items || []).find((x) => x.key === key);
    // one placed by hand, or with no kind yet: its kinds are right under the map
    if (it && (it.added || !it.tag)) kindRow.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    else rows.current[key]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const addAt = (x: number, y: number, named?: string) => {
    if (!city) return;
    const ll = city.geo ? plateToLatLon(city, x, y) : null;
    const place = named || placeNear(city, x, y);
    const key = 'add-' + Date.now().toString(36);
    added.current = key;
    setSel(key);
    setJoined(null);
    setItems((l) => [{ key, x, y, tag: null, on: true, place, added: true, lat: ll?.[0], lon: ll?.[1] }, ...(l || [])]);
  };

  /** yours onto theirs: you saw it too (riders.ts), and this one does not go in twice */
  const join = (it: Item, o: Other) => {
    if (!acts.seen.includes(o.h.id)) toggleSeen(o.h.id);
    setJoined({ item: it, other: o, at: (items || []).findIndex((x) => x.key === it.key) });
    if (it.added) setItems((l) => (l || []).filter((x) => x.key !== it.key));
    else set(it.key, { on: false, joined: o.h.id });
    setSel(null);
  };
  const unjoin = () => {
    if (!joined) return;
    const { item, other, at } = joined;
    if (acts.seen.includes(other.h.id)) toggleSeen(other.h.id);
    if (item.added)
      setItems((l) => {
        const next = [...(l || [])];
        next.splice(Math.max(0, at), 0, { ...item, joined: undefined });
        return next;
      });
    else set(item.key, { on: item.on, joined: undefined });
    setSel(item.key);
    setJoined(null);
  };

  const going = (items || []).filter((it) => it.on);
  const missing = going.filter((it) => !it.tag);
  const firstMissing = missing[0];

  /** everything ticked, as your reports (new); null when one still needs a kind */
  const make = (): string[] | null => {
    if (!going.length || missing.length || !city) return null;
    return going.map((it) => {
      const ll = it.lat != null && it.lon != null ? [it.lat, it.lon] : city.geo ? plateToLatLon(city, it.x, it.y) : null;
      return addHazard({
        tag: it.tag!,
        place: it.place,
        confirmations: it.e?.shared ? it.e.shared.count : 1,
        source: ride ? 'ride' : 'phone',
        rideId: ride?.id,
        eventId: it.e?.id,
        t: it.e?.t,
        date: ride ? shortDate(ride.date) : undefined,
        reading: it.why,
        still: it.still || undefined,
        lat: ll?.[0],
        lon: ll?.[1],
      }).id;
    });
  };
  /** one tap: to your reports and on to the city's dashboard, then the report tab with the
   *  line, the points and the undo */
  const sendAll = () => {
    if (!going.length) {
      if (joined) navigate(rideId ? `/m/rides/${rideId}` : '/m/report');
      return;
    }
    const ids = make();
    if (!ids) return;
    navigate(`/m/report?sent=${sendHazards(ids, 'dashboard').id}`);
  };
  /** the quiet way: to your reports first, as new, to send from the report tab */
  const save = () => {
    const ids = make();
    if (ids) navigate(`/m/report?saved=${ids[0]}&n=${ids.length}`);
  };

  if (rideId && failed) return <EmptyLine>this ride could not be opened.</EmptyLine>;
  if (rideId && !data) return <EmptyLine>opening the ride</EmptyLine>;

  const dup = selItem ? sameAs(selItem) : null;
  const whoOf = (o: Other) => reporterOf(o.h).handle;
  const countOf = (o: Other) => o.h.confirmations + (acts.seen.includes(o.h.id) ? 1 : 0);

  return (
    <div className="cl-m-page cl-sv cl-sv--form cl-rb">
      <section className="cl-sv-panel cl-rb-head">
        <p className="cl-rb-back">
          <TextLink quiet onClick={() => navigate(rideId ? `/m/rides/${rideId}` : '/m/report')}>
            {rideId ? 'back to the ride' : 'your reports'}
          </TextLink>
        </p>
        <h1 className="heading cl-sv-title">{ride ? 'report from this ride' : 'report a hazard'}</h1>
        {ride ? (
          <p className="cl-sv-label cl-sv-sub">
            {shortLabel(ride.label)} · {shortDate(ride.date)}
          </p>
        ) : null}
        <p className="cl-sv-label cl-rb-how">
          {ride
            ? 'the unit picked these from your flags and one of each kind it read. untick any you do not want, or tap the map to add one more.'
            : 'tap the map where it was, then say what it was. you can add more than one.'}
        </p>
      </section>

      <section className="cl-sv-mapblock cl-rb-mapblock">
        {city ? (
          <BatchMap city={city} route={ride?.route} pins={pins} marks={marks} selected={sel} onTap={addAt} onPin={pick} />
        ) : (
          <p className="meta cl-fm__wait">drawing the map</p>
        )}

        {/* the kinds, right under the map, for the one just placed (or chosen with no kind) */}
        {selItem && needsKind ? (
          <div className="cl-rb-kinds" ref={kindRow}>
            <p className="cl-sv-label cl-rb-kinds__q">
              {selItem.tag ? (
                <>
                  <b className="cl-rb-kinds__now">{SHORT[selItem.tag] || selItem.tag}</b>, {selItem.place}. tap the map to add another, or change the kind:
                </>
              ) : (
                <>what was it, at {selItem.place}?</>
              )}
            </p>
            <div className="cl-rb-kinds__list" role="radiogroup" aria-label="what kind of hazard">
              {TAGS.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={selItem.tag === t}
                  className={cx('cl-rb-kinds__k', selItem.tag === t && 'cl-rb-kinds__k--on')}
                  onClick={() => set(selItem.key, { tag: t, on: true })}
                >
                  {SHORT[t] || t}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div ref={kindRow} />
        )}

        {/* already reported nearby: add yours to it rather than send it twice */}
        {selItem && dup ? (
          acts.seen.includes(dup.h.id) ? (
            <p className="cl-rb-dup">
              <span>
                you already added yours to {whoOf(dup)}&apos;s report of this · {riders(countOf(dup))}.{' '}
              </span>
              <TextLink onClick={() => (selItem.added ? setItems((l) => (l || []).filter((x) => x.key !== selItem.key)) : set(selItem.key, { on: false }))}>
                leave this one out
              </TextLink>
            </p>
          ) : (
            <p className="cl-rb-dup">
              <span>
                {whoOf(dup)} reported this · {riders(countOf(dup))}.{' '}
              </span>
              <TextLink onClick={() => join(selItem, dup)}>add yours to it</TextLink>
              <span className="cl-sv-label cl-rb-dup__fine">
                {' '}
                {dup.h.place}, {dup.h.date}
                {dup.h.source === 'fixture' ? ' · sample' : ''}
              </span>
            </p>
          )
        ) : joined ? (
          <p className="cl-rb-dup">
            <span>
              added yours to {whoOf(joined.other)}&apos;s report · {riders(countOf(joined.other))} now.{' '}
            </span>
            <TextLink onClick={unjoin}>undo</TextLink>
          </p>
        ) : null}
      </section>

      <section className="cl-sv-panel">
        <p className="subheading cl-sv-h2">
          to report <span className="cl-sv-label">{going.length}</span>
        </p>
        {items && items.length ? (
          <div className="cl-rb-list">
            {items.map((it) => {
              const near = it.joined ? null : sameAs(it);
              const theirs = it.joined ? others.find((o) => o.h.id === it.joined) : null;
              return (
                <div
                  key={it.key}
                  ref={(el) => {
                    rows.current[it.key] = el;
                  }}
                  className={cx('cl-rb-row', !it.on && 'cl-rb-row--off', sel === it.key && 'cl-rb-row--sel')}
                  onClick={() => setSel(it.key)}
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={it.on}
                    className={cx('cl-sv-hz__box', it.on && 'cl-sv-hz__box--on')}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      set(it.key, { on: !it.on });
                    }}
                    aria-label={it.on ? 'going in the report' : 'left out'}
                  >
                    {it.on ? (
                      <svg viewBox="0 0 16 16" aria-hidden>
                        <path d="M3 8.5 L6.5 12 L13 4.5" />
                      </svg>
                    ) : null}
                  </button>
                  <span className="cl-rb-pic">
                    {it.still ? (
                      <img src={it.still} alt="" loading="lazy" />
                    ) : (
                      <span className="cl-rb-picto">
                        <Picto tag={it.tag || 'other'} />
                      </span>
                    )}
                  </span>
                  <span className="cl-rb-body">
                    <span className={cx('cl-rb-kind', !it.tag && 'cl-rb-kind--empty')}>
                      <select
                        id={`kind-${it.key}`}
                        value={it.tag || ''}
                        onChange={(ev) => set(it.key, { tag: ev.target.value || null, on: true })}
                        onClick={(ev) => ev.stopPropagation()}
                        aria-label="what kind of hazard"
                      >
                        <option value="" disabled>
                          choose a kind
                        </option>
                        {TAGS.map((t) => (
                          <option key={t} value={t}>
                            {SHORT[t] || t}
                          </option>
                        ))}
                      </select>
                    </span>
                    <span className="cl-sv-label cl-rb-where">
                      {it.place}
                      {it.when ? ` · ${it.when}` : ''}
                    </span>
                    {it.flag || it.added ? (
                      <span className="cl-rb-tags">
                        <span className="cl-st-pill cl-st-pill--ink">{it.flag ? 'your flag' : 'added by you'}</span>
                      </span>
                    ) : null}
                    {it.why ? <span className="cl-rb-why">{it.why}</span> : null}
                    {theirs ? (
                      <span className="cl-sv-label cl-rb-near">added yours to {whoOf(theirs)}&apos;s report instead</span>
                    ) : near ? (
                      <span className="cl-sv-label cl-rb-near">
                        {whoOf(near)} reported this nearby · {riders(countOf(near))}.{' '}
                        {acts.seen.includes(near.h.id) ? (
                          'you added yours to it'
                        ) : (
                          <TextLink
                            onClick={(ev) => {
                              ev.stopPropagation();
                              join(it, near);
                            }}
                          >
                            add yours to it
                          </TextLink>
                        )}
                      </span>
                    ) : null}
                  </span>
                  {it.added ? (
                    <TextLink
                      quiet
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setItems((l) => (l || []).filter((x) => x.key !== it.key));
                      }}
                    >
                      remove
                    </TextLink>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="cl-sv-label">{items ? 'nothing yet. tap the map where it was.' : 'reading the ride'}</p>
        )}
        {/* the map's sources at the foot of the list, so the sticky bar stays short */}
        <MapCredit />
      </section>

      <div className="cl-sv-sendbar cl-rb-bar">
        <button type="button" className="cl-sv-cta cl-rp-way" disabled={going.length ? !!missing.length : !joined} onClick={sendAll}>
          {going.length ? `send ${going.length === 1 ? 'it' : `all ${going.length}`} to the city` : joined ? 'done' : 'nothing ticked'}
        </button>
        <p className="cl-sv-label cl-rb-note">
          {firstMissing ? (
            <>
              {missing.length === 1 ? (firstMissing.added ? 'the one you added needs a kind. ' : 'one of them needs a kind. ') : `${missing.length} of them need a kind. `}
              <TextLink
                onClick={() => {
                  setSel(firstMissing.key);
                  window.setTimeout(() => kindRow.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 0);
                }}
              >
                {missing.length === 1 ? 'choose its kind' : 'choose the first'}
              </TextLink>
            </>
          ) : !going.length && joined ? (
            'nothing new to add: yours went onto their report.'
          ) : going.length ? (
            <>
              to {OFFICE_LINE}. you can undo it.{' '}
              <TextLink onClick={save}>add to my reports first</TextLink>
            </>
          ) : (
            'tick the ones to send, or tap the map to add one.'
          )}
        </p>
      </div>
    </div>
  );
}
