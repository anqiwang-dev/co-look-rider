import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import type { City, Ride } from '../data/types';
import { OptionList } from '../components/OptionList';
import { useSize } from '../lib/useSize';
import { cx } from '../lib/util';
import { Picto, SHORT } from './HazardPicker';
import { fitView, type View } from './RidePlate';
import { hazardOn, latLonToPlate, onPlate, plateToLatLon, streetsNearPlate } from './geo';
import { loadIndex, loadPlate, loadRide, type MyHazard } from './store';
import { PanMap } from './PanMap';
import './flatmap.css';

/* the hazard maps, flat (anqi's call, nov 29: the 3d city showed nothing at phone size, so
   every map in the app is the flat plate the ride pages already use). the same drawing as
   a ride's map: the streets, the buildings as figure, the water and the parks, in the
   plate's own colours. a hazard is a disc carrying its drawing; the more riders saw it,
   the bigger the disc. yours are filled in the purple, other riders' are rings in ink.

   two maps share the drawing: HazardMap shows what has gone to the city and opens a
   hazard on a tap; PickMap is the report form's, where a tap says where a hazard was. */

/** the areas the app has a plate for. the rides were recorded on these two */
export const AREAS = [
  { id: 'cambridge', name: 'cambridge', plate: 'ride-r-2026-11-15-1409', city: 'city of cambridge · department of transportation' },
  { id: 'backbay', name: 'back bay', plate: 'backbay', city: 'boston transportation department · back bay' },
] as const;
export type AreaId = (typeof AREAS)[number]['id'];

export interface Area {
  id: AreaId;
  name: string;
  city: City;
  /** who reads a pushed hazard here */
  office: string;
}

/** the area plates, once loaded */
export function useAreas(): Area[] | null {
  const [areas, setAreas] = useState<Area[] | null>(null);
  useEffect(() => {
    let on = true;
    Promise.all(AREAS.map((a) => loadPlate(a.plate).then((city) => ({ id: a.id, name: a.name, city, office: a.city }) as Area).catch(() => null))).then(
      (l) => on && setAreas(l.filter(Boolean) as Area[]),
    );
    return () => {
      on = false;
    };
  }, []);
  return areas;
}

/** where each hazard lands: the first area it is on, and the point there */
export function placeAll(areas: Area[], hazards: MyHazard[]): Record<string, { area: AreaId; at: [number, number] }> {
  const out: Record<string, { area: AreaId; at: [number, number] }> = {};
  hazards.forEach((h) => {
    for (const a of areas) {
      const at = hazardOn(a.city, h);
      if (at) {
        out[h.id] = { area: a.id, at };
        return;
      }
    }
  });
  return out;
}

/** a place's name for a point on a plate: the two streets it sits between, else the
 *  nearest named street however far ("near putnam avenue"), never bare coordinates (dec 13
 *  walk: a tap could read "near 42.35728, -71.12889") */
export function placeNear(city: City, x: number, y: number): string {
  const two = streetsNearPlate(city, x, y);
  if (two) return two;
  let best: { name: string; d: number } | null = null;
  city.streets.forEach((s) => {
    if (!s.name) return;
    const dx = s.b[0] - s.a[0];
    const dy = s.b[1] - s.a[1];
    const L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (y - s.a[1]) * dy) / L2));
    const d = Math.hypot(s.a[0] + t * dx - x, s.a[1] + t * dy - y);
    if (!best || d < best.d) best = { name: s.name, d };
  });
  return best ? `near ${(best as { name: string }).name}` : 'a spot on the map';
}

/** the plate under everything: ground, parks, water, streets, buildings, and a route */
export function PlateLayer({ city, view, route }: { city: City; view: View; route?: [number, number][] | null }) {
  const streets = useMemo(
    () =>
      city.streets.map((s, i) => (
        <line key={i} x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} className={s.kind === 'major' ? 'cl-map-streetline cl-map-streetline--major' : 'cl-map-streetline'} />
      )),
    [city],
  );
  const d = useMemo(() => (route ? route.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('') : null), [route]);
  return (
    <svg className="cl-sv-plate" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} preserveAspectRatio="none" aria-hidden>
      <rect x={view.x} y={view.y} width={view.w} height={view.h} className="cl-map-ground" />
      <path d={city.parks} className="cl-map-park" />
      <path d={city.water} className="cl-map-water" />
      <path d={city.bridges} className="cl-map-bridge" />
      <g>{streets}</g>
      <path d={city.buildings} className="cl-map-figure" vectorEffect="non-scaling-stroke" />
      {d ? (
        <>
          <path d={d} className="cl-sv-route-case" vectorEffect="non-scaling-stroke" />
          <path d={d} className="cl-sv-route" vectorEffect="non-scaling-stroke" />
        </>
      ) : null}
    </svg>
  );
}

/** a view that holds these points clear of the edges, never closer in than `span` metres
 *  across, so one pin does not fill the screen */
function viewOf(points: [number, number][], city: City, w: number, h: number, inset: number, span = 420): View {
  if (!points.length) {
    const [, , vw, vh] = city.view;
    points = [
      [vw * 0.25, vh * 0.25],
      [vw * 0.75, vh * 0.75],
    ];
  }
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const cx0 = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy0 = (Math.min(...ys) + Math.max(...ys)) / 2;
  const pts: [number, number][] = [...points, [cx0 - span / 2, cy0 - span / 2], [cx0 + span / 2, cy0 + span / 2]];
  return fitView(pts, w, h, { top: inset, bottom: inset, side: inset }, 3);
}

/** a pin's size, px: the same for all, new or sent, however many riders saw it. smaller
 *  since dec 14 (anqi: the icons were too big); flatmap.css widens what a tap hits */
const PIN = 22;
/** a pin on the report screen's map, a little bigger: it is the one being chosen */
const BATCH_PIN = 26;

/* ---------------- the map of what went to the city ---------------- */

export interface HazardMapProps {
  hazards: MyHazard[];
  /** ids drawn as yours, filled in the purple */
  mine: string[];
  /** ids drawn as yours and new, in fluorescent yellow: not yet pushed */
  fresh?: string[];
  selected?: string | null;
  onSelect: (id: string) => void;
  height?: string;
}

export function HazardMap({ hazards, mine, fresh = [], selected = null, onSelect, height = '52vh' }: HazardMapProps) {
  // the big plate, harvard square to back bay, that you drag and pinch (anqi's call, nov 30:
  // the report tab's map was a fixed crop of one ride's plate)
  const [city, setCity] = useState<City | null>(null);
  useEffect(() => {
    let on = true;
    loadPlate('area')
      .then((c) => on && setCity(c))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);
  const placed = useMemo(() => {
    const out: Record<string, [number, number]> = {};
    if (city) hazards.forEach((h) => {
      const at = hazardOn(city, h);
      if (at) out[h.id] = at;
    });
    return out;
  }, [city, hazards]);
  const on = hazards.filter((h) => placed[h.id]);
  const off = hazards.length - on.length;
  const mineSet = new Set(mine);
  const freshSet = new Set(fresh);
  // big ones under small ones, the chosen one on top
  const order = [...on].sort((p, q) => (p.id === selected ? 1 : q.id === selected ? -1 : q.confirmations - p.confirmations));

  return (
    <div className="cl-fm">
      {city ? (
        <PanMap
          city={city}
          // opens round your reports; drag anywhere from there
          start={{ fit: on.map((h) => placed[h.id]), maxS: 1.4 }}
          height={height}
          className="cl-fm__pan"
          label="your reports: drag to move, pinch or use the buttons to zoom, tap a pin to open it"
        >
          {(v) => {
            // pins at one corner spread out, so each stays tappable (dec 14 click test)
            const spread = fanOut(order.map((h) => [(placed[h.id][0] - v.x) * v.s, (placed[h.id][1] - v.y) * v.s] as [number, number]), PIN + 2);
            return order.map((h, i) => {
              const [left, top] = spread[i];
              // one size for every pin (dec 13, anqi: the yellow and blue all the same size)
              const d = PIN;
              const kind = freshSet.has(h.id) ? 'cl-fm-pin--new' : mineSet.has(h.id) ? 'cl-fm-pin--mine' : 'cl-fm-pin--theirs';
              return (
                <button
                  key={h.id}
                  type="button"
                  className={cx('cl-fm-pin', kind, h.id === selected && 'cl-fm-pin--on')}
                  // when new ones turn purple they go one after another, a wave across the map
                  style={{ left, top, width: d, height: d, marginLeft: -d / 2, marginTop: -d / 2, transitionDelay: `${(i % 12) * 70}ms` }}
                  onClick={() => onSelect(h.id)}
                  aria-label={`${SHORT[h.tag] || h.tag} at ${h.place}, ${h.confirmations} ${h.confirmations === 1 ? 'rider' : 'riders'}`}
                >
                  <Picto tag={h.tag} />
                </button>
              );
            });
          }}
        </PanMap>
      ) : (
        <div className="cl-pan cl-pan--wait" style={{ height }}>
          <p className="meta cl-fm__wait">drawing the map</p>
        </div>
      )}
      {city && off > 0 ? (
        <p className="meta cl-fm__note">
          {on.length} of {hazards.length} on the map. {off === 1 ? 'one names a place' : `${off} name places`} outside the map.
        </p>
      ) : null}
    </div>
  );
}

/* ---------------- the report form's map: tap where it was ---------------- */

export interface Picked {
  lat: number;
  lon: number;
  place: string;
}

export interface PickMapProps {
  /** the drawing on the pin being placed */
  tag: string | null;
  /** other hazards, as small marks, so a rider sees what is already reported nearby */
  hazards: MyHazard[];
  /** the ride it happened on: its plate and its route */
  rideId?: string | null;
  /** where the pin starts (a flag's own place) */
  start?: { lat: number; lon: number } | null;
  onPick: (p: Picked) => void;
  height?: string;
}

export function PickMap({ tag, hazards, rideId, start, onPick, height = '46vh' }: PickMapProps) {
  const areas = useAreas();
  const wrap = useRef<HTMLDivElement>(null);
  const size = useSize(wrap);
  const [ride, setRide] = useState<{ ride: Ride; plate: string } | null>(null);
  const [pick, setPick] = useState<AreaId | null>(null);
  const [pin, setPin] = useState<[number, number] | null>(null);

  // the ride's own plate and route, when the hazard was on a ride
  useEffect(() => {
    if (!rideId) return;
    let on = true;
    loadIndex()
      .then(async (l) => {
        const entry = l.find((e) => e.id === rideId);
        if (!entry?.plate || entry.fixture) return;
        const r = await loadRide(rideId);
        if (on) setRide({ ride: r, plate: entry.plate });
      })
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [rideId]);

  const rideArea = ride ? AREAS.find((a) => a.plate === ride.plate)?.id : undefined;
  const startArea = start && areas ? areas.find((a) => onPlate(a.city, start.lat, start.lon))?.id : undefined;
  const area = areas ? areas.find((a) => a.id === (pick || rideArea || startArea || 'cambridge')) || areas[0] : null;
  const placed = useMemo(() => (areas ? placeAll(areas, hazards) : {}), [areas, hazards]);
  const marks = area ? hazards.filter((h) => placed[h.id]?.area === area.id) : [];
  const route = area && ride && rideArea === area.id ? ride.ride.route : null;

  // the pin starts on the flag's own spot
  useEffect(() => {
    if (area && start && onPlate(area.city, start.lat, start.lon) && !pin) setPin(latLonToPlate(area.city, start.lat, start.lon));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area?.id, start?.lat, start?.lon]);

  const view = useMemo(() => {
    if (!area || !size.w || !size.h) return null;
    const focus: [number, number][] = route ? route : pin ? [pin] : marks.map((h) => placed[h.id].at);
    return viewOf(focus, area.city, size.w, size.h, 30, route ? 200 : 500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area?.id, size.w, size.h, !!route, !!start]);

  const tap = (ev: MouseEvent<HTMLDivElement>) => {
    if (!area || !view || !area.city.geo) return;
    const r = ev.currentTarget.getBoundingClientRect();
    const x = view.x + (ev.clientX - r.left) / view.s;
    const y = view.y + (ev.clientY - r.top) / view.s;
    setPin([x, y]);
    const [lat, lon] = plateToLatLon(area.city, x, y);
    onPick({ lat, lon, place: placeNear(area.city, x, y) });
  };

  return (
    <div className="cl-fm cl-fm--pick">
      {areas && areas.length > 1 && !route ? (
        <OptionList
          className="cl-fm__areas"
          direction="row"
          size="small"
          separator="·"
          options={areas.map((a) => ({ value: a.id, label: a.name }))}
          value={area?.id || ''}
          onChange={(v: string) => {
            setPick(v as AreaId);
            setPin(null);
          }}
          label="area"
        />
      ) : null}
      <div className="cl-sv-map cl-fm__map cl-fm__map--pick" ref={wrap} style={{ height }} onClick={tap} role="application" aria-label="tap the map where it was">
        {area && view ? (
          <>
            <PlateLayer city={area.city} view={view} route={route} />
            {marks.map((h) => {
              const [x, y] = placed[h.id].at;
              return <span key={h.id} className="cl-fm-mark" style={{ left: (x - view.x) * view.s, top: (y - view.y) * view.s }} aria-hidden />;
            })}
            {pin ? (
              <span className="cl-fm-pin cl-fm-pin--mine cl-fm-pin--drop" style={{ left: (pin[0] - view.x) * view.s, top: (pin[1] - view.y) * view.s }} aria-hidden>
                <Picto tag={tag || 'other'} />
              </span>
            ) : null}
          </>
        ) : (
          <p className="meta cl-fm__wait">drawing the map</p>
        )}
      </div>
      {/* what to do, under the map rather than on it */}
      <p className="meta cl-fm__note">{pin ? 'placed. tap again to move it' : 'tap the map where it was'}</p>
    </div>
  );
}

/* ---------------- the report screen's map: several pins, tap to add one more ---------------- */

export interface BatchPin {
  key: string;
  x: number;
  y: number;
  tag: string | null;
  /** going in the report */
  on: boolean;
}

/** a report other riders already sent, drawn quiet under the pins (in the ride plate's
 *  metres), so a rider sees what is reported nearby before adding the same again */
export interface BatchMark {
  key: string;
  x: number;
  y: number;
  tag: string;
}

export interface BatchMapProps {
  city: City;
  /** the ride it came from, drawn under the pins */
  route?: [number, number][] | null;
  pins: BatchPin[];
  /** other riders' reports, quiet */
  marks?: BatchMark[];
  selected?: string | null;
  /** a tap on the map itself, in the ride plate's metres: add one more there; the place's
   *  name comes along when the big plate named it */
  onTap: (x: number, y: number, place?: string) => void;
  onPin: (key: string) => void;
  height?: string;
}

/** the ride's map with every suggested report on it (anqi's call, nov 29): yellow while it
 *  is going in, a quiet ring when left out; a tap on the map adds one more there. on the big
 *  plate you drag and pinch when the ride lies on it (nov 30), else the ride's own plate */
/** pins that would sit on top of each other are spread round their spot, so each can be
 *  seen and tapped (dec 13: five moments of one corner were one stack) */
function fanOut(pts: [number, number][], gap: number): [number, number][] {
  const out: [number, number][] = [];
  pts.forEach(([x, y], i) => {
    let nx = x;
    let ny = y;
    for (let k = 1; k < 12 && out.some(([ox, oy]) => Math.hypot(ox - nx, oy - ny) < gap); k++) {
      const ang = i * 2.39996 + k * 0.9;
      nx = x + Math.cos(ang) * gap * (0.7 + k * 0.25);
      ny = y + Math.sin(ang) * gap * (0.7 + k * 0.25);
    }
    out.push([nx, ny]);
  });
  return out;
}

export function BatchMap(props: BatchMapProps) {
  const [area, setArea] = useState<City | null>(null);
  useEffect(() => {
    let on = true;
    loadPlate('area')
      .then((c) => on && setArea(c))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);
  const { city, route, pins } = props;
  const first = route?.[0] || (pins[0] ? ([pins[0].x, pins[0].y] as [number, number]) : null);
  const ok = !!(area && city.geo && first && onPlate(area, ...plateToLatLon(city, first[0], first[1])));
  return (
    <>
      {ok ? <BatchPan {...props} area={area!} /> : <BatchFixed {...props} />}
      {/* what to do, under the map rather than on it */}
      <p className="meta cl-fm__note">
        tap the map to add one more, or a pin to choose it.
        {props.marks?.length ? ' the small grey rings are reports other riders sent.' : ''}
      </p>
    </>
  );
}

/** other riders' reports, quiet: a small grey ring with the kind's drawing, under the pins */
function QuietMark({ m, left, top }: { m: BatchMark; left: number; top: number }) {
  return (
    <span className="cl-fm-mark cl-fm-mark--kind" style={{ left, top }} data-tag={m.tag} aria-hidden>
      <Picto tag={m.tag} />
    </span>
  );
}

function BatchPan({ city, area, route, pins, marks = [], selected = null, onTap, onPin, height = '44vh' }: BatchMapProps & { area: City }) {
  // the ride's plate to the big one and back, through latitude and longitude
  const to = (x: number, y: number) => latLonToPlate(area, ...plateToLatLon(city, x, y));
  const back = (x: number, y: number) => latLonToPlate(city, ...plateToLatLon(area, x, y));
  const line = useMemo(() => (route || []).map(([x, y]) => to(x, y)), [route, city, area]); // eslint-disable-line react-hooks/exhaustive-deps
  const at = pins.map((p) => ({ p, a: to(p.x, p.y) }));
  const quiet = useMemo(() => marks.map((m) => ({ m, a: to(m.x, m.y) })), [marks, city, area]); // eslint-disable-line react-hooks/exhaustive-deps
  // opens fitted to the ride, or to the pins when there is no ride
  const [start] = useState(() => ({ fit: line.length ? line : at.map((x) => x.a), maxS: 1.6, span: route ? 220 : 500, pad: [60, 60] as [number, number] }));
  return (
    <PanMap
      city={area}
      start={start}
      height={height}
      className="cl-fm__pan cl-fm__map--pick"
      label="the ride's map: drag to move, pinch to zoom, tap the map to add one more, tap a pin to choose it"
      onTap={(px, py, v) => {
        const ax = v.x + px / v.s;
        const ay = v.y + py / v.s;
        const [x, y] = back(ax, ay);
        onTap(x, y, placeNear(area, ax, ay));
      }}
    >
      {(v, w, h) => {
        const sx = (x: number) => (x - v.x) * v.s;
        const sy = (y: number) => (y - v.y) * v.s;
        const d = line.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join('');
        return (
          <>
            {line.length ? (
              <svg className="cl-sv-plate cl-sv-plate--over" width={w} height={h} aria-hidden>
                <path d={d} className="cl-sv-route-case" />
                <path d={d} className="cl-sv-route" />
              </svg>
            ) : null}
            {quiet.map(({ m, a }) => {
              const left = sx(a[0]);
              const top = sy(a[1]);
              return left > -10 && top > -10 && left < w + 10 && top < h + 10 ? <QuietMark key={m.key} m={m} left={left} top={top} /> : null;
            })}
            {fanOut(at.map(({ a }) => [sx(a[0]), sy(a[1])] as [number, number]), BATCH_PIN).map(([left, top], i) => ({ ...at[i], left, top })).map(({ p, left, top }) => (
              <button
                key={p.key}
                type="button"
                className={cx('cl-fm-pin', p.on ? 'cl-fm-pin--new' : 'cl-fm-pin--off', p.key === selected && 'cl-fm-pin--on')}
                style={{ left, top, width: BATCH_PIN, height: BATCH_PIN, marginLeft: -BATCH_PIN / 2, marginTop: -BATCH_PIN / 2 }}
                onClick={() => onPin(p.key)}
                aria-label={`${p.tag ? SHORT[p.tag] || p.tag : 'no kind yet'}${p.on ? ', going in' : ', left out'}`}
              >
                <Picto tag={p.tag || 'other'} />
              </button>
            ))}
          </>
        );
      }}
    </PanMap>
  );
}

function BatchFixed({ city, route, pins, marks = [], selected = null, onTap, onPin, height = '44vh' }: BatchMapProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const size = useSize(wrap);
  // fitted once to the route (or the first pins), so the map holds still as pins are added
  const view = useMemo(
    () => (size.w && size.h ? viewOf(route && route.length ? route : pins.map((p) => [p.x, p.y] as [number, number]), city, size.w, size.h, 34, route ? 200 : 600) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [city, size.w, size.h, route],
  );
  const tap = (ev: MouseEvent<HTMLDivElement>) => {
    if (!view) return;
    const r = ev.currentTarget.getBoundingClientRect();
    onTap(view.x + (ev.clientX - r.left) / view.s, view.y + (ev.clientY - r.top) / view.s);
  };
  return (
    <div className="cl-sv-map cl-fm__map cl-fm__map--pick" ref={wrap} style={{ height }} onClick={tap} role="application" aria-label="the map: tap to add one more">
      {view ? (
        <>
          <PlateLayer city={city} view={view} route={route} />
          {marks.map((m) => (
            <QuietMark key={m.key} m={m} left={(m.x - view.x) * view.s} top={(m.y - view.y) * view.s} />
          ))}
          {pins.map((p) => (
            <button
              key={p.key}
              type="button"
              className={cx('cl-fm-pin', p.on ? 'cl-fm-pin--new' : 'cl-fm-pin--off', p.key === selected && 'cl-fm-pin--on')}
              style={{ left: (p.x - view.x) * view.s, top: (p.y - view.y) * view.s, width: BATCH_PIN, height: BATCH_PIN, marginLeft: -BATCH_PIN / 2, marginTop: -BATCH_PIN / 2 }}
              onClick={(ev) => {
                ev.stopPropagation();
                onPin(p.key);
              }}
              aria-label={`${p.tag ? SHORT[p.tag] || p.tag : 'no kind yet'}${p.on ? ', going in' : ', left out'}`}
            >
              <Picto tag={p.tag || 'other'} />
            </button>
          ))}
        </>
      ) : (
        <p className="meta cl-fm__wait">drawing the map</p>
      )}
    </div>
  );
}
