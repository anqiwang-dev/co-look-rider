import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { City, ReportStatus } from '../data/types';
import { OptionList } from '../components/OptionList';
import { PlateSwitch } from '../components/PlateSwitch';
import { cx } from '../lib/util';
import { BloomKey, CrowdMap, type CrowdMapHandle, type CrowdPoint } from '../mobile/CrowdMap';
import { MapCredit } from '../mobile/PanMap';
import { CityGlyph } from '../mobile/CityGlyph';
import { cityAct, cityActOf, cityEvents, citySet, dayAfter, deskAct, useCityActs, useDeskActs, withCity, type CityAct, type DeskAct, type WithCity } from '../mobile/cityActs';
import { DESKS, ageOf, cambridgeLine, designPlaces, deskOf, dotFam, finds, inCambridge, inside, placeKind, readReport, riderOf, weekPicks, type Desk, type Place } from '../mobile/cityRead';
import { hazardOn, latLonToPlate, plateToLatLon } from '../mobile/geo';
import { MAX_PICKS, STALE_DAYS, analyse, bubblesOf, type AiReport, type Analysis, type Finding, type FindingKind } from '../mobile/cityAi';
import { SHORT } from '../mobile/HazardPicker';
import { Face } from '../mobile/Faces';
import { reporterOf, reportsBy } from '../mobile/people';
import { checksWithMine, followersOf, saidGone, thanksOf, useRiderActs } from '../mobile/riders';
import { STATUS_WORDS, dateValue, isMine, loadCrowd, loadPlate, sharedPhotoOf, today, useAllHazards, type MyHazard } from '../mobile/store';
import './city.css';
import './citydash.css';

/* the city's dashboard, on a computer (anqi's call, nov 30). the big map on the right,
   everyone's pushes as a halftone field; on the left what a planner works through. six
   tabs: an overview (the figures, what to look at first, what riders just pushed), what to
   look into (co-look's analysis of what repeats across reports, dec 13), the three desks a
   report goes to (the surface: maintenance crews; in the way: enforcement, sanitation,
   permits; street design: planning, gathered by place) and every report.

   dec 13 (the city walk, against seeclickfix, the 311 consoles, strava metro and boston's
   vision zero map):
   - what the planner does reaches the riders only by an act: "mark seen", "back it", a
     status, a line back. opening a report is the planner's own business (kept in
     cityActs' desk store with assignments, internal notes and unsent drafts).
   - a status saves the moment it is picked ("saved. undo"); a line back is a draft per
     report until it is sent; "fixed" needs a line back.
   - the tab, the report, the place, the range and the filters live in the address, so back,
     forward, esc and a copied link all work.
   - one time range drives the figures, the lists and the map; it is cambridge's dashboard,
     so reports past the city line (the real boundary, cityRead.ts) are left out unless
     asked for, and never recommended.
   riders are never named beyond the handle they chose; the sample reports say sample. */

type Tab = 'week' | 'look' | Desk | 'all';
type Range = 'week' | '30' | 'all';
type Step = 'new' | 'opened' | 'seen' | 'backed' | 'working' | 'fixed' | 'closed';
type Show = 'open' | Step | 'all';
type Sort = 'riders' | 'newest' | 'days';
/** what a view opened from this one carries in its history entry: how many views deep it
 *  is, and whether it was opened from a place (so back goes to the place) */
interface HistState {
  depth?: number;
  up?: 'place' | 'list';
}

/** a report as the dashboard holds it: the city's side, and the desk's own */
export interface Row extends WithCity {
  /** opened here (the rider is not told) */
  opened?: boolean;
  /** past the cambridge city line */
  outside?: boolean;
  /** the team it is assigned to (internal) */
  assign?: string;
  /** pushes merged into this one */
  mergedIds?: string[];
}

const START = { lat: 42.3655, lon: -71.1085, s: 0.42 };
const OPEN = (h: MyHazard) => !['resolved', 'closed without action'].includes(h.status);
const RANGES: { id: Range; label: string; days: number; words: string }[] = [
  { id: 'week', label: 'this week', days: 7, words: 'this week' },
  { id: '30', label: '30 days', days: 30, words: 'in the last 30 days' },
  { id: 'all', label: 'all', days: Infinity, words: 'since the first push' },
];
const STEP_WORDS: Record<Step, string> = {
  new: 'not opened',
  opened: 'opened',
  seen: 'seen',
  backed: 'backed',
  working: 'being worked on',
  fixed: 'fixed',
  closed: 'closed',
};
const STEPS: Step[] = ['new', 'opened', 'seen', 'backed', 'working', 'fixed', 'closed'];
/** who a report can be assigned to: the teams the desks already name, no one else */
const TEAMS = DESKS.flatMap((d) => d.who.split(' · ')[1].split(', '));
const TABS: Tab[] = ['week', 'look', 'surface', 'way', 'design', 'all'];

/** where a report stands, in the shared words */
export function stepOf(h: Row): Step {
  if (h.status === 'closed without action') return 'closed';
  if (h.status === 'resolved') return 'fixed';
  if (h.status === 'in progress') return 'working';
  if (h.thumbsOn) return 'backed';
  if (h.seenOn) return 'seen';
  return h.opened ? 'opened' : 'new';
}

const pushedOn = (h: MyHazard) => h.sentOn || h.date;
/** "open 12 days", for a report the city has not closed */

/* where a report is, drawn from the city plate's streets, for a report with no photo (dec 13:
   a photo only shows where a unit took it, so most sample reports have none; a small map of
   the corner says more than a blank "no photo" tile) */
let AREA: City | null = null;
function WhereTile({ h, big }: { h: MyHazard; big?: boolean }) {
  const ph = sharedPhotoOf(h);
  if (!ph.none) return <img src={ph.src} alt={big ? `the street at ${h.place}` : ''} loading="lazy" />;
  if (!AREA || h.lat == null || h.lon == null) return <span className="cl-cd__where" aria-hidden />;
  const [cx0, cy0] = latLonToPlate(AREA, h.lat, h.lon);
  const R = big ? 220 : 140;
  const near = AREA.streets.filter((st) => Math.min(st.a[0], st.b[0]) < cx0 + R && Math.max(st.a[0], st.b[0]) > cx0 - R && Math.min(st.a[1], st.b[1]) < cy0 + R && Math.max(st.a[1], st.b[1]) > cy0 - R);
  return (
    <svg className="cl-cd__where" viewBox={`${cx0 - R} ${cy0 - R} ${2 * R} ${2 * R}`} role="img" aria-label={`where: ${h.place}; no photo from here yet`}>
      {near.map((st, i) => (
        <line key={i} x1={st.a[0]} y1={st.a[1]} x2={st.b[0]} y2={st.b[1]} className={st.kind === 'major' ? 'cl-cd__where-major' : 'cl-cd__where-minor'} />
      ))}
      <circle cx={cx0} cy={cy0} r={R * 0.09} className="cl-cd__where-ring" />
      <circle cx={cx0} cy={cy0} r={R * 0.035} className="cl-cd__where-dot" />
    </svg>
  );
}

/** a stretch's name, short enough for a bubble: "putnam ave", "memorial dr at fowler st" */
function shortWhere(w: string): string {
  return w
    .replace(/ between .*/, '')
    .replace(/\bmassachusetts avenue\b/g, 'mass ave')
    .replace(/\bcommonwealth avenue\b/g, 'comm ave')
    .replace(/\bavenue\b/g, 'ave')
    .replace(/\bstreet\b/g, 'st')
    .replace(/\bdrive\b/g, 'dr')
    .replace(/\broad\b/g, 'rd');
}

function openFor(h: MyHazard): string {
  const d = ageOf(pushedOn(h));
  return d === 0 ? 'open under a day' : `open ${d} ${d === 1 ? 'day' : 'days'}`;
}
const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** the city does something with a report. a sample's made-up side (seen, backed) is
 *  carried into the first real act, so acting on it never wipes what it showed */
function actOn(h: WithCity, patch: Partial<CityAct>) {
  const carry = cityActOf(h.id) ? {} : { seen: h.seenOn, thumbs: h.thumbsOn };
  cityAct(h.id, { ...carry, ...patch });
}

/** who hears what the city does, per riders.ts: whoever pushed it, and the riders who follow it */
function whoHears(hs: WithCity[], racts: ReturnType<typeof useRiderActs>): string {
  const f = hs.reduce((a, h) => a + followersOf(h, racts), 0);
  const sample = hs.some((h) => h.source === 'fixture') ? ' (sample counts)' : '';
  if (hs.length === 1) {
    const by = reporterOf(hs[0]);
    const who = by.hidden ? 'the rider who pushed it' : `${by.handle}${by.you ? ' (this phone)' : ''}, who pushed it,`;
    if (!f) return `${who} hears it on their phone${sample}.`;
    return `${who} and ${plural(f, 'rider')} who follow it hear it on their phones${sample}.`;
  }
  return `the riders who pushed these ${hs.length} reports${f ? ` and ${f.toLocaleString('en-US')} who follow them` : ''} hear it on their phones${sample}.`;
}

/* ---------------- the dashboard ---------------- */

export function CityDash({ embedded = false }: { embedded?: boolean } = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const all = useAllHazards();
  const acts = useCityActs();
  const desk = useDeskActs();
  const [crowd, setCrowd] = useState<MyHazard[] | null>(null);
  const [area, setArea] = useState<City | null>(null);
  const map = useRef<CrowdMapHandle>(null);
  const mapbox = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let on = true;
    loadPlate('area')
      .then((c) => {
        if (!on) return;
        AREA = c;
        setArea(c);
      })
      .catch(() => undefined);
    loadCrowd()
      .then((l) => on && setCrowd(l))
      .catch(() => on && setCrowd([]));
    return () => {
      on = false;
    };
  }, []);

  /* ---- the address: tab, report, place, range, filters ---- */
  const mine = params.get('mine') === '1';
  const withOutside = params.get('outside') === '1';
  const tabP = params.get('tab') as Tab | null;
  const tab: Tab = tabP && TABS.includes(tabP) ? tabP : mine ? 'all' : 'week';
  const rangeP = params.get('range') as Range | null;
  const range = RANGES.find((r) => r.id === rangeP) || RANGES[mine ? 2 : 0];
  const openP = params.get('open');
  const placeP = params.get('place');
  const show = (params.get('show') as Show | null) || 'open';
  const sort = (params.get('sort') as Sort | null) || 'riders';
  const q = params.get('q') || '';

  /** change the address: a new entry for a new view, the same entry for a filter */
  const go = (patch: Record<string, string | null>, how: { replace?: boolean; inner?: boolean } = {}) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v == null || v === '' ? next.delete(k) : next.set(k, v)));
    // a report or place opened from here counts how deep it is, so "back to the list" goes all the way
    const depth = (location.state as HistState | null)?.depth || 0;
    setParams(next, { replace: how.replace, state: how.inner ? ({ depth: depth + 1, up: placeP && !openP ? 'place' : 'list' } as HistState) : undefined });
  };

  /* ---- the reports: everything pushed to the dashboard, the city's side laid over ---- */
  const raw = useMemo<WithCity[]>(
    () => [...(all as WithCity[]).filter((h) => h.sentOn && h.channel === 'dashboard'), ...(crowd || []).map((h) => withCity(h, acts))],
    [all, crowd, acts],
  );
  const rawById = useMemo(() => new Map(raw.map((h) => [h.id, h])), [raw]);
  const placed = useMemo(() => {
    const out = new Map<string, [number, number]>();
    if (area)
      raw.forEach((h) => {
        const at = h.lat != null && h.lon != null ? latLonToPlate(area, h.lat, h.lon) : hazardOn(area, h);
        if (at && at[0] >= 0 && at[1] >= 0 && at[0] <= area.view[2] && at[1] <= area.view[3]) out.set(h.id, at);
      });
    return out;
  }, [area, raw]);
  // the city line on the plate, for reports that carry a place name and no position
  const line = useMemo(() => (area ? cambridgeLine().map(([la, lo]) => latLonToPlate(area, la, lo)) : null), [area]);
  const reports = useMemo<Row[]>(() => {
    const kids = new Map<string, WithCity[]>();
    raw.forEach((h) => {
      const into = desk[h.id]?.into;
      if (into && into !== h.id && rawById.has(into)) kids.set(into, [...(kids.get(into) || []), h]);
    });
    return raw
      .filter((h) => {
        const into = desk[h.id]?.into;
        return !into || !rawById.has(into);
      })
      .map((h) => {
        const k = kids.get(h.id) || [];
        const at = placed.get(h.id);
        const outside = h.lat != null && h.lon != null ? !inCambridge(h.lat, h.lon) : at && line ? !inside(at, line) : false;
        const d: DeskAct = desk[h.id] || {};
        return {
          ...h,
          confirmations: h.confirmations + k.reduce((a, x) => a + x.confirmations, 0),
          mergedIds: k.length ? k.map((x) => x.id) : undefined,
          opened: !!d.opened,
          assign: d.assign,
          outside,
        };
      });
  }, [raw, rawById, desk, placed, line]);
  const byId = useMemo(() => new Map(reports.map((h) => [h.id, h])), [reports]);

  // what this view counts: this phone's reports, or cambridge's (and past the line when asked), in the range
  const inRange = (h: MyHazard) => ageOf(pushedOn(h)) < range.days;
  const scoped = useMemo(() => reports.filter((h) => (mine ? isMine(h) : withOutside || !h.outside) && inRange(h)), [reports, mine, withOutside, range]); // eslint-disable-line react-hooks/exhaustive-deps
  const outsideN = useMemo(() => (mine ? 0 : reports.filter((h) => h.outside && inRange(h)).length), [reports, mine, range]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = useMemo(() => Object.fromEntries(DESKS.map((d) => [d.id, scoped.filter((h) => deskOf(h.tag) === d.id && OPEN(h)).length])), [scoped]) as Record<Desk, number>;
  const places = useMemo(() => designPlaces(scoped.filter(OPEN)), [scoped]);
  const planning = useMemo(() => {
    const m = new Map<string, string>();
    Object.entries(desk).forEach(([k, v]) => v.planning && k.startsWith('place:') && m.set(k.slice(6), v.planning));
    return m;
  }, [desk]);

  /* ---- what to look into: co-look's analysis (cityAi.ts) over the same reports. cambridge
     only, whatever the outside filter says (never recommended past the city line); the whole
     history goes in, so a rise and a repeat can be measured, and the range picks what counts.
     the list holds still while a planner works through it (an act must not make a card jump
     or vanish under the pointer): it is worked out again when the range changes, when new
     pushes come in, or when the tab is opened again. ---- */
  const lookP = params.get('look');
  // a suggestion's bubble shows a photo only where a real frame was taken near it, blurred
  const subOf = (key: string) => {
    const f = ai.picks.find((x) => x.key === key);
    const short: Record<FindingKind, string> = { together: 'two kinds', cluster: 'one stretch', repeat: 'back after a fix', rising: 'rising', stale: 'waiting longest', time: 'one time of day' };
    return f ? `${short[f.kind]} · ${f.n} reports` : '';
  };
  const photoSrc = (id: string) => {
    const h = byId.get(id);
    const ph = h ? sharedPhotoOf(h) : null;
    return ph && !ph.none ? ph.src : undefined;
  };
  const aiList = useMemo<AiReport[]>(
    () =>
      reports
        .filter((h) => (mine ? isMine(h) : !h.outside))
        .map((h) => {
          const at = placed.get(h.id);
          const ll = h.lat != null && h.lon != null ? [h.lat, h.lon] : area && at ? plateToLatLon(area, at[0], at[1]) : null;
          return {
            id: h.id,
            tag: h.tag,
            place: h.place,
            age: ageOf(pushedOn(h)),
            riders: h.confirmations,
            step: stepOf(h),
            lat: ll ? ll[0] : undefined,
            lon: ll ? ll[1] : undefined,
            fixedAge: h.status === 'resolved' && h.statusOn ? ageOf(h.statusOn) : undefined,
          };
        }),
    [reports, mine, area, placed],
  );
  const visits = useRef({ tab, n: 0 });
  if (visits.current.tab !== tab) visits.current = { tab, n: visits.current.n + (tab === 'look' ? 1 : 0) };
  const aiKey = `${range.id}|${mine}|${!!(area && crowd)}|${raw.length}|${visits.current.n}`;
  const aiRef = useRef<{ key: string; a: Analysis } | null>(null);
  if (!aiRef.current || aiRef.current.key !== aiKey) aiRef.current = { key: aiKey, a: analyse(aiList, { days: range.days, words: range.words }) };
  const ai = aiRef.current.a;
  const look = tab === 'look' && lookP ? ai.picks.find((f) => f.key === lookP) || null : null;
  // the map rings one place: the chosen suggestion's busiest (most reports, then most riders)
  const lookRing = useMemo(() => {
    if (!look) return null;
    const at = new Map<string, { id: string; n: number; riders: number }>();
    look.ids.forEach((id) => {
      const h = byId.get(id);
      if (!h || !placed.has(id)) return;
      const g = at.get(h.place) || { id, n: 0, riders: 0 };
      at.set(h.place, { id: g.id, n: g.n + 1, riders: g.riders + h.confirmations });
    });
    return [...at.values()].sort((a, b) => b.n - a.n || b.riders - a.riders)[0]?.id || look.ids[0];
  }, [look, byId, placed]);

  // a desk's list, or every report: filtered, searched and sorted here, so the map shows the same
  const listBase = useMemo(() => (tab === 'all' ? scoped : tab === 'surface' || tab === 'way' ? scoped.filter((h) => deskOf(h.tag) === tab) : []), [scoped, tab]);
  const listRows = useMemo(() => {
    const l = listBase.filter((h) => (show === 'all' ? true : show === 'open' ? OPEN(h) : stepOf(h) === show)).filter((h) => !q || finds(q, `${h.place} ${readReport(h).kind} ${SHORT[h.tag] || h.tag}`));
    const days = (h: Row) => (OPEN(h) ? ageOf(pushedOn(h)) : -1);
    return [...l].sort(
      (a, b) =>
        (sort === 'riders' ? b.confirmations - a.confirmations : sort === 'days' ? days(b) - days(a) : 0) ||
        ageOf(pushedOn(a)) - ageOf(pushedOn(b)) ||
        b.confirmations - a.confirmations,
    );
  }, [listBase, show, q, sort]);

  /* ---- the map: the tab's reports, the open one ringed ---- */
  // what to look into: one suggestion's reports (and the fixed one they came back after), or
  // every suggestion's together
  const lookRows = useMemo(() => {
    if (tab !== 'look') return [];
    const ids = look ? [...look.ids, ...(look.fixedId ? [look.fixedId] : [])] : ai.picks.flatMap((f) => f.ids);
    return [...new Set(ids)].map((id) => byId.get(id)).filter(Boolean) as Row[];
  }, [tab, look, ai, byId]);
  const onMap = useMemo(() => {
    const l = tab === 'week' ? scoped.filter(OPEN) : tab === 'design' ? scoped.filter((h) => deskOf(h.tag) === 'design' && OPEN(h)) : tab === 'look' ? lookRows : listRows;
    const o = openP ? byId.get(openP) : null;
    return o && !l.includes(o) ? [...l, o] : l;
  }, [tab, scoped, listRows, lookRows, openP, byId]);
  const points = useMemo<CrowdPoint[]>(
    () => onMap.filter((h) => placed.has(h.id)).map((h) => ({ id: h.id, x: placed.get(h.id)![0], y: placed.get(h.id)![1], fam: dotFam(h.tag), riders: h.confirmations })),
    [onMap, placed],
  );

  /** the view that holds most of these points: the middle nine tenths, so one stray report
   *  does not pull the map out to the whole city */
  const fitOf = (pts: CrowdPoint[]): { x: number; y: number; s: number } | null => {
    if (!pts.length) return null;
    const xs = pts.map((p) => p.x).sort((a, b) => a - b);
    const ys = pts.map((p) => p.y).sort((a, b) => a - b);
    const cut = pts.length >= 20 ? Math.floor(pts.length * 0.05) : 0;
    const x0 = xs[cut];
    const x1 = xs[xs.length - 1 - cut];
    const y0 = ys[cut];
    const y1 = ys[ys.length - 1 - cut];
    const w = mapbox.current?.clientWidth || 900;
    const h = mapbox.current?.clientHeight || 700;
    const s = Math.min((w - 120) / Math.max(x1 - x0, 400), (h - 90) / Math.max(y1 - y0, 400), 1.4);
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, s };
  };

  // where the map opens: the report or place in the address, else the overview's own view,
  // else the tab's reports; worked out once, when the plate and the reports are in
  const startRef = useRef<{ x: number; y: number; s: number } | null>(null);
  if (!startRef.current && area && crowd) {
    const o = openP ? placed.get(openP) : placeP ? placed.get(places.find((p) => p.place === placeP)?.ids[0] || '') : null;
    if (o) startRef.current = { x: o[0], y: o[1], s: 1.5 };
    else if (tab !== 'week') startRef.current = fitOf(points);
    if (!startRef.current) {
      const [x, y] = latLonToPlate(area, START.lat, START.lon);
      startRef.current = { x, y, s: START.s };
    }
  }
  const start = startRef.current;

  const fly = (id: string, s = 1.5) => {
    const at = placed.get(id);
    if (at) map.current?.flyTo(at[0], at[1], s);
  };
  // a new tab or range: fit the map to what it shows (not on the first draw: start does that)
  const fitKey = `${tab}|${range.id}|${mine}|${withOutside}`;
  const lastFit = useRef(fitKey);
  useEffect(() => {
    if (lastFit.current === fitKey) return;
    lastFit.current = fitKey;
    if (openP || placeP) return;
    const f = fitOf(points);
    if (f) map.current?.flyTo(f.x, f.y, f.s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);
  // a suggestion chosen (or let go): fit the map to its reports, or to every suggestion's
  const lookKey = tab === 'look' ? look?.key || '' : null;
  const lastLook = useRef(lookKey);
  useEffect(() => {
    if (lastLook.current === lookKey) return;
    const was = lastLook.current;
    lastLook.current = lookKey;
    if (lookKey == null || was == null || openP) return;
    const f = fitOf(points);
    if (f) map.current?.flyTo(f.x, f.y, f.s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookKey]);
  // a report or place opened (by a click, back or forward): fly there, unless the map was the click
  const noFly = useRef(false);
  const place = placeP ? places.find((p) => p.place === placeP) || null : null;
  const flyTarget = openP || (place ? place.ids[0] : null);
  const scale = openP ? 1.5 : 1.2;
  useEffect(() => {
    if (!flyTarget) return;
    if (noFly.current) noFly.current = false;
    else fly(flyTarget, scale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyTarget]);

  /* ---- moving about ---- */
  // opening a report is the planner looking at it: kept here, the rider is not told
  const openReport = (id: string) => {
    if (!desk[id]?.opened) deskAct(id, { opened: today() });
    go({ open: id, place: null }, { inner: true });
  };
  const openPlaceOf = (p: Place) => go({ place: p.place, open: null }, { inner: true });
  const back = () => {
    const st = location.state as HistState | null;
    if (st?.up === 'place') navigate(-1);
    else if (st?.depth) navigate(-st.depth);
    else go({ open: null, place: null }, { replace: true });
  };
  const switchTab = (t: Tab) => go({ tab: t === 'week' && !mine ? null : t, open: null, place: null, show: null, sort: null, q: null, look: null });
  // a suggestion is chosen by a new entry in the history, so back lets it go again
  const chooseLook = (key: string | null) => go({ look: key, open: null, place: null });

  // esc: out of a text box, then out of the report or place, then out of a suggestion
  const backRef = useRef(back);
  backRef.current = back;
  const chooseRef = useRef(chooseLook);
  chooseRef.current = chooseLook;
  const inDetail = !!(openP || placeP);
  const inLook = !!look;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT')) return t.blur(); // brand-ok: leaves the text box (focus), not a visual blur
      if (inDetail) backRef.current();
      else if (inLook) chooseRef.current(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inDetail, inLook]);

  // the list keeps its place: back from a report lands where you left it
  const view = openP ? 'o:' + openP : placeP ? 'p:' + placeP : 'l:' + tab;
  const scrolls = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const el = side.current;
    if (!el) return;
    el.scrollTop = view.startsWith('l:') ? scrolls.current.get(view) || 0 : 0;
  }, [view]);

  // a merged push opened by its old link: show the one it went into
  const openRow = openP ? byId.get(openP) || byId.get(desk[openP]?.into || '') || null : null;
  const office = 'city of cambridge · department of transportation';

  return (
    <div className={cx('cl-cd cl-crowd', embedded && 'cl-cd--in')}>
      <header className="cl-cd__top">
        {embedded ? (
          <button type="button" className="cl-cd__back" onClick={() => navigate(-1)}>
            <svg viewBox="0 0 10 16" width="7" height="12" aria-hidden>
              <path d="M8 2 L2 8 L8 14" />
            </svg>
            back
          </button>
        ) : null}
        <span className="cl-cd__mark">
          co-look <span className="cl-cd__for">for the city</span>
        </span>
        <span className="cl-cd__who">{office}</span>
        <span className="cl-cd__when">{today()}</span>
        {embedded ? null : (
          <span className="cl-cd__right">
            <button type="button" className="cl-cd__toplink" onClick={() => navigate('/m')}>
              the riders&apos; app
            </button>
            <PlateSwitch />
          </span>
        )}
      </header>

      <nav className="cl-cd__tabs" aria-label="what to look at">
        <TabButton on={tab === 'week'} onClick={() => switchTab('week')} name="overview" />
        <TabButton on={tab === 'look'} onClick={() => switchTab('look')} name="what to look into" n={ai.picks.length} />
        {DESKS.map((d) => (
          <TabButton key={d.id} on={tab === d.id} onClick={() => switchTab(d.id)} name={d.name} n={d.id === 'design' ? places.length : counts[d.id]} unit={d.id === 'design' ? 'places' : 'open'} />
        ))}
        <TabButton on={tab === 'all'} onClick={() => switchTab('all')} name="every report" n={scoped.length} />
        <span className="cl-cd__range">
          <span className="cl-cd__muted">pushed</span>
          <OptionList
            direction="row"
            size="small"
            separator="·"
            options={RANGES.map((r) => ({ value: r.id, label: r.label }))}
            value={range.id}
            onChange={(v: string) => go({ range: v === (mine ? 'all' : 'week') ? null : v }, { replace: true })}
            label="time range"
          />
        </span>
      </nav>

      <div className="cl-cd__body">
        <div
          className="cl-cd__side"
          ref={side}
          onScroll={(e) => {
            if (view.startsWith('l:')) scrolls.current.set(view, e.currentTarget.scrollTop);
          }}
        >
          {mine ? (
            <p className="cl-cd__mine">
              showing the reports from this phone ·{' '}
              <button type="button" className="cl-cd__linkbtn" onClick={() => go({ mine: null, tab: null, range: null, open: null, place: null })}>
                show all
              </button>
            </p>
          ) : null}
          {openRow ? (
            <ReportDetail
              key={openRow.id}
              h={openRow}
              reports={reports}
              onOpen={openReport}
              onBack={back}
              backTo={(location.state as HistState | null)?.up === 'place' ? 'back to the place' : tab === 'look' ? 'back to what to look into' : 'back to the list'}
            />
          ) : place ? (
            <PlaceDetail key={place.place} p={place} byId={byId} sentOn={planning.get(place.place)} onBack={back} onOpen={openReport} />
          ) : tab === 'look' ? (
            <Look ai={ai} chosen={lookP} look={look} byId={byId} range={range} mine={mine} planning={planning} onChoose={chooseLook} onOpen={openReport} go={go} />
          ) : tab === 'week' ? (
            <Week
              list={scoped}
              range={range}
              mine={mine}
              outsideN={outsideN}
              withOutside={withOutside}
              planning={planning}
              byId={byId}
              onOpen={openReport}
              onPlace={openPlaceOf}
              go={go}
            />
          ) : tab === 'design' ? (
            <Places places={places} byId={byId} planning={planning} range={range} onPlace={openPlaceOf} />
          ) : (
            <DeskList key={tab} desk={tab} base={listBase} rows={listRows} show={show} sort={sort} q={q} range={range} go={go} onOpen={openReport} />
          )}
        </div>

        <div className="cl-cd__map">
          <div className="cl-cd__mapbox" ref={mapbox}>
            {area && start ? (
              /* the suggestions as bubbles over the map (anqi, dec 13: "small bubbles, each with
                 the place that most needs attention"): on the overview, the top four; on "what
                 to look into", every card, or the chosen one. a tap chooses that suggestion */
              <CrowdMap
                ref={map}
                city={area}
                points={points}
                start={start}
                onSettle={() => undefined}
                selected={openP || (place ? place.ids[0] : null) || lookRing}
                bubbles={
                  !openP && !place && (tab === 'look' || tab === 'week')
                    ? bubblesOf(tab === 'look' ? (look ? [look] : ai.picks) : ai.picks.slice(0, 4), aiList, photoSrc).map((b) => ({ ...b, title: shortWhere(b.title), sub: subOf(b.id), onTap: () => (tab === 'look' ? chooseLook(b.id) : go({ tab: 'look', look: b.id, open: null, place: null })) }))
                    : undefined
                }
                height="100%"
                onPick={(ids) => {
                  const hs = ids.map((id) => byId.get(id)).filter(Boolean) as Row[];
                  const best = hs.sort((a, b) => b.confirmations - a.confirmations)[0];
                  if (!best) return;
                  if (tab === 'design') {
                    const p = places.find((x) => x.ids.includes(best.id));
                    if (p) {
                      noFly.current = p.place !== placeP;
                      return openPlaceOf(p);
                    }
                  }
                  noFly.current = best.id !== openP;
                  openReport(best.id);
                }}
              />
            ) : (
              <p className="cl-cd__muted cl-cd__wait">drawing the map</p>
            )}
          </div>
          {/* the key and the sources under the map, not on it */}
          <div className="cl-cd__mapfoot">
            <MapKey tab={tab} n={points.length} range={range} look={look} />
            <MapCredit />
          </div>
        </div>
      </div>
    </div>
  );
}

function TabButton({ on, onClick, name, n, unit }: { on: boolean; onClick: () => void; name: string; n?: number; unit?: string }) {
  return (
    <button type="button" className={cx('cl-cd__tab', on && 'cl-cd__tab--on')} aria-pressed={on} onClick={onClick}>
      {name}
      {n != null ? (
        <span className="cl-cd__tabn">
          {n.toLocaleString('en-US')}
          {unit ? ` ${unit}` : ''}
        </span>
      ) : null}
    </button>
  );
}

function MapKey({ tab, n, range, look }: { tab: Tab; n: number; range: (typeof RANGES)[number]; look?: Finding | null }) {
  // the map's colours say how many reports (dec 13); the tab says which kind, the range when
  const what = tab === 'design' ? 'open close passes, door zones and junctions' : tab === 'week' ? 'open reports, every kind' : tab === 'look' ? (look ? `reports behind this suggestion: ${look.where}` : 'reports behind the suggestions') : 'reports in the list';
  return (
    <span className="cl-cd__key">
      <BloomKey />
      <span className="cl-cd__muted">
        {n.toLocaleString('en-US')} {what}
        {tab === 'look' && look?.kind === 'repeat' ? ' (with the one marked fixed)' : `, pushed ${look?.kind === 'rising' ? 'this week' : range.words}`}
      </span>
    </span>
  );
}

/** "copy link" and "download this list": the address carries the view, the list goes out as csv */
function Tools({ csv, name }: { csv?: () => string; name?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const t = document.createElement('textarea');
      t.value = url;
      document.body.appendChild(t);
      t.select();
      try {
        document.execCommand('copy');
      } catch {
        /* the address bar still has it */
      }
      t.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2400);
  };
  const download = () => {
    if (!csv) return;
    const blob = new Blob([csv()], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name || 'co-look-reports.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  return (
    <span className="cl-cd__tools">
      <button type="button" className="cl-cd__linkbtn" onClick={copy}>
        {copied ? 'link copied' : 'copy link'}
      </button>
      {csv ? (
        <>
          {' · '}
          <button type="button" className="cl-cd__linkbtn" onClick={download}>
            download this list
          </button>
        </>
      ) : null}
    </span>
  );
}

const cell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** the list as a spreadsheet: counts and places, never a rider */
function csvOf(rows: Row[]): string {
  const head = ['report', 'pushed', 'kind (ai reading)', 'type', 'place', 'rider confirmations', 'where it stands', 'days open', 'seen', 'backed', 'assigned to', 'outside cambridge', 'sample'];
  const lines = rows.map((h) =>
    [h.id, pushedOn(h), readReport(h).kind, SHORT[h.tag] || h.tag, h.place, h.confirmations, STEP_WORDS[stepOf(h)], OPEN(h) ? ageOf(pushedOn(h)) : '', h.seenOn || '', h.thumbsOn || '', h.assign || '', h.outside ? 'yes' : '', h.source === 'fixture' ? 'sample' : '']
      .map(cell)
      .join(','),
  );
  return [head.join(','), ...lines].join('\n') + '\n';
}

/* ---------------- the overview ---------------- */

function Week({
  list,
  range,
  mine,
  outsideN,
  withOutside,
  planning,
  byId,
  onOpen,
  onPlace,
  go,
}: {
  list: Row[];
  range: (typeof RANGES)[number];
  mine: boolean;
  outsideN: number;
  withOutside: boolean;
  planning: Map<string, string>;
  byId: Map<string, Row>;
  onOpen: (id: string) => void;
  onPlace: (p: Place) => void;
  go: (patch: Record<string, string | null>, how?: { replace?: boolean; inner?: boolean }) => void;
}) {
  const unopened = list.filter((h) => OPEN(h) && stepOf(h) === 'new').length;
  const confirmations = list.reduce((a, h) => a + h.confirmations, 0);
  const answered = list.filter((h) => !['new', 'opened'].includes(stepOf(h))).length;
  // recommendations: cambridge only, and never a place already with planning
  const sent = useMemo(() => new Set(planning.keys()), [planning]);
  const picks = useMemo(() => weekPicks(list.filter((h) => !h.outside), sent), [list, sent]);
  const latest = useMemo(() => [...list].sort((a, b) => ageOf(pushedOn(a)) - ageOf(pushedOn(b)) || (isMine(b) ? 1 : 0) - (isMine(a) ? 1 : 0)), [list]);
  const [latestN, setLatestN] = useState(14);
  // riders passing say these are gone (the phone's "still there?"): only what can go, the
  // surface and what is in the way; a door zone or a close pass is the street itself
  const racts = useRiderActs();
  const gone = useMemo(
    () => list.filter((h) => OPEN(h) && deskOf(h.tag) !== 'design' && saidGone(checksWithMine(h, racts))).sort((a, b) => checksWithMine(b, racts).gone - checksWithMine(a, racts).gone),
    [list, racts],
  );
  const [goneN, setGoneN] = useState(5);
  const [closed, setClosed] = useState<{ n: number; undo: () => void } | null>(null);
  const first = list.length ? list.reduce((a, h) => (dateValue(pushedOn(h)) < dateValue(pushedOn(a)) ? h : a)) : null;
  const span = range.id === 'all' ? `since the first push (${first ? pushedOn(first) : today()} to ${today()})` : `in the last ${range.days} days (${dayAfter(today(), 1 - range.days)} to ${today()})`;
  const close = (h: Row) => {
    const before = cityActOf(h.id);
    actOn(h, { status: 'closed without action', seen: h.seenOn || today(), statusNote: 'riders passing say it is gone. report it again if it comes back' });
    setClosed({ n: 1, undo: () => citySet(h.id, before) });
  };
  return (
    <>
      <section className="cl-cd__figs">
        <Fig n={list.length} label={`pushed ${range.words}`} />
        <Fig n={unopened} label="not opened yet" accent onClick={unopened ? () => go({ tab: 'all', show: 'new', open: null, place: null }) : undefined} />
        <Fig n={confirmations} label="rider confirmations" />
        <Fig n={answered} label="seen or acted on" />
        <p className="cl-cd__figsnote cl-cd__muted">
          all four count the reports pushed {span}
          {mine ? ', from this phone' : withOutside ? ', inside and outside cambridge' : ', inside cambridge'}.
          {!mine && outsideN ? (
            <>
              {' '}
              {withOutside ? `${plural(outsideN, 'report')} past the city line are in, labelled outside cambridge. ` : `${plural(outsideN, 'report')} past the city line are left out. `}
              <button type="button" className="cl-cd__linkbtn" onClick={() => go({ outside: withOutside ? null : '1' }, { replace: true })}>
                {withOutside ? 'leave them out' : 'show them'}
              </button>
            </>
          ) : null}
        </p>
      </section>

      <section className="cl-cd__sec">
        <p className="cl-cd__h">recommended {range.words}</p>
        <p className="cl-cd__muted cl-cd__sub">
          on each desk, what most riders reported that nobody here has opened, and the places that need a second look. cambridge only. for what repeats across many reports (a stretch, a
          kind back after a fix, a rise), see{' '}
          <button type="button" className="cl-cd__linkbtn" onClick={() => go({ tab: 'look', open: null, place: null })}>
            what to look into
          </button>
          .
        </p>
        <div className="cl-cd__picks">
          {picks.length ? null : <p className="cl-cd__muted">nothing waiting {range.words}.</p>}
          {picks.map((p) => {
            if (p.place) {
              const one = byId.get(p.place.ids[0]);
              return (
                <button key={'p' + p.place.place} type="button" className="cl-cd__pick" onClick={() => onPlace(p.place!)}>
                  {one ? <WhereTile h={one} /> : <span />}
                  <span className="cl-cd__picktext">
                    <span className="cl-st-pills">
                      <span className="cl-st-pill cl-st-pill--accent">relook at this {placeKind(p.place.place)}</span>
                      <span className="cl-st-pill">street design</span>
                    </span>
                    <span className="cl-cd__what">{p.place.place}</span>
                    <span className="cl-cd__line">{p.place.kinds.map(([t, n]) => `${n} ${SHORT[t] || t}`).join(' · ')}</span>
                    <span className="cl-cd__muted">{p.why}</span>
                  </span>
                </button>
              );
            }
            const h = byId.get(p.id);
            if (!h) return null;
            const r = readReport(h);
            return (
              <button key={p.id} type="button" className="cl-cd__pick" onClick={() => onOpen(p.id)}>
                <WhereTile h={h} />
                <span className="cl-cd__picktext">
                  <span className="cl-st-pills">
                    <span className="cl-st-pill cl-st-pill--ink">{r.none ? `${r.kind} · no photo` : `ai: ${r.kind}`}</span>
                    <span className="cl-st-pill">{DESKS.find((d) => d.id === p.desk)?.name}</span>
                  </span>
                  <span className="cl-cd__what">{h.place}</span>
                  {r.none ? null : <span className="cl-cd__line">{r.line}</span>}
                  <span className="cl-cd__muted">
                    {p.why} · pushed {pushedOn(h)}
                    {h.source === 'fixture' ? ' · sample' : ''}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {gone.length ? (
        <section className="cl-cd__sec">
          <p className="cl-cd__h">
            riders say it&apos;s gone <span className="cl-cd__muted">{gone.length}</span>
          </p>
          <p className="cl-cd__muted cl-cd__sub">
            the surface and what is in the way: riders passing answered &quot;still there?&quot; and most said gone. close them and they leave the map; anyone can report it again.
            {closed ? (
              <>
                {' '}
                <b className="cl-cd__done">closed.</b>{' '}
                <button
                  type="button"
                  className="cl-cd__linkbtn"
                  onClick={() => {
                    closed.undo();
                    setClosed(null);
                  }}
                >
                  undo
                </button>
              </>
            ) : null}
          </p>
          <div className="cl-cd__rows">
            {gone.slice(0, goneN).map((h) => {
              const c = checksWithMine(h, racts);
              return (
                <div key={h.id} className="cl-cd__gone">
                  <ReportRow h={h} onOpen={() => onOpen(h.id)} note={`${c.gone} said gone · ${c.there} still there`} />
                  <button type="button" className="cl-cd__linkbtn cl-cd__close" onClick={() => close(h)}>
                    close it
                  </button>
                </div>
              );
            })}
          </div>
          {gone.length > goneN ? (
            <button type="button" className="cl-cd__more" onClick={() => setGoneN(goneN + 10)}>
              show more of {gone.length}
            </button>
          ) : null}
        </section>
      ) : null}

      <section className="cl-cd__sec">
        <p className="cl-cd__h">
          just pushed <span className="cl-cd__muted">{list.length}</span>
        </p>
        <div className="cl-cd__rows">
          {latest.slice(0, latestN).map((h) => (
            <button key={h.id} type="button" className="cl-cd__push" onClick={() => onOpen(h.id)}>
              <Face rider={reporterOf(h)} size={28} />
              <span className="cl-cd__pushtext">
                <span>
                  <b>{riderOf(h)}</b> pushed {SHORT[h.tag] || h.tag}
                </span>
                <span className="cl-cd__muted">
                  {h.place} · {pushedOn(h)}
                  {h.outside ? ' · outside cambridge' : ''}
                  {h.source === 'fixture' ? ' · sample' : ''}
                </span>
              </span>
              <StatusPill h={h} />
            </button>
          ))}
        </div>
        {list.length > latestN ? (
          <button type="button" className="cl-cd__more cl-cd__more--in" onClick={() => setLatestN(latestN + 20)}>
            show more of {list.length}
          </button>
        ) : null}
      </section>
    </>
  );
}

function Fig({ n, label, accent, onClick }: { n: number; label: string; accent?: boolean; onClick?: () => void }) {
  const inner = (
    <>
      <span className={cx('cl-cd__fign', accent && 'cl-cd__fign--accent')}>{n.toLocaleString('en-US')}</span>
      <span className="cl-cd__muted">{label}</span>
    </>
  );
  return onClick ? (
    <button type="button" className="cl-cd__fig cl-cd__fig--btn" onClick={onClick}>
      {inner}
    </button>
  ) : (
    <span className="cl-cd__fig">{inner}</span>
  );
}

function StatusPill({ h }: { h: Row }) {
  const st = stepOf(h);
  if (st === 'new') return <span className="cl-st-pill cl-st-pill--accent cl-cd__state">new</span>;
  if (st === 'opened') return <span className="cl-st-pill cl-cd__state">opened</span>;
  const word = st === 'seen' || st === 'backed' ? STEP_WORDS[st] : STATUS_WORDS[h.status] || h.status;
  return (
    <span className="cl-st-pill cl-cd__state">
      {h.thumbsOn ? <CityGlyph kind="thumbs" size={12} /> : null} {word}
    </span>
  );
}

/* ---------------- what to look into ---------------- */

/* anqi, dec 13: "besides how many people reported and how you look into the reports, add a
   version where ai analyses the similarities and gives suggestions: what you should look
   into now." the analysis is cityAi.ts: plain rules, no language model, every line counted
   from the reports under it, and the view says so. each suggestion is a block: the line,
   why (the similarity, with its numbers), the rule, the desk, one bold act, and its reports
   (photos only where the unit took one near them). choosing one fits the map to its reports
   and rings the busiest place; the act goes through the same acts as everywhere else, so
   the riders behind the reports hear it on their phones in the shared words. */

const FOUND_WORDS: Record<FindingKind, string> = {
  together: 'two kinds together',
  cluster: 'one kind, one stretch',
  repeat: 'back after a fix',
  rising: 'rising this week',
  stale: 'waiting longest',
  time: 'one time of day',
};

function Look({
  ai,
  chosen,
  look,
  byId,
  range,
  mine,
  planning,
  onChoose,
  onOpen,
  go,
}: {
  ai: Analysis;
  chosen: string | null;
  look: Finding | null;
  byId: Map<string, Row>;
  range: (typeof RANGES)[number];
  mine: boolean;
  planning: Map<string, string>;
  onChoose: (key: string | null) => void;
  onOpen: (id: string) => void;
  go: (patch: Record<string, string | null>, how?: { replace?: boolean; inner?: boolean }) => void;
}) {
  const f = ai.found;
  // a suggestion chosen from outside the list (a copied link, back, forward): brought into
  // view; one chosen by a click is already where the pointer is
  const clicked = useRef<string | null>(null);
  useEffect(() => {
    if (!look || clicked.current === look.key) return;
    document.getElementById('cd-sug-' + look.key)?.scrollIntoView({ block: 'start' });
  }, [look?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (key: string | null) => {
    clicked.current = key;
    onChoose(key);
  };
  const n = (k: FindingKind, one: string, many: string) => `${f[k].toLocaleString('en-US')} ${f[k] === 1 ? one : many}`;
  return (
    <>
      <section className="cl-cd__sec cl-cd__sec--head">
        <p className="cl-cd__h cl-cd__hrow">
          what to look into <Tools />
        </p>
        <p className="cl-st-pills cl-cd__aitag">
          <span className="cl-st-pill cl-st-pill--ink">analysis</span>
          <span className="cl-cd__muted">suggested by co-look&apos;s analysis · prototype rules over sample data</span>
        </p>
        <p className="cl-cd__muted cl-cd__sub">
          no language model runs here. the rules look across the {plural(ai.read, 'open report')} pushed {range.words}
          {mine ? ' from this phone' : ' inside cambridge'} for what repeats: one kind along one stretch of a street, two kinds that point at the street itself, a kind back after a fix, a kind rising this
          week, the reports waiting longest. every line is counted from the reports under it. a planner decides.
        </p>
        <p className="cl-cd__muted cl-cd__found">
          found {n('together', 'stretch', 'stretches')} with two kinds together · {n('cluster', 'stretch', 'stretches')} with one kind · {n('repeat', 'kind', 'kinds')} back after a fix ·{' '}
          {n('rising', 'kind', 'kinds')} rising on one street · {n('stale', 'desk', 'desks')} with reports waiting longest.
          {ai.timed ? null : ' no time of day: the reports carry a day, not a time.'}
          {ai.weeks ? null : ' not weeks enough yet to measure a rise.'}
          {range.days < STALE_DAYS ? (
            <>
              {' '}
              the reports waiting longest are older than {range.words}:{' '}
              <button type="button" className="cl-cd__linkbtn" onClick={() => go({ range: '30', look: null }, { replace: true })}>
                look over 30 days
              </button>
            </>
          ) : null}
        </p>
      </section>
      {chosen && !look ? (
        <p className="cl-cd__muted cl-cd__empty">
          that suggestion is not in the list any more: its reports were answered, or the range changed.{' '}
          <button type="button" className="cl-cd__linkbtn" onClick={() => choose(null)}>
            show the list
          </button>
        </p>
      ) : null}
      {ai.picks.length ? null : (
        <p className="cl-cd__muted cl-cd__empty">
          nothing stands out {range.words}
          {mine ? ' in the reports from this phone' : ''}: no stretch, repeat or rise passed the rules{range.id === 'all' ? '.' : '. try 30 days or all.'}
        </p>
      )}
      {ai.picks.map((x, i) => (
        <Suggestion key={x.key} f={x} rank={i + 1} on={look?.key === x.key} byId={byId} planning={planning} onChoose={choose} onOpen={onOpen} />
      ))}
      {ai.picks.length ? (
        <p className="cl-cd__muted cl-cd__empty">
          the order: the strongest of each kind of finding first, then the rest; all by the rider confirmations behind them. at most {MAX_PICKS}, never two over mostly the same reports.
          cambridge only. the list holds still while you work through it, and is worked out again when the range changes or the tab is opened again.
        </p>
      ) : null}
    </>
  );
}

function Suggestion({
  f,
  rank,
  on,
  byId,
  planning,
  onChoose,
  onOpen,
}: {
  f: Finding;
  rank: number;
  on: boolean;
  byId: Map<string, Row>;
  planning: Map<string, string>;
  onChoose: (key: string | null) => void;
  onOpen: (id: string) => void;
}) {
  const racts = useRiderActs();
  const desk = useDeskActs();
  const [done, setDone] = useState<{ text: string; undo: () => void } | null>(null);
  const [shown, setShown] = useState(12);
  const rows = f.ids.map((id) => byId.get(id)).filter(Boolean) as Row[];
  const fixedRow = f.fixedId ? byId.get(f.fixedId) : undefined;
  const d = DESKS.find((x) => x.id === f.desk)!;
  const sample = rows.some((h) => h.source === 'fixture');
  const street = f.where.split(' between ')[0].split(' at ')[0].split(' near ')[0];
  const places = new Set(rows.map((h) => h.place)).size;
  // what is left to do: the act counts only the reports it would change
  const left = rows.filter((h) =>
    f.act === 'planning' ? !['working', 'fixed', 'closed'].includes(stepOf(h)) : f.act === 'assign' ? !(h.assign === f.team && h.seenOn) : f.act === 'back' ? !h.thumbsOn : !h.seenOn,
  );
  const allLeft = left.length === rows.length;
  const label =
    f.act === 'planning'
      ? allLeft
        ? 'send to planning'
        : `send the ${left.length} left to planning`
      : f.act === 'assign'
        ? `assign ${allLeft ? `all ${left.length}` : `the ${left.length} left`} to ${f.team}`
        : f.act === 'back'
          ? allLeft
            ? `back all ${left.length}`
            : `back the ${left.length} not backed yet`
          : allLeft
            ? `mark all ${left.length} seen`
            : `mark the ${left.length} not seen yet`;
  const relook = `planning is taking another look at this stretch of ${street}`;
  const hears =
    f.act === 'planning'
      ? `each report reads "being worked on" on the rider's phone, and "${relook}" in its history here; replies already sent stay.`
      : f.act === 'assign'
        ? `the team stays inside the city; the riders read "a planner marked it seen".`
        : f.act === 'back'
          ? 'the riders read "a planner backed it".'
          : 'the riders read "a planner marked it seen".';
  const act = () => {
    const hs = left;
    const before = new Map(hs.map((h) => [h.id, cityActOf(h.id)]));
    let what = '';
    let undoMore = () => undefined as void;
    if (f.act === 'planning') {
      hs.forEach((h) => actOn(h, { status: 'in progress', statusNote: relook, seen: h.seenOn || today() }));
      const ps = [...new Set(rows.map((h) => h.place))].filter((p) => !planning.has(p));
      ps.forEach((p) => deskAct('place:' + p, { planning: today() }));
      undoMore = () => ps.forEach((p) => deskAct('place:' + p, { planning: undefined }));
      what = 'sent to planning';
    } else if (f.act === 'assign') {
      const was = new Map(hs.map((h) => [h.id, desk[h.id]?.assign]));
      hs.forEach((h) => {
        deskAct(h.id, { assign: f.team });
        actOn(h, { seen: h.seenOn || today() });
      });
      undoMore = () => was.forEach((a, id) => deskAct(id, { assign: a }));
      what = `assigned to ${f.team} and marked seen`;
    } else if (f.act === 'back') {
      hs.forEach((h) => actOn(h, { thumbs: today(), seen: h.seenOn || today() }));
      what = 'backed';
    } else {
      hs.forEach((h) => actOn(h, { seen: today() }));
      what = 'marked seen';
    }
    setDone({
      text: `${what}: ${plural(hs.length, 'report')}. ${whoHears(hs, racts)}`,
      undo: () => {
        before.forEach((a, id) => citySet(id, a));
        undoMore();
      },
    });
  };
  // the unit's own photos near these reports, each once; none is said in words
  const photos: { id: string; src: string }[] = [];
  [...(fixedRow ? [fixedRow] : []), ...rows].forEach((h) => {
    const p = sharedPhotoOf(h);
    if (!p.none && photos.length < 4 && !photos.some((x) => x.src === p.src)) photos.push({ id: h.id, src: p.src });
  });
  const firstPlanning = planning.get(rows[0]?.place || '');
  return (
    <article id={'cd-sug-' + f.key} className={cx('cl-cd__sug', on && 'cl-cd__sug--on')}>
      <button type="button" className="cl-cd__sughead" aria-pressed={on} onClick={() => onChoose(on ? null : f.key)}>
        <span className="cl-cd__sugn">{rank}</span>
        <span className="cl-cd__sugtext">
          <span className="cl-st-pills">
            <span className="cl-st-pill cl-st-pill--ink">analysis</span>
            <span className="cl-st-pill">{FOUND_WORDS[f.kind]}</span>
            <span className="cl-st-pill">{d.name}</span>
            {sample ? <span className="cl-st-pill">sample</span> : null}
          </span>
          <span className="cl-cd__sugsay">{f.say}</span>
          <span className="cl-cd__muted">
            {plural(rows.length, 'report')} under {plural(places, 'place name')} · {on ? 'on the map, and listed below' : 'choose it to see them on the map'}
          </span>
        </span>
      </button>
      <p className="cl-cd__line">
        <b>why:</b> {f.why}
      </p>
      <p className="cl-cd__muted">
        the rule: {f.rule} · the desk: {d.name}, {f.team || d.who.split(' · ')[1]}
      </p>
      {photos.length ? (
        <div className="cl-cd__strip">
          {photos.map((p) => (
            <button key={p.id} type="button" onClick={() => onOpen(p.id)} aria-label={`open the report at ${byId.get(p.id)?.place || 'this place'}`}>
              <img src={p.src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      ) : null}
      <p className="cl-cd__muted cl-cd__photonote">{photos.length ? "the unit's own photos, from these reports or taken within 40 m of them · faces and plates blurred" : 'no photo from here yet'}</p>
      <p className="cl-cd__actlinks">
        {left.length ? (
          <button type="button" className="cl-cd__linkbtn" onClick={act}>
            {label}
          </button>
        ) : f.act === 'planning' ? (
          <span className="cl-cd__did">
            <CityGlyph kind="working" size={15} /> {firstPlanning ? `sent to planning ${firstPlanning}` : `all ${rows.length} being worked on`}
          </span>
        ) : f.act === 'back' ? (
          <span className="cl-cd__did">
            <CityGlyph kind="thumbs" size={15} /> all {rows.length} backed
          </span>
        ) : (
          <span className="cl-cd__did">
            <CityGlyph kind="seen" size={15} /> {f.act === 'assign' ? `assigned to ${f.team}, all ${rows.length} seen` : `all ${rows.length} seen`}
          </span>
        )}
      </p>
      {done ? (
        <p className="cl-cd__muted cl-cd__saved">
          <b className="cl-cd__done">{done.text}</b>{' '}
          <button
            type="button"
            className="cl-cd__linkbtn"
            onClick={() => {
              done.undo();
              setDone(null);
            }}
          >
            undo
          </button>
        </p>
      ) : on && left.length ? (
        <p className="cl-cd__muted">
          {label}: {hears} {whoHears(left, racts)}
        </p>
      ) : null}
      {on ? (
        <>
          <p className="cl-cd__h cl-cd__h--sm">
            the reports <span className="cl-cd__muted">{rows.length}</span>
          </p>
          <div className="cl-cd__rows">
            {fixedRow ? <ReportRow h={fixedRow} plain note="marked fixed" onOpen={() => onOpen(fixedRow.id)} /> : null}
            {rows.slice(0, shown).map((h) => (
              <ReportRow key={h.id} h={h} plain onOpen={() => onOpen(h.id)} />
            ))}
          </div>
          {rows.length > shown ? (
            <button type="button" className="cl-cd__more cl-cd__more--in" onClick={() => setShown(shown + 20)}>
              show more of {rows.length}
            </button>
          ) : null}
        </>
      ) : null}
    </article>
  );
}

/* ---------------- a desk, or every report ---------------- */

function DeskList({
  desk,
  base,
  rows,
  show,
  sort,
  q,
  range,
  go,
  onOpen,
}: {
  desk: 'surface' | 'way' | 'all';
  base: Row[];
  rows: Row[];
  show: Show;
  sort: Sort;
  q: string;
  range: (typeof RANGES)[number];
  go: (patch: Record<string, string | null>, how?: { replace?: boolean; inner?: boolean }) => void;
  onOpen: (id: string) => void;
}) {
  const [n, setN] = useState(40);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<{ text: string; undo: () => void } | null>(null);
  const [fixing, setFixing] = useState<string | null>(null);
  const racts = useRiderActs();
  const d = DESKS.find((x) => x.id === desk);
  // what the ai reads across the list: the kinds it found
  const kinds = useMemo(() => {
    const m = new Map<string, number>();
    base.filter(OPEN).forEach((h) => {
      const k = readReport(h).kind;
      m.set(k, (m.get(k) || 0) + 1);
    });
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [base]);
  const stepN = useMemo(() => {
    const c: Record<string, number> = { open: 0, all: base.length };
    base.forEach((h) => {
      const st = stepOf(h);
      c[st] = (c[st] || 0) + 1;
      if (OPEN(h)) c.open++;
    });
    return c;
  }, [base]);
  // the same kind pushed at the same place more than once: one report, merged
  const dupes = useMemo(() => {
    const m = new Map<string, Row[]>();
    base.filter(OPEN).forEach((h) => {
      const k = h.tag + '|' + h.place;
      m.set(k, [...(m.get(k) || []), h]);
    });
    return m;
  }, [base]);
  const toggle = (id: string) =>
    setPicked((p) => {
      const nx = new Set(p);
      if (nx.has(id)) nx.delete(id);
      else nx.add(id);
      return nx;
    });
  // one answer to every chosen report: each rider behind them hears it on their phone
  const answer = (what: string, patch: (h: Row) => Partial<CityAct>) => {
    const hs = rows.filter((h) => picked.has(h.id));
    const before = new Map(hs.map((h) => [h.id, cityActOf(h.id)]));
    hs.forEach((h) => actOn(h, patch(h)));
    setDone({ text: `${what}: ${plural(hs.length, 'report')}. ${whoHears(hs, racts)}`, undo: () => before.forEach((a, id) => citySet(id, a)) });
    setPicked(new Set());
    setFixing(null);
  };
  const merge = (group: Row[]) => {
    const [keep, ...rest] = [...group].sort((a, b) => b.confirmations - a.confirmations);
    rest.forEach((h) => deskAct(h.id, { into: keep.id }));
    setDone({ text: `merged ${group.length} pushes of ${SHORT[keep.tag] || keep.tag} at ${keep.place} into one.`, undo: () => rest.forEach((h) => deskAct(h.id, { into: undefined })) });
  };
  const shown = rows.slice(0, n);
  const showOpts: { value: Show; label: string }[] = [
    { value: 'open', label: `open ${stepN.open || 0}` },
    ...STEPS.filter((s) => s !== 'opened' || stepN.opened).map((s) => ({ value: s as Show, label: `${STEP_WORDS[s]} ${stepN[s] || 0}` })),
    { value: 'all', label: `all ${stepN.all}` },
  ];
  const seenGroups = new Set<string>();
  return (
    <>
      <section className="cl-cd__sec cl-cd__sec--head">
        <p className="cl-cd__h cl-cd__hrow">
          {d ? d.name : 'every report'} <Tools csv={() => csvOf(rows)} name={`co-look-${desk}-${range.id}.csv`} />
        </p>
        <p className="cl-cd__muted cl-cd__sub">{d ? d.who : 'every desk together: the surface, in the way and street design'}</p>
        <p className="cl-cd__kinds">
          <span className="cl-cd__muted">the ai found</span>
          {kinds.map(([k, c]) => (
            <button key={k} type="button" className={cx('cl-st-pill', q === k && 'cl-st-pill--on')} onClick={() => go({ q: q === k ? null : k }, { replace: true })}>
              {k} <span className="cl-st-pill__n">{c}</span>
            </button>
          ))}
        </p>
        <input
          className="cl-cd__find"
          type="search"
          placeholder="find a street or a kind: mass ave, memorial dr, glass"
          value={q}
          onChange={(e) => go({ q: e.target.value.toLowerCase() }, { replace: true })}
          aria-label="find a street or a kind"
        />
        <div className="cl-cd__filters">
          <OptionList direction="row" size="small" separator="·" options={showOpts} value={show} onChange={(v: string) => go({ show: v === 'open' ? null : v }, { replace: true })} label="where they stand" />
          <OptionList
            direction="row"
            size="small"
            separator="·"
            options={[
              { value: 'riders', label: 'most riders' },
              { value: 'newest', label: 'newest' },
              { value: 'days', label: 'open longest' },
            ]}
            value={sort}
            onChange={(v: string) => go({ sort: v === 'riders' ? null : v }, { replace: true })}
            label="order"
          />
        </div>
        <p className="cl-cd__muted cl-cd__pickline">
          {plural(rows.length, 'report')} pushed {range.words}
          {q ? ` for "${q}"` : ''} ·{' '}
          <button type="button" className="cl-cd__linkbtn" onClick={() => setPicked(new Set(shown.map((h) => h.id)))}>
            choose all {shown.length} shown
          </button>
        </p>
        {done ? (
          <p className="cl-cd__muted cl-cd__saved">
            <b className="cl-cd__done">{done.text}</b>{' '}
            <button
              type="button"
              className="cl-cd__linkbtn"
              onClick={() => {
                done.undo();
                setDone(null);
              }}
            >
              undo
            </button>
          </p>
        ) : null}
      </section>
      <div className="cl-cd__rows">
        {shown.length ? null : <p className="cl-cd__muted cl-cd__empty">no reports here {range.words}. try 30 days or all, or another filter.</p>}
        {shown.map((h) => {
          const k = h.tag + '|' + h.place;
          const group = dupes.get(k) || [];
          const lead = OPEN(h) && group.length > 1 && !seenGroups.has(k);
          if (lead) seenGroups.add(k);
          return (
            <div key={h.id} className={cx('cl-cd__pickrow', picked.has(h.id) && 'cl-cd__pickrow--on')}>
              <input type="checkbox" className="cl-cd__check" checked={picked.has(h.id)} onChange={() => toggle(h.id)} aria-label={`choose ${h.place}`} />
              <ReportRow h={h} onOpen={() => onOpen(h.id)} />
              {lead ? (
                <p className="cl-cd__dupe cl-cd__muted">
                  {group.length} open pushes of {SHORT[h.tag] || h.tag} at this place ({group.reduce((a, x) => a + x.confirmations, 0)} rider confirmations) ·{' '}
                  <button type="button" className="cl-cd__linkbtn" onClick={() => merge(group)}>
                    merge into one
                  </button>
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      {rows.length > n ? (
        <button type="button" className="cl-cd__more" onClick={() => setN(n + 60)}>
          show {Math.min(60, rows.length - n)} more of {rows.length}
        </button>
      ) : null}
      {picked.size ? (
        <div className="cl-cd__bulk" role="region" aria-label="answer the chosen reports">
          <span className="cl-cd__bulkn">{picked.size} chosen</span>
          {fixing == null ? (
            <>
              <button type="button" className="cl-cd__bulkact" onClick={() => answer('marked seen', (h) => ({ seen: h.seenOn || today() }))}>
                mark seen
              </button>
              <button type="button" className="cl-cd__bulkact" onClick={() => answer('backed', (h) => ({ thumbs: h.thumbsOn || today(), seen: h.seenOn || today() }))}>
                back it
              </button>
              <button type="button" className="cl-cd__bulkact" onClick={() => answer('being worked on', (h) => ({ status: 'in progress', seen: h.seenOn || today() }))}>
                being worked on
              </button>
              <button type="button" className="cl-cd__bulkact" onClick={() => setFixing('')}>
                fixed
              </button>
              <button type="button" className="cl-cd__bulkact cl-cd__bulkend" onClick={() => setPicked(new Set())}>
                clear
              </button>
            </>
          ) : (
            <>
              <input
                className="cl-cd__bulkline"
                autoFocus
                value={fixing}
                onChange={(e) => setFixing(e.target.value)}
                placeholder="fixed needs a line back to the riders: what was done"
                aria-label="a line back to the riders"
              />
              <button
                type="button"
                className="cl-cd__bulkact"
                disabled={!fixing.trim()}
                onClick={() => answer('fixed', (h) => ({ status: 'resolved', note: fixing.trim(), seen: h.seenOn || today() }))}
              >
                mark fixed and send
              </button>
              <button type="button" className="cl-cd__bulkact cl-cd__bulkend" onClick={() => setFixing(null)}>
                cancel
              </button>
            </>
          )}
        </div>
      ) : null}
    </>
  );
}

function ReportRow({ h, onOpen, note, plain }: { h: Row; onOpen: () => void; note?: string; plain?: boolean }) {
  const r = readReport(h);
  const ph = sharedPhotoOf(h);
  return (
    <button type="button" className="cl-cd__row" onClick={onOpen}>
      {/* plain: where the unit took no photo near it, say so in words instead of a tile */}
      {plain && ph.none ? <span className="cl-cd__nophoto">no photo from here yet</span> : <img src={ph.src} alt="" loading="lazy" />}
      <span className="cl-cd__rowtext">
        <span className="cl-cd__what">
          {r.kind} <span className="cl-cd__muted">· {h.place}</span>
        </span>
        {r.none ? null : <span className="cl-cd__line">{r.line}</span>}
        <span className="cl-cd__muted">
          {note ? <b className="cl-cd__note">{note} · </b> : null}
          {riderOf(h)} · {pushedOn(h)}
          {OPEN(h) ? ` · ${openFor(h)}` : ''}
          {h.assign ? ` · ${h.assign}` : ''}
          {h.mergedIds ? ` · ${h.mergedIds.length + 1} pushes merged` : ''}
          {h.outside ? ' · outside cambridge' : ''}
          {h.source === 'fixture' ? ' · sample' : ''}
        </span>
      </span>
      <span className="cl-cd__rowend">
        <b>{h.confirmations}</b>
        <span className="cl-cd__muted">{h.confirmations === 1 ? 'rider' : 'riders'}</span>
        <StatusPill h={h} />
      </span>
    </button>
  );
}

/* ---------------- street design: by place ---------------- */

function Places({ places, byId, planning, range, onPlace }: { places: Place[]; byId: Map<string, Row>; planning: Map<string, string>; range: (typeof RANGES)[number]; onPlace: (p: Place) => void }) {
  const [n, setN] = useState(30);
  const sent = places.filter((p) => planning.has(p.place)).length;
  const relook = places.filter((p) => p.call === 'relook' && !planning.has(p.place)).length;
  const csv = () =>
    [
      'place,kind of place,reports,rider confirmations,kinds,call,sent to planning,sample',
      ...places.map((p) =>
        [p.place, placeKind(p.place), p.n, p.riders, p.kinds.map(([t, c]) => `${c} ${SHORT[t] || t}`).join('; '), p.call, planning.get(p.place) || '', p.ids.some((id) => byId.get(id)?.source === 'fixture') ? 'sample' : '']
          .map(cell)
          .join(','),
      ),
    ].join('\n') + '\n';
  return (
    <>
      <section className="cl-cd__sec cl-cd__sec--head">
        <p className="cl-cd__h cl-cd__hrow">
          street design <Tools csv={csv} name={`co-look-street-design-${range.id}.csv`} />
        </p>
        <p className="cl-cd__muted cl-cd__sub">{DESKS[2].who}. open reports gathered by the place they name, pushed {range.words}: where many riders report one place, look at the place, not each report.</p>
        <p className="cl-cd__kinds">
          <span className="cl-st-pill cl-st-pill--accent">relook {relook}</span>
          <span className="cl-st-pill">sent to planning {sent}</span>
          <span className="cl-st-pill">watch {places.length - relook - sent}</span>
        </p>

      </section>
      <div className="cl-cd__rows">
        {places.slice(0, n).map((p) => {
          const one = byId.get(p.ids[0]);
          const on = planning.get(p.place);
          return (
            <button key={p.place} type="button" className="cl-cd__row" onClick={() => onPlace(p)}>
              {one ? <WhereTile h={one} /> : <span />}
              <span className="cl-cd__rowtext">
                <span className="cl-cd__what">{p.place}</span>
                <span className="cl-st-pills">
                  {p.kinds.map(([t, c]) => (
                    <span key={t} className="cl-st-pill">
                      {SHORT[t] || t} <span className="cl-st-pill__n">{c}</span>
                    </span>
                  ))}
                </span>
                <span className="cl-cd__muted">
                  {plural(p.n, 'report')}
                  {p.week ? ` · ${p.week} this week` : ''}
                </span>
              </span>
              <span className="cl-cd__rowend">
                <b>{p.riders}</b>
                <span className="cl-cd__muted">confirmations</span>
                <span className={cx('cl-st-pill cl-cd__state', p.call === 'relook' && !on && 'cl-st-pill--accent')}>{on ? `sent to planning ${on}` : p.call === 'relook' ? 'relook' : 'watch'}</span>
              </span>
            </button>
          );
        })}
      </div>
      {places.length > n ? (
        <button type="button" className="cl-cd__more" onClick={() => setN(n + 40)}>
          show more of {places.length}
        </button>
      ) : null}
    </>
  );
}

function PlaceDetail({ p, byId, sentOn, onBack, onOpen }: { p: Place; byId: Map<string, Row>; sentOn?: string; onBack: () => void; onOpen: (id: string) => void }) {
  const hs = p.ids.map((id) => byId.get(id)).filter(Boolean) as Row[];
  const max = Math.max(...p.kinds.map(([, c]) => c));
  const racts = useRiderActs();
  const kind = placeKind(p.place);
  const [done, setDone] = useState<{ text: string; undo: () => void } | null>(null);
  const allBacked = hs.every((h) => h.thumbsOn);
  // what the ai reads across the place: one line per kind, from its most-ridden report
  const lines = p.kinds.map(([t]) => {
    const best = hs.filter((h) => h.tag === t).sort((a, b) => b.confirmations - a.confirmations)[0];
    return { t, line: readReport(best).line };
  });
  // to planning: each report goes to "being worked on" with a line that says why; a reply a
  // planner already wrote stays as it was
  const relook = () => {
    const before = new Map(hs.map((h) => [h.id, cityActOf(h.id)]));
    hs.forEach((h) => actOn(h, { status: 'in progress', statusNote: `planning is taking another look at this ${kind}`, seen: h.seenOn || today() }));
    deskAct('place:' + p.place, { planning: today() });
    setDone({
      text: `sent to planning. ${whoHears(hs, racts)}`,
      undo: () => {
        before.forEach((a, id) => citySet(id, a));
        deskAct('place:' + p.place, { planning: undefined });
      },
    });
  };
  const backAll = () => {
    const before = new Map(hs.map((h) => [h.id, cityActOf(h.id)]));
    hs.forEach((h) => !h.thumbsOn && actOn(h, { thumbs: today(), seen: h.seenOn || today() }));
    setDone({ text: `backed all ${hs.length}. ${whoHears(hs, racts)}`, undo: () => before.forEach((a, id) => citySet(id, a)) });
  };
  return (
    <section className="cl-cd__detail">
      <p className="cl-cd__detailtop">
        <button type="button" className="cl-cd__backlink" onClick={onBack}>
          <svg viewBox="0 0 10 16" width="6" height="10" aria-hidden>
            <path d="M8 2 L2 8 L8 14" />
          </svg>
          back to the list
        </button>
        <Tools />
      </p>
      <p className="cl-st-pills">
        <span className={cx('cl-st-pill', p.call === 'relook' && !sentOn && 'cl-st-pill--accent')}>{sentOn ? `sent to planning ${sentOn}` : p.call === 'relook' ? `relook at this ${kind}` : 'watch'}</span>
        <span className="cl-st-pill">street design</span>
        <span className="cl-st-pill">{kind}</span>
      </p>
      <h2 className="cl-cd__title">{p.place}</h2>
      <section className="cl-cd__figs cl-cd__figs--three">
        <Fig n={p.riders} label="rider confirmations" />
        <Fig n={p.n} label="open reports" />
        <Fig n={p.week} label="pushed this week" />
      </section>
      <p className="cl-cd__h cl-cd__h--sm">what happens to it</p>
      <p className="cl-cd__actlinks">
        {sentOn ? (
          <span className="cl-cd__did">
            <CityGlyph kind="working" size={15} /> sent to planning {sentOn}
          </span>
        ) : (
          <button type="button" className="cl-cd__linkbtn" onClick={relook}>
            send to planning
          </button>
        )}
        {allBacked ? (
          <span className="cl-cd__did">
            <CityGlyph kind="thumbs" size={15} /> all {hs.length} backed
          </span>
        ) : (
          <button type="button" className="cl-cd__linkbtn" onClick={backAll}>
            back all {hs.length}
          </button>
        )}
      </p>
      {done ? (
        <p className="cl-cd__muted cl-cd__saved">
          <b className="cl-cd__done">{done.text}</b>{' '}
          <button
            type="button"
            className="cl-cd__linkbtn"
            onClick={() => {
              done.undo();
              setDone(null);
            }}
          >
            undo
          </button>
        </p>
      ) : (
        <p className="cl-cd__muted">
          send to planning: each report here reads &quot;being worked on&quot; on the rider&apos;s phone, and &quot;planning is taking another look at this {kind}&quot; in its history here; replies already sent stay. {whoHears(hs, racts)}
        </p>
      )}
      <div className="cl-cd__bars">
        {p.kinds.map(([t, c]) => (
          <p key={t} className="cl-cd__bar">
            <span>{SHORT[t] || t}</span>
            <span className="cl-cd__bartrack">
              <span className="cl-cd__barfill" style={{ width: `${(100 * c) / max}%` }} />
            </span>
            <b>{c}</b>
          </p>
        ))}
      </div>
      <div className="cl-cd__ai">
        <p className="cl-st-pills">
          <span className="cl-st-pill cl-st-pill--ink">ai reading</span>
          {hs[0]?.source === 'fixture' ? <span className="cl-st-pill">sample</span> : null}
        </p>
        {lines.map((l) => (
          <p key={l.t} className="cl-cd__line">
            <b>{SHORT[l.t] || l.t}:</b> {l.line}
          </p>
        ))}
        <p className="cl-cd__line">{p.why}</p>
      </div>
      <div className="cl-cd__strip">
        {hs.slice(0, 8).map((h) => (
          <button key={h.id} type="button" onClick={() => onOpen(h.id)} aria-label={`open the report from ${riderOf(h)}`}>
            <WhereTile h={h} />
          </button>
        ))}
      </div>
      <p className="cl-cd__h cl-cd__h--sm">the reports</p>
      <div className="cl-cd__rows">
        {hs.map((h) => (
          <ReportRow key={h.id} h={h} onOpen={() => onOpen(h.id)} />
        ))}
      </div>
    </section>
  );
}

/* ---------------- one report ---------------- */

function Area({ label, hint, value, onChange, rows = 3, placeholder, inputRef }: { label: string; hint?: ReactNode; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; inputRef?: RefObject<HTMLTextAreaElement> }) {
  const id = 'cd' + useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <div className="cl-cd__area">
      <label htmlFor={id} className="cl-cd__arealabel">
        {label} {hint ? <span className="cl-cd__muted">{hint}</span> : null}
      </label>
      <textarea id={id} ref={inputRef} className="cl-cd__find cl-cd__text" rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function ReportDetail({ h, reports, onOpen, onBack, backTo }: { h: Row; reports: Row[]; onOpen: (id: string) => void; onBack: () => void; backTo: string }) {
  const by = reporterOf(h);
  const more = by.hidden ? [] : reportsBy(by, reports).filter((x) => x.id !== h.id);
  const r = readReport(h);
  const ph = sharedPhotoOf(h);
  const desk = DESKS.find((d) => d.id === deskOf(h.tag))!;
  const racts = useRiderActs();
  const mine: DeskAct = useDeskActs()[h.id] || {};
  const area = useRef<HTMLTextAreaElement>(null);
  // the line back is a draft, kept per report until it is sent
  const draft = mine.draft || '';
  const setDraft = (v: string) => deskAct(h.id, { draft: v });
  const [fixing, setFixing] = useState(false);
  const [saved, setSaved] = useState<{ text: string; undo: () => void } | null>(null);
  const was = cityActOf(h.id);
  const remember = (text: string) => {
    const before = was ? { ...was } : undefined;
    setSaved({ text, undo: () => citySet(h.id, before) });
  };

  const markSeen = () => {
    remember(`marked seen. ${whoHears([h], racts)}`);
    actOn(h, { seen: today() });
  };
  const backIt = () => {
    remember(`backed. ${whoHears([h], racts)}`);
    actOn(h, { thumbs: today(), seen: h.seenOn || today() });
  };
  // a status saves as soon as it is picked; fixed waits for its line back
  const pick = (v: ReportStatus) => {
    if (v === 'resolved' && h.status !== 'resolved') {
      setFixing(true);
      setSaved(null);
      window.setTimeout(() => area.current?.focus(), 0);
      return;
    }
    setFixing(false);
    const next: ReportStatus = v === h.status ? 'acknowledged' : v;
    remember(next === 'acknowledged' ? 'saved: seen, nothing more yet.' : `saved: ${STATUS_WORDS[next]}. ${whoHears([h], racts)}`);
    actOn(h, { status: next, seen: h.seenOn || today() });
  };
  const send = () => {
    const line = draft.trim();
    if (!line) return;
    const before = was ? { ...was } : undefined;
    actOn(h, { note: line, seen: h.seenOn || today(), ...(fixing ? { status: 'resolved' as const } : {}) });
    deskAct(h.id, { draft: undefined });
    setSaved({
      text: `${fixing ? 'marked fixed and sent' : 'sent'} ${today()}. ${whoHears([h], racts)}`,
      undo: () => {
        citySet(h.id, before);
        deskAct(h.id, { draft: line });
      },
    });
    setFixing(false);
  };
  const status = fixing ? 'resolved' : h.status;
  const seenToday = was?.seen === today() && !h.thumbsOn && ['sent', 'acknowledged'].includes(h.status);

  return (
    <section className="cl-cd__detail">
      <p className="cl-cd__detailtop">
        <button type="button" className="cl-cd__backlink" onClick={onBack}>
          <svg viewBox="0 0 10 16" width="6" height="10" aria-hidden>
            <path d="M8 2 L2 8 L8 14" />
          </svg>
          {backTo}
        </button>
        <Tools />
      </p>
      <div className="cl-cd__photo">
        <WhereTile h={h} big />
      </div>
      <p className="cl-cd__muted cl-cd__photonote">{ph.none ? 'no photo from here yet: the map shows where it is' : ph.near != null ? `the unit's own photo, taken ${ph.near} m from this report on ${ph.on} · faces and plates blurred` : 'faces and plates blurred'}</p>
      <p className="cl-st-pills">
        <span className="cl-st-pill">{desk.name}</span>
        <span className="cl-st-pill">{SHORT[h.tag] || h.tag}</span>
        <StatusPill h={h} />
        {h.outside ? <span className="cl-st-pill">outside cambridge</span> : null}
      </p>
      <h2 className="cl-cd__title">{h.place}</h2>
      <p className="cl-cd__by">
        <Face rider={by} size={28} />
        <span className="cl-cd__pushtext">
          <b>{riderOf(h)}</b>
          <span className="cl-cd__muted">
            pushed {pushedOn(h)}
            {OPEN(h) ? ` · ${openFor(h)}` : ''} · {plural(h.confirmations, 'rider')} saw it
            {h.mergedIds ? ` (${h.mergedIds.length + 1} pushes merged)` : ''}
            {h.crash ? ' · a crash happened here' : ''}
            {by.sample ? ' · sample rider' : ''}
          </span>
        </span>
      </p>
      <div className="cl-cd__ai">
        <p className="cl-st-pills">
          <span className="cl-st-pill cl-st-pill--ink">ai reading</span>
          <span className="cl-st-pill">{r.kind}</span>
          {r.none ? null : <span className="cl-st-pill cl-st-pill--unsure">{r.sure}% sure</span>}
          {r.sample ? <span className="cl-st-pill">sample</span> : null}
        </p>
        <p className="cl-cd__line">{r.line}</p>
        {h.note ? <p className="cl-cd__line">the rider wrote: {h.note}</p> : null}
      </div>

      {/* what goes back to the riders: nothing until the planner acts */}
      <p className="cl-cd__h cl-cd__h--sm cl-cd__h--acts">
        what happens to it <span className="cl-cd__muted">the riders hear each step</span>
      </p>
      <div className="cl-cd__acts">
        {h.seenOn ? (
          <span className="cl-cd__did">
            <CityGlyph kind="seen" size={16} /> seen {h.seenOn}
            {seenToday ? (
              <>
                {' · '}
                <button type="button" className="cl-cd__linkbtn" onClick={() => actOn(h, { seen: undefined, status: undefined })}>
                  undo
                </button>
              </>
            ) : null}
          </span>
        ) : (
          <button type="button" className="cl-rd__btn" onClick={markSeen}>
            <CityGlyph kind="seen" size={16} /> mark seen
          </button>
        )}
        {h.thumbsOn ? (
          <span className="cl-cd__did">
            <CityGlyph kind="thumbs" size={16} /> backed {h.thumbsOn}
            {was?.thumbs === today() ? (
              <>
                {' · '}
                <button type="button" className="cl-cd__linkbtn" onClick={() => actOn(h, { thumbs: undefined })}>
                  undo
                </button>
              </>
            ) : null}
          </span>
        ) : (
          <button type="button" className="cl-rd__btn" onClick={backIt}>
            <CityGlyph kind="thumbs" size={16} /> back it
          </button>
        )}
      </div>
      <OptionList
        direction="row"
        size="small"
        separator="·"
        className="cl-cd__status"
        options={(['in progress', 'resolved', 'closed without action'] as ReportStatus[]).map((v) => ({ value: v, label: STATUS_WORDS[v] }))}
        value={status}
        onChange={(v: string) => pick(v as ReportStatus)}
        label="what happens to it"
      />
      {saved ? (
        <p className="cl-cd__muted cl-cd__saved">
          <b className="cl-cd__done">{saved.text}</b>{' '}
          <button
            type="button"
            className="cl-cd__linkbtn"
            onClick={() => {
              saved.undo();
              setSaved(null);
            }}
          >
            undo
          </button>
        </p>
      ) : null}
      {fixing ? <p className="cl-cd__line cl-cd__warn">fixed needs a line back to the riders: say what was done, then send.</p> : null}
      {h.cityNote ? (
        <p className="cl-cd__muted cl-cd__last">
          the riders have{h.noteOn ? `, from ${h.noteOn}` : ''}: &quot;{h.cityNote}&quot;
        </p>
      ) : null}
      <Area
        label={h.cityNote ? 'a new line back to the riders' : 'a line back to the riders'}
        hint={draft && !saved ? 'draft, kept until you send it' : undefined}
        value={draft}
        onChange={setDraft}
        placeholder={fixing ? 'what was fixed, and when' : 'what happens next, and roughly when'}
        inputRef={area}
      />
      <p className="cl-cd__send">
        <button type="button" className="cl-sv-cta cl-cd__sendbtn" disabled={!draft.trim()} onClick={send}>
          {fixing ? 'mark fixed and send' : 'send to the riders'}
        </button>
        {fixing ? (
          <button type="button" className="cl-cd__linkbtn" onClick={() => setFixing(false)}>
            not fixed yet
          </button>
        ) : null}
      </p>

      {/* the city's own side: riders never see it */}
      <div className="cl-cd__inside">
        <p className="cl-cd__h cl-cd__h--sm cl-cd__h--top">
          inside the city <span className="cl-cd__muted">riders never see this</span>
        </p>
        <div className="cl-cd__assign">
          <span className="cl-cd__muted">assign to</span>
          <OptionList direction="row" size="small" separator="·" options={TEAMS} value={mine.assign || null} onChange={(v: string) => deskAct(h.id, { assign: v === mine.assign ? undefined : v })} label="assign to" />
        </div>
        <Area label="internal note" value={mine.memo || ''} onChange={(v) => deskAct(h.id, { memo: v })} rows={2} placeholder="for the desk: who to call, what to check" />
        <p className="cl-cd__muted">
          goes to: {desk.who.split(' · ')[1]}
          {mine.opened ? ` · first opened here ${mine.opened}` : ''}
        </p>
      </div>

      {/* what riders said on their phones (nov 30): still there?, follow, thanks */}
      <RidersSay h={h} />

      <History h={h} />

      {more.length ? (
        <>
          <p className="cl-cd__h cl-cd__h--sm">
            also from {by.you ? 'this rider' : by.handle} <span className="cl-cd__muted">{more.length}</span>
          </p>
          <div className="cl-cd__rows">
            {more.slice(0, 4).map((x) => (
              <ReportRow key={x.id} h={x} onOpen={() => onOpen(x.id)} />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}

/** what riders said about a report on their phones: the phone's "still there?", follow and thanks */
function RidersSay({ h }: { h: WithCity }) {
  const acts = useRiderActs();
  const c = checksWithMine(h, acts);
  // a door zone or a close pass is the street itself: it does not "go"
  const gone = saidGone(c) && deskOf(h.tag) !== 'design';
  return (
    <div className="cl-cd__say">
      <p className="cl-cd__h cl-cd__h--sm">
        what riders say <span className="cl-cd__muted">this week, from their phones{h.source === 'fixture' ? ' · sample' : ''}</span>
      </p>
      <div className="cl-cd__figs cl-cd__figs--four">
        <Fig n={c.there} label="still there" />
        <Fig n={c.gone} label="gone now" accent={gone} />
        <Fig n={followersOf(h, acts)} label="follow it" />
        <Fig n={thanksOf(h)} label="said thanks" />
      </div>
      {gone ? <p className="cl-cd__line cl-cd__warn">most riders passing say it is gone: close it, or check before a crew goes out.</p> : null}
    </div>
  );
}

/** everything that happened to a report, oldest first: what the riders saw, each on its day */
function History({ h }: { h: WithCity }) {
  const steps = [
    { date: pushedOn(h), text: `pushed by ${riderOf(h)}`, kind: 'push' as const },
    ...(h.earlierNotes || []).map((n) => ({ date: n.on, text: `the city wrote: ${n.text}`, kind: 'note' as const })),
    ...cityEvents([h]).map((e) => ({ date: e.date, text: e.text, kind: e.kind })),
  ];
  const order: Record<string, number> = { push: 0, seen: 1, thumbs: 2, working: 3, note: 4, fixed: 5, closed: 5 };
  steps.sort((a, b) => dateValue(a.date) - dateValue(b.date) || order[a.kind] - order[b.kind]);
  return (
    <div className="cl-cd__hist">
      <p className="cl-cd__h cl-cd__h--sm">
        history <span className="cl-cd__muted">what the riders were told{h.citySample ? ' · sample' : ''}</span>
      </p>
      <ol className="cl-cd__steps">
        {steps.map((st, i) => (
          <li key={i} className="cl-cd__step">
            <span className="cl-cd__stepdate">{st.date}</span>
            <span className="cl-cd__steptext">
              {st.kind !== 'push' ? <CityGlyph kind={st.kind} size={13} /> : null} {st.text}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
