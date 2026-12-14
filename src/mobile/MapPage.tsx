import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { City } from '../data/types';
import { cx } from '../lib/util';
import { OptionList } from '../components/OptionList';
import { Picto, SHORT } from './HazardPicker';
import { groupKeys, groupsOf, type Box, type CrowdGroup, type CrowdMapHandle, type CrowdPoint } from './CrowdMap';
import { PlaceMap, PlaceThumb, type MapPhoto, type MapPlace } from '../pl/PlaceMap';
import { Sketch } from '../pl/Bubble';
import { FRAMES } from './frames';
import { MapCredit } from './PanMap';
import { FAMILIES, familyOf } from './families';
import { hazardOn, latLonToPlate, streetsNearPlate } from './geo';
import { STATUS_WORDS, dateValue, isMine, loadCrowd, loadPlate, othersPhotos, photoOf, shared, today, useAllHazards, type MyHazard } from './store';
import { HazardSheet } from './ReportFlow';
import { checksWithMine, saidGone, useRiderActs } from './riders';
import { useSettings } from './settings';
import { Face } from './Faces';
import { reporterOf, ridersOf, type Rider } from './people';
import { dayAfter } from './cityActs';
import { Status, type Rung } from '../pl/glyphs';
import './fix-map.css';

/* the map tab is the community map (anqi's calls, nov 28 and 29): what riders have sent to
   the city, everyone's together, on a real map you drag and pinch from harvard square to
   back bay, printed as one halftone field (CrowdMap). it is not your own map (that is the
   report tab, with the drawings). the list under it follows the map, the way a map app's
   results follow it: move to a new street and its places come up. most of the reports here
   are made-up samples, there to show the map with many riders on it, and say so. counts
   and places only, never a rider, a route or a name.

   dec 13, fix round:
   - one grouping for the map, the list and the sheet (CrowdMap's groupsOf): a place is
     its reports at one corner, so "putnam avenue at magee street · 16 reports" reads the
     same on the map's line, the list row and the sheet.
   - a tap on a patch opens its place at once; a tap on bare ground says so under the map.
   - the open sheet is in the address (?group= or ?open=), so the phone's back closes it
     and leaves the map where it was, the place still ringed.
   - the map shows what is still out there: fixed reports and ones riders say are gone
     stay off it; this week, this month or all time.
   - bubbles (anqi, dec 13: "in each bubble, the place in that area that most needs
     attention"): once the map settles, the places in view that most need attention, a few
     spread apart, each in a small bubble on the map with its name, its kind and its count,
     and its photo where one was taken there. a tap opens it as a tap on its patch does.

   dec 14, round 2 (anqi: "the phone map should be simpler than the pc one ... tapping one
   shows the other riders' photos"):
   - the map is CrowdMap's phone variant: a count badge on each place of 3 or more, and one
     bubble, the place in view most in need.
   - a place's sheet opens on the riders' photos from there: real frames taken within 40 m
     only (store's photoOf and othersPhotos), each with who took it and when, another
     rider's in its blurred copy; "no photos from here yet" where there are none.
   - the kind's drawing at the left of each row is smaller, level with its first line. */

/** where a report stands at the city, as the status ladder says it (dec 14: the same
 *  circle on the map's sheets as on your reports and the planner's desk) */
const RUNGS: Rung[] = ['sent', 'seen', 'backed', 'working', 'fixed', 'closed'];
function rungOfReport(h: MyHazard & { seenOn?: string; thumbsOn?: string }): Rung {
  if (h.status === 'closed without action') return 'closed';
  if (h.status === 'resolved') return 'fixed';
  if (h.status === 'in progress') return 'working';
  if (h.thumbsOn) return 'backed';
  if (h.seenOn || h.status === 'acknowledged') return 'seen';
  return 'sent';
}
const furthestRung = (hs: MyHazard[]): Rung => hs.reduce<Rung>((b, h) => (RUNGS.indexOf(rungOfReport(h)) > RUNGS.indexOf(b) ? rungOfReport(h) : b), 'sent');

// where it opens: cambridgeport, round putnam avenue, where the rides were, with the
// corner most reported (putnam avenue at magee street) and its hoop wholly in view
const START = { lat: 42.3662, lon: -71.1105, s: 0.5 };

type When = 'week' | 'month' | 'all';
const WHEN: { id: When; label: string; days: number }[] = [
  { id: 'week', label: 'this week', days: 7 },
  { id: 'month', label: 'this month', days: 30 },
  { id: 'all', label: 'all time', days: Infinity },
];

/* the sheet that is open lives in the address: a tap pushes it, the phone's back pops it.
   pushed straight onto the browser's history, not through the router: the router would
   open the tab afresh (its screens are keyed by each visit) and the map would lose its
   place. the router's own state is carried along, so its back and forward still line up. */
interface SheetAt {
  open: string | null;
  group: string | null;
}
const readSheet = (): SheetAt => {
  const q = new URLSearchParams(window.location.search);
  return { open: q.get('open'), group: q.get('group') };
};
function sheetUrl(next: SheetAt): string {
  const u = new URL(window.location.href);
  (['open', 'group'] as const).forEach((k) => {
    if (next[k]) u.searchParams.set(k, next[k]!);
    else u.searchParams.delete(k);
  });
  return u.pathname + u.search + u.hash;
}

/* the map opens a place as the finger lifts; the click the phone sends after it would land
   on the sheet that has just come up under the finger, so that one click is dropped */
function swallowClick() {
  const until = performance.now() + 450;
  const drop = (e: MouseEvent) => {
    window.removeEventListener('click', drop, true);
    if (performance.now() < until) {
      e.stopPropagation();
      e.preventDefault();
    }
  };
  window.addEventListener('click', drop, true);
  window.setTimeout(() => window.removeEventListener('click', drop, true), 500);
}

/** the riders' photos from a place, each once: each report's own frame and the frames of the
 *  others who saw it, who took it and when (the dates the report's own sheet gives them).
 *  yours as you took it; anyone else's only in its blurred copy */
interface PlacePhoto {
  key: string;
  /** the report it belongs to */
  id: string;
  src: string;
  rider: Rider;
  date: string;
}
// the report sheet's own hash (ReportFlow), so a photo's date here is the date it gives
const dateHash = (s: string) => {
  let x = 0;
  for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) >>> 0;
  return x;
};
function photosAt(list: MyHazard[]): PlacePhoto[] {
  const out: PlacePhoto[] = [];
  const had = new Set<string>();
  list.forEach((h) => {
    const own = photoOf(h);
    const rs = ridersOf(h);
    if (!own.none && !had.has(own.src)) {
      had.add(own.src);
      out.push({ key: h.id + '/own', id: h.id, src: isMine(h) ? own.src : shared(own.src), rider: rs[0], date: h.date });
    }
    othersPhotos(h).forEach((src, i) => {
      if (had.has(src)) return;
      had.add(src);
      out.push({ key: `${h.id}/${i}`, id: h.id, src: shared(src), rider: rs[i + 1] || rs[0], date: dayAfter(h.date, dateHash(h.id + '/' + i) % 4) });
    });
  });
  return out;
}

const kindsOf = (hs: MyHazard[]): string => {
  const c = new Map<string, number>();
  hs.forEach((h) => c.set(SHORT[h.tag] || h.tag, (c.get(SHORT[h.tag] || h.tag) || 0) + 1));
  const k = [...c.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  return k.length <= 2 ? k.join(' and ') : `${k.slice(0, 2).join(', ')} and ${k.length - 2} more`;
};

/** the kinds in a word on the chips (dec 14: fewer words round the map) */
const FAM_SHORT: Record<string, string> = { surface: 'surface', blocked: 'blocked', passing: 'passes', layout: 'layout' };

/** the most reported kind at a place */
const topKind = (hs: MyHazard[]): string | undefined => {
  const c = new Map<string, number>();
  hs.forEach((h) => c.set(h.tag, (c.get(h.tag) || 0) + 1));
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
};
/** a rider's photo from a place: only one taken within 40 m (photoOf), another rider's in
 *  its blurred copy, of the kind most reported there first */
const photoAtPlace = (hs: MyHazard[]): string | undefined => photosAt(hs)[0]?.src;

export function MapPage() {
  const navigate = useNavigate();
  const all = useAllHazards();
  const [city, setCity] = useState<City | null>(null);
  const [crowd, setCrowd] = useState<MyHazard[]>([]);
  const [fam, setFam] = useState<string | null>(null);
  const [when, setWhen] = useState<When>('month');
  const [box, setBox] = useState<Box | null>(null);
  // the box the list follows: held still while the map flies to a row that was tapped
  const [listBox, setListBox] = useState<Box | null>(null);
  const holdList = useRef(0);
  const [sheet, setSheet] = useState<SheetAt>(readSheet);
  // the place last opened, ringed on the map and named under it after its sheet closes
  const [sel, setSel] = useState<string | null>(null);
  const map = useRef<CrowdMapHandle>(null);
  const block = useRef<HTMLElement>(null);
  const acts = useRiderActs();
  const { share } = useSettings();
  const following = new Set(acts.follow);

  useEffect(() => {
    let on = true;
    loadPlate('area').then((c) => on && setCity(c));
    loadCrowd()
      .then((l) => on && setCrowd(l))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);

  // the phone's back (and forward) moves between sheets without leaving the map
  useEffect(() => {
    const f = () => setSheet(readSheet());
    window.addEventListener('popstate', f);
    return () => window.removeEventListener('popstate', f);
  }, []);
  const pushSheet = (next: SheetAt) => {
    window.history.pushState({ ...(window.history.state || {}), clMapSheet: true }, '', sheetUrl(next));
    setSheet(next);
  };
  const closeSheet = () => {
    // a sheet this page pushed goes the way it came; one opened from a link drops out of
    // the address and the map stays
    if (window.history.state?.clMapSheet) window.history.back();
    else {
      const next = { open: null, group: null };
      window.history.replaceState(window.history.state, '', sheetUrl(next));
      setSheet(next);
    }
  };

  // everything sent to the city: the riders round you (samples), and yours among them
  // yours show only while you share them (the me tab's settings)
  const sent = useMemo(() => [...all.filter((h) => h.sentOn && (share || !isMine(h))), ...crowd], [all, crowd, share]);
  const byId = useMemo(() => new Map(sent.map((h) => [h.id, h])), [sent]);
  // every report on the plate, each with its place's group, fixed once whatever the filters
  const placed = useMemo(() => {
    if (!city) return [] as { h: MyHazard; p: CrowdPoint }[];
    const out: { h: MyHazard; p: CrowdPoint }[] = [];
    sent.forEach((h) => {
      const at = h.lat != null && h.lon != null ? latLonToPlate(city, h.lat, h.lon) : hazardOn(city, h);
      if (!at || at[0] < 0 || at[1] < 0 || at[0] > city.view[2] || at[1] > city.view[3]) return;
      out.push({ h, p: { id: h.id, x: at[0], y: at[1], fam: familyOf(h.tag), riders: h.confirmations, place: h.place } });
    });
    const keys = groupKeys(out.map((x) => x.p));
    out.forEach((x) => (x.p.group = keys.get(x.p.id)));
    return out;
  }, [city, sent]);

  // what is still out there: in the time asked, not fixed, not gone by what riders say
  const now = dateValue(today());
  const days = WHEN.find((x) => x.id === when)!.days;
  const inTime = (h: MyHazard) => now - dateValue(h.date) < days;
  const offMap = (h: MyHazard) => h.status === 'resolved' || saidGone(checksWithMine(h, acts));
  const live = useMemo(
    () => placed.filter(({ h }) => inTime(h) && !offMap(h)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [placed, when, acts, now],
  );
  const ofKind = (x: { p: CrowdPoint }) => !fam || x.p.fam === fam;
  const points = useMemo(() => live.filter(ofKind).map((x) => x.p), [live, fam]); // eslint-disable-line react-hooks/exhaustive-deps
  // the same places the map prints, so every count agrees
  const groups = useMemo(() => groupsOf(points), [points]);
  const groupBy = useMemo(() => new Map(groups.map((g) => [g.key, g])), [groups]);

  const inBox = (b: Box | null, x: number, y: number) => !!b && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
  // the kinds' counts: what is in view now
  const here = useMemo(() => live.filter(({ p }) => inBox(box, p.x, p.y)), [live, box]);
  // the list: the places in view, the most reports first
  const listed = useMemo(() => groups.filter((g) => inBox(listBox, g.x, g.y)), [groups, listBox]);
  const rows = listed.slice(0, 8);
  const listN = listed.reduce((a, g) => a + g.n, 0);

  // a place's name: its corner, or its street and the nearest street across it
  const nameOf = (g: CrowdGroup): string => {
    const place = g.place || '';
    if (place.includes(' at ') || !city) return place || 'this spot';
    const near = streetsNearPlate(city, g.x, g.y);
    // a phone's own position ("near 42.36, -71.10") reads better as its streets
    if (!place || /\d/.test(place)) return near || place || 'this spot';
    const other = near?.split(' at ').find((s) => s !== place);
    return other && near?.includes(place) ? `${place} near ${other}` : place;
  };

  // the map's places: each with its count, its busiest kind, and a rider's photo from there
  const mapPlaces = useMemo<MapPlace[]>(
    () =>
      groups.map((g) => {
        const hs = g.ids.map((id) => byId.get(id)).filter(Boolean) as MyHazard[];
        return { key: g.key, x: g.x, y: g.y, n: g.n, photo: photoAtPlace(hs), tag: topKind(hs) };
      }),
    [groups, byId],
  );

  // riders' photos, each where it was taken (dec 14, late, anqi: "put other people's photos
  // in"): the unit's own frames from the nov 15 rides, in their blurred copies, a sample
  const mapPhotos = useMemo<MapPhoto[]>(
    () =>
      city
        ? FRAMES.map((f, i) => {
            const [x, y] = latLonToPlate(city, f.lat, f.lon);
            return { key: `f${i}`, x, y, src: shared(f.src), tag: f.tags[0] || 'other', place: f.place } as MapPhoto & { place: string };
          })
        : [],
    [city],
  );
  // the strip under the map: a dozen of them, spread along the streets
  const strip = useMemo(() => {
    const out: (MapPhoto & { place?: string })[] = [];
    mapPhotos.forEach((p) => {
      if (out.length < 12 && !out.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 45)) out.push(p);
    });
    return out;
  }, [mapPhotos]);
  const openPhoto = (p: MapPhoto) => {
    const near = [...groups].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (near && Math.hypot(near.x - p.x, near.y - p.y) < 60) openRow(near);
    else map.current?.flyTo(p.x, p.y, 2);
  };

  const start = useMemo(() => {
    if (!city) return null;
    const [x, y] = latLonToPlate(city, START.lat, START.lon);
    return { x, y, s: START.s };
  }, [city]);

  const open = sheet.open ? byId.get(sheet.open) || null : null;
  const group = sheet.group ? groupBy.get(sheet.group) || null : null;
  const groupList = group ? (group.ids.map((id) => byId.get(id)).filter(Boolean) as MyHazard[]).sort((a, b) => b.confirmations - a.confirmations) : [];
  // the same place's reports the map leaves out: fixed, or gone by what riders say
  const groupOff = useMemo(
    () => (sheet.group ? placed.filter((x) => x.p.group === sheet.group && ofKind(x) && inTime(x.h) && offMap(x.h)).map((x) => x.h) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sheet.group, placed, fam, when, acts, now],
  );
  // the ring: the report that is open, else the place last opened

  // opened from a link (a place you follow, a report on your way): fly there, ring it, and
  // reach back far enough in time to show it. only the address the page opened on, once
  const linked = useRef<string | null>(readSheet().open);
  useEffect(() => {
    const want = linked.current;
    if (!want) return;
    const hit = placed.find((x) => x.h.id === want);
    if (!hit) return;
    linked.current = null;
    setSel(hit.p.group || null);
    if (!inTime(hit.h)) setWhen('all');
    // the map measures itself a moment after the plate arrives
    window.setTimeout(() => map.current?.flyTo(hit.p.x, hit.p.y, 1.6), 80);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placed]);

  const openGroup = (g: CrowdGroup) => {
    setSel(g.key);
    if (g.n === 1) pushSheet({ open: g.ids[0], group: null });
    else pushSheet({ open: null, group: g.key });
  };
  // a row: bring the map into view first, then move it, and keep the list as it is
  const openRow = (g: CrowdGroup) => {
    const el = block.current;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.top > window.innerHeight * 0.4) window.scrollTo({ top: Math.max(0, window.scrollY + r.top - 60), behavior: 'auto' });
    }
    holdList.current = performance.now() + 700;
    map.current?.flyTo(g.x, g.y, 1.6);
    openGroup(g);
  };
  const settled = (b: Box) => {
    setBox(b);
    if (performance.now() > holdList.current) setListBox(b);
    else holdList.current = 0;
  };

  const whenLabel = WHEN.find((x) => x.id === when)!.label;

  return (
    <div className="cl-sv cl-sv--community cl-crowd">
      <section className="cl-sv-panel cl-sv-head cl-crowd__head">
        <h1 className="heading cl-sv-title">community</h1>
        <OptionList
          className="cl-crowd__when"
          direction="row"
          separator="·"
          options={WHEN.map((x) => ({ value: x.id, label: x.id === 'all' ? 'all' : x.id }))}
          value={when}
          onChange={(v: When) => setWhen(v)}
          label="how far back the map reaches"
        />
      </section>

      <section className="cl-sv-mapblock cl-crowd__block" ref={block}>
        {/* the kinds, with what is in view now: a filter (the map's colours say how many) */}
        <div className="cl-crowd__fams" role="radiogroup" aria-label="which kind the map shows">
          <button type="button" role="radio" aria-checked={!fam} className={cx('cl-crowd__fam', !fam && 'cl-crowd__fam--on')} onClick={() => setFam(null)}>
            all <span className="cl-crowd__fam-n">{here.length}</span>
          </button>
          {FAMILIES.filter((f) => f.id !== 'other').map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={fam === f.id}
              className={cx('cl-crowd__fam', fam === f.id && 'cl-crowd__fam--on')}
              onClick={() => setFam(fam === f.id ? null : f.id)}
            >
              <span className={`cl-crowd__sw cl-crowd__sw--${f.id}`} aria-hidden />
              {FAM_SHORT[f.id] || f.name} <span className="cl-crowd__fam-n">{here.filter((x) => x.p.fam === f.id).length}</span>
            </button>
          ))}
        </div>
        {city && start ? (
          <PlaceMap
            ref={map}
            city={city}
            places={mapPlaces}
            start={start}
            selected={sel}
            height="52vh"
            onSettle={settled}
            onPlace={(k) => {
              const g = groupBy.get(k);
              if (!g) return;
              swallowClick();
              openGroup(g);
            }}
            onMiss={() => setSel(null)}
            photos={mapPhotos}
            onPhoto={openPhoto}
          />
        ) : (
          <div className="cl-pan cl-pan--wait" style={{ height: '52vh' }} />
        )}
      </section>

      {strip.length ? (
        <section className="pl pl-strip" aria-label="riders' photos">
          <div className="pl-strip__row">
            {strip.map((p) => (
              <button key={p.key} type="button" className="pl-strip__ph" onClick={() => openPhoto(p)} aria-label={`a rider's photo, ${SHORT[p.tag] || p.tag}: show it on the map`}>
                <img src={p.src} alt="" loading="lazy" />
                <span className="pl-strip__kind">
                  <Sketch tag={p.tag} />
                </span>
              </button>
            ))}
          </div>
          <p className="pl-cap pl-strip__cap">riders’ photos · sample · faces and plates blurred</p>
        </section>
      ) : null}

      <section className="cl-sv-panel">
        <div className="cl-sv-listhead">
          <p className="subheading cl-sv-h2">near here</p>
          <span className="cl-sv-label">{listN} reports</span>
        </div>
        {rows.length ? (
          <div className="pl pl-near">
            {rows.map((g) => {
              const hs = g.ids.map((id) => byId.get(id)).filter(Boolean) as MyHazard[];
              const pic = photoAtPlace(hs);
              return (
                <button key={g.key} type="button" className={cx('pl-near__row', g.key === sel && 'pl-near__row--on')} onClick={() => openRow(g)}>
                  <PlaceThumb photo={pic} tag={topKind(hs)} size={52} />
                  <span className="pl-near__text">
                    <span className="pl-h3">{nameOf(g)}</span>
                    <span className="pl-near__sub">
                      <Status rung={furthestRung(hs)} words={kindsOf(hs)} />
                      {g.ids.some((id) => following.has(id)) ? <span className="pl-tag pl-tag--on">following</span> : null}
                    </span>
                  </span>
                  <span className="pl-near__n">{g.n}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="cl-sv-label">{listBox ? 'nothing here yet. drag the map to another street.' : ''}</p>
        )}
        <p className="meta cl-sv-label cl-sv-community__fine">sample reports · counts and places only, never names or routes</p>
        <MapCredit />
      </section>

      {sheet.group && !open ? (
        <div className="cl-sv-sheet" role="dialog" aria-label={`reports at ${group ? nameOf(group) : 'this place'}`}>
          <div className="cl-sv-sheet__in cl-sv">
            <p className="cl-sv-sheet__top">
              <span className="cl-sv-label">
                {groupList.length} {groupList.length === 1 ? 'report' : 'reports'} here
              </span>
              <button type="button" className="cl-sv-sheet__close" onClick={closeSheet}>
                close
              </button>
            </p>
            <section className="cl-sv-panel">
              <PlacePhotos list={[...groupList, ...groupOff]} onOpen={(id) => pushSheet({ open: id, group: sheet.group })} />
              <p className="heading cl-pp__place">{group ? nameOf(group) : (groupOff[0]?.place ?? 'this place')}</p>
              <p className="cl-sv-label">
                {groupList.reduce((a, h) => a + h.confirmations, 0)} riders · {whenLabel}
                {fam ? ` · ${FAMILIES.find((f) => f.id === fam)?.name}` : ''}
              </p>
              {groupList.length ? (
                <p className="pl pl-standing">
                  <span className="pl-lbl">where it stands at the city</span>
                  <Status rung={furthestRung(groupList)} />
                  <span className="pl-cap">
                    {RUNGS.slice(1, 4)
                      .map((r) => [r, groupList.filter((h) => rungOfReport(h) === r).length] as const)
                      .filter(([, n]) => n)
                      .map(([r, n]) => `${n} ${r === 'working' ? 'being worked on' : r}`)
                      .join(' · ') || 'sent, not opened yet'}
                  </span>
                </p>
              ) : null}
              <ReportRows list={groupList} onOpen={(id) => pushSheet({ open: id, group: sheet.group })} />
              {groupOff.length ? (
                <>
                  <p className="subheading cl-crowd__offhead">fixed or gone</p>
                  <p className="cl-sv-label">
                    {groupOff.length} more here {groupOff.length === 1 ? 'is' : 'are'} off the map
                  </p>
                  <ReportRows list={groupOff} onOpen={(id) => pushSheet({ open: id, group: sheet.group })} pill={(h) => (h.status === 'resolved' ? STATUS_WORDS.resolved : 'gone, riders say')} />
                </>
              ) : null}
            </section>
          </div>
        </div>
      ) : null}

      {open ? (
        <HazardSheet
          h={open}
          onPush={() => navigate(`/m/report?send=dashboard&ids=${open.id}`)}
          onEmail={() => navigate(`/m/report?send=email&ids=${open.id}`)}
          onCity={() => navigate('/m/city')}
          onClose={closeSheet}
        />
      ) : null}
    </div>
  );
}

/** the riders' photos from a place, a strip at the top of its sheet; a tap opens the report
 *  a photo belongs to */
function PlacePhotos({ list, onOpen }: { list: MyHazard[]; onOpen: (id: string) => void }) {
  const photos = useMemo(() => photosAt(list), [list]);
  if (!photos.length) return <p className="cl-sv-label cl-crowd__nophotos">no photos from here yet</p>;
  return (
    <div className="cl-crowd__photos">
      {photos.map((p) => (
        <button key={p.key} type="button" className="cl-crowd__photo" onClick={() => onOpen(p.id)} aria-label={`photo by ${p.rider.handle}, ${p.date}: open the report`}>
          <span className="cl-crowd__photo-img">
            <img src={p.src} alt="" loading="lazy" draggable={false} />
          </span>
          <span className="cl-crowd__photo-who">
            <Face rider={p.rider} size={16} />
            <span className="cl-crowd__photo-name">{p.rider.handle}</span>
          </span>
          <span className="cl-sv-label cl-crowd__photo-date">{p.date}</span>
        </button>
      ))}
    </div>
  );
}

function ReportRows({ list, onOpen, pill }: { list: MyHazard[]; onOpen: (id: string) => void; pill?: (h: MyHazard) => string }) {
  return (
    <div className="cl-pp__list cl-pp__list--top">
      {list.map((h) => (
        <button key={h.id} type="button" className="cl-pp__row" onClick={() => onOpen(h.id)}>
          <span className="cl-sv-sheet__picto cl-sv-sheet__picto--theirs">
            <Picto tag={h.tag} />
          </span>
          <span className="cl-pp__text">
            <span className="ui-strong">{SHORT[h.tag] || h.tag}</span>
            <span className="cl-sv-label cl-pp__by">
              <Face rider={reporterOf(h)} size={16} /> {reporterOf(h).handle} · {h.date} · {h.confirmations} {h.confirmations === 1 ? 'rider' : 'riders'}
            </span>
          </span>
          {pill ? <span className="cl-st-pill">{pill(h)}</span> : <Status rung={rungOfReport(h)} />}
        </button>
      ))}
    </div>
  );
}
