import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useMediaQuery } from '../lib/useMediaQuery';
import { frameKind, noFrameAsked } from '../lib/hrefFor';
import { MacStage } from './Devices';
import { ProgressLine } from '../components/ProgressLine';
import { SHORT } from '../mobile/HazardPicker';
import { cityActOf, cityEvents, citySet, deskAct, useDeskActs, type CityAct } from '../mobile/cityActs';
import { teamOf, type Finding } from '../mobile/cityAi';
import { reporterOf } from '../mobile/people';
import { checksOf } from '../mobile/riders';
import { isMine, loadIndex, loadRide, sharedPhotoOf, today } from '../mobile/store';
import { momentsOf } from '../mobile/moments';
import type { PanMapHandle } from '../mobile/PanMap';
import { Chevron, Mark, Status, StatusGlyph, type Rung } from './glyphs';
import { PlMap, HEAT, type MapDot, type MapLabel } from './PlMap';
import { suggestionsOf } from './suggest';
import { EveryReport } from './PlEvery';
import { DAYS, NEW_DAYS, actOn, byDay, placeRung, riders, rowsOf, rungOf, useCity, type CityRow } from './useCity';
import './pl.css';

/* the city's dashboard in the palantir version's structure (dec 14): a queue of places
   co-look grouped from the reports, ranked by what is new this week, with the map beside
   it; a place opens on its decision page, where the suggestion sits next to what argues
   against it, the evidence under both, and one decision that tells every rider behind it;
   and the lineage, from one rider's rides to that decision. real reports from this phone,
   the rest a labelled sample. the planner sees counts, never who reported. */

const kindOf = (f: Finding) => f.tags.map((t) => SHORT[t] || t).join(' + ');
const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** how sure the grouping is: many reports, many riders, and little against it */
function sureOf(f: Finding, against: number, goneShare = 0): 'high' | 'medium' | 'low' {
  if (f.n >= 8 && f.riders >= 20 && against <= 2 && goneShare < 0.3) return 'high';
  if (f.n >= 4) return 'medium';
  return 'low';
}

/** what argues against a place, worked out from its reports */
function againstOf(hs: CityRow[], decided = false): { line: string; sub: string }[] {
  const out: { line: string; sub: string }[] = [];
  const by = new Map<string, number>();
  hs.forEach((h) => {
    const r = reporterOf(h);
    if (!r.hidden) by.set(r.id, (by.get(r.id) || 0) + 1);
  });
  const most = Math.max(0, ...by.values());
  if (most >= 2 && most / hs.length >= 0.2) out.push({ line: `${most} of these come from one rider`, sub: 'one rider’s routine can look like a pattern' });
  const passed = hs.reduce((a, h) => a + checksOf(h).gone + checksOf(h).there, 0);
  const gone = hs.reduce((a, h) => a + checksOf(h).gone, 0);
  if (gone >= 2) out.push({ line: `${gone} of ${passed} riders passing said it was gone`, sub: 'what they reported may have moved on' });
  const noPhoto = hs.filter((h) => sharedPhotoOf(h).none).length;
  if (noPhoto) out.push({ line: `${noPhoto} of ${hs.length} have no photo from here yet`, sub: 'those rest on the riders’ word' });
  const days = new Set(hs.map((h) => h.age)).size;
  if (hs.length >= 4 && days <= 3) out.push({ line: `all ${hs.length} came in over ${plural(days, 'day')}`, sub: 'one event can look like a pattern' });
  // (once this place is sent to planning, every report is being worked on: that is the
  // decision itself, not something against it)
  const working = decided ? 0 : hs.filter((h) => rungOf(h) === 'working').length;
  if (working) out.push({ line: `${working} already being worked on`, sub: 'another team may have it' });
  return out.slice(0, 3);
}

/** of the riders who passed since, the share who said it was gone */
function goneShareOf(hs: CityRow[]): number {
  const c = hs.map((h) => checksOf(h));
  const passed = c.reduce((a, x) => a + x.gone + x.there, 0);
  return passed ? c.reduce((a, x) => a + x.gone, 0) / passed : 0;
}

const undoMemo = new Map<string, [string, CityAct | undefined][]>();

/** on a laptop or a big screen, the desk inside a laptop (Devices.tsx); bare inside that
 *  frame, on a small screen, or with ?noframe */
export function PlCity() {
  const wide = useMediaQuery('(min-width: 901px)');
  const { pathname, search } = useLocation();
  if (wide && frameKind() !== 'mac' && !noFrameAsked(search)) return <MacStage start={pathname + search} />;
  return <PlDesk />;
}

function PlDesk() {
  const [q, setQ] = useSearchParams();
  const navigate = useNavigate();
  const city = useCity();
  const view = q.get('view') === 'lineage' ? 'lineage' : q.get('view') === 'reports' || q.has('mine') ? 'reports' : q.get('place') ? 'place' : 'queue';
  const go = (p: Record<string, string | null>) => {
    const next = new URLSearchParams();
    Object.entries(p).forEach(([k, v]) => v && next.set(k, v));
    // shown without the laptop round it: it stays so as the desk moves
    if (q.has('noframe')) next.set('noframe', '');
    setQ(next);
    window.scrollTo(0, 0);
  };
  const week = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return `${['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'][d.getMonth()]} ${d.getDate()}`;
  }, []);

  return (
    <div className="pl pl-desk">
      <header className="pl-top">
        <button type="button" className="pl-brand" onClick={() => navigate('/')}>
          <Mark /> co-look for the city
        </button>
        <span className="pl-vr" />
        <span className="pl-ctx">
          city of cambridge <span className="pl-dot" /> transportation
        </span>
        <nav className="pl-nav" aria-label="the dashboard">
          <button type="button" className={view === 'queue' || view === 'place' ? 'pl-on' : ''} onClick={() => go({})}>
            queue
          </button>
          <button type="button" className={view === 'reports' ? 'pl-on' : ''} onClick={() => go({ view: 'reports' })}>
            every report
          </button>
          <button type="button" className={view === 'lineage' ? 'pl-on' : ''} onClick={() => go({ view: 'lineage', place: q.get('place') })}>
            lineage
          </button>
        </nav>
        <span className="pl-sp" />
        <span className="pl-ctx">week of {week}</span>
        <button type="button" className="pl-link" onClick={() => navigate('/m/report')}>
          the riders’ app
        </button>
        <span className="pl-av" aria-label="you, a planner">
          p
        </span>
      </header>
      {!city.ready || !city.ai ? (
        <div style={{ padding: 40 }}>
          <ProgressLine />
        </div>
      ) : view === 'queue' ? (
        <Queue city={city} onPlace={(k) => go({ place: k })} onLineage={() => go({ view: 'lineage' })} />
      ) : view === 'reports' ? (
        <EveryReport
          city={city}
          mineOnly={q.has('mine')}
          open={q.get('open')}
          onOpen={(id) => {
            const next = new URLSearchParams(q);
            next.set('view', 'reports');
            if (id) next.set('open', id);
            else next.delete('open');
            setQ(next, { replace: true });
          }}
          onPlace={(k) => go({ place: k })}
        />
      ) : view === 'place' ? (
        <Place city={city} k={q.get('place') as string} onQueue={() => go({})} onPlace={(k) => go({ place: k })} onLineage={(k) => go({ view: 'lineage', place: k })} />
      ) : (
        <Lineage city={city} k={q.get('place')} onPlace={(k) => go({ place: k })} />
      )}
    </div>
  );
}

type City = ReturnType<typeof useCity>;

/** the queue's places, ranked by what is new this week, then by riders */
export const QUEUE_N = 5;
interface Narrow {
  kind: string | null;
  find: string;
}
function queueOf(city: City, by?: Narrow): { f: Finding; hs: CityRow[]; fresh: number }[] {
  // a place on the map, not a whole desk (the "waiting longest" rule speaks for a desk).
  // narrowed by kind or street, it reads every grouping, not only the week's picks
  const narrowed = !!by && (!!by.kind || !!by.find.trim());
  const q = by?.find.trim().toLowerCase() || '';
  return (narrowed ? city.ai?.all || [] : city.ai?.picks || [])
    .filter((f) => f.kind !== 'stale')
    .filter((f) => !by?.kind || f.tags.includes(by.kind))
    .filter((f) => !q || f.where.toLowerCase().includes(q))
    .map((f) => {
      const hs = rowsOf(f, city.byId);
      return { f, hs, fresh: hs.filter((h) => h.age < NEW_DAYS).length };
    })
    .filter((x) => x.hs.length)
    .sort((a, b) => b.fresh - a.fresh || b.f.riders - a.f.riders)
    .filter((x, i, l) => {
      // every grouping can hold the same reports twice (one stretch, and one kind at one
      // corner of it): a place mostly inside one ranked above it is that place again
      const ids = new Set(x.f.ids);
      return !l.slice(0, i).some((y) => y.f.ids.filter((id) => ids.has(id)).length * 2 >= ids.size);
    })
    .slice(0, narrowed ? 8 : QUEUE_N);
}

/** a place's middle, in plate metres */
function middleOf(hs: CityRow[]): [number, number] | null {
  const at = hs.map((h) => h.at).filter((a): a is [number, number] => !!a);
  if (!at.length) return null;
  return [at.reduce((a, p) => a + p[0], 0) / at.length, at.reduce((a, p) => a + p[1], 0) / at.length];
}

/** every report's dot, its colour by how many reports share its block (a 60 m square) */
function dotsOf(rows: CityRow[], on: Set<string>): MapDot[] {
  const cell = (a: [number, number]) => `${Math.floor(a[0] / 60)}|${Math.floor(a[1] / 60)}`;
  const n = new Map<string, number>();
  rows.forEach((h) => h.at && n.set(cell(h.at), (n.get(cell(h.at)) || 0) + 1));
  return rows.filter((h) => h.at).map((h) => ({ id: h.id, x: h.at![0], y: h.at![1], n: n.get(cell(h.at!)) || 1, on: on.has(h.id) }));
}

/* ---------------- the queue ---------------- */

function Queue({ city, onPlace, onLineage }: { city: City; onPlace: (k: string) => void; onLineage: () => void }) {
  const desk = useDeskActs();
  const [kind, setKind] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const list = useMemo(() => queueOf(city, { kind, find }), [city, kind, find]);
  const [sel, setSel] = useState(0);
  useEffect(() => setSel(0), [kind, find]);
  // the kinds the groupings hold, most places first
  const kinds = useMemo(() => {
    const c = new Map<string, number>();
    (city.ai?.all || []).filter((f) => f.kind !== 'stale').forEach((f) => f.tags.forEach((t) => c.set(t, (c.get(t) || 0) + 1)));
    return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [city.ai]);
  const map = useRef<PanMapHandle>(null);
  const cur = list[Math.min(sel, list.length - 1)];
  const week = city.rows.filter((h) => h.age < NEW_DAYS);
  const unopened = city.rows.filter((h) => h.age < DAYS && rungOf(h) === 'sent' && !h.opened);
  const places = new Set(city.rows.filter((h) => h.age < DAYS).map((h) => h.place)).size;
  const all = city.ai!.all.length;
  const on = useMemo(() => new Set(cur ? cur.f.ids : []), [cur]);
  const dots = useMemo(() => dotsOf(city.rows, on), [city.rows, on]);
  const labels: MapLabel[] = [];
  list.forEach((x, i) => {
    const m = middleOf(x.hs);
    if (m) labels.push({ key: x.f.key, x: m[0], y: m[1], n: i + 1, text: shortWhere(x.f.where), on: i === sel, onTap: () => setSel(i) });
  });
  const fit = useMemo(() => list.map((x) => middleOf(x.hs)).filter((m): m is [number, number] => !!m), [list]);
  useEffect(() => {
    const m = cur && middleOf(cur.hs);
    if (m) map.current?.flyTo(m[0], m[1], 1.1);
  }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps
  // a new filter moves the map to its first place at the scale it is at
  useEffect(() => {
    const m = list[0] && middleOf(list[0].hs);
    if (m) map.current?.centre?.(m[0], m[1]);
  }, [kind, find]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="pl-queue">
      <aside className="pl-queue__side">
        <div className="pl-tiles">
          <div className="pl-tile">
            <p className="pl-lbl">pushed this week</p>
            <p className="pl-num">{week.length.toLocaleString('en-US')}</p>
          </div>
          <div className="pl-tile">
            <p className="pl-lbl">not opened yet</p>
            <p className="pl-num">{unopened.length.toLocaleString('en-US')}</p>
          </div>
          <div className="pl-tile">
            <p className="pl-lbl">riders behind them</p>
            <p className="pl-num">{riders(week).toLocaleString('en-US')}</p>
          </div>
        </div>
        <div className="pl-queue__title">
          <div>
            <h1 className="pl-h2" style={{ fontSize: 19 }}>
              places to look into
            </h1>
            <p className="pl-cap">
              grouped from {city.rows.filter((h) => h.age < DAYS).length.toLocaleString('en-US')} reports at {places.toLocaleString('en-US')} places, last 30 days · sample
            </p>
          </div>
          <span className="pl-cap">ranked by new this week</span>
        </div>
        <div className="pl-qtools">
          <div className="pl-chips">
            <button type="button" className={!kind ? 'pl-chip pl-chip--on' : 'pl-chip'} onClick={() => setKind(null)}>
              every kind
            </button>
            {kinds.map(([k, n]) => (
              <button key={k} type="button" className={kind === k ? 'pl-chip pl-chip--on' : 'pl-chip'} onClick={() => setKind(kind === k ? null : k)}>
                {SHORT[k] || k} <span>{n}</span>
              </button>
            ))}
          </div>
          <input className="pl-input pl-qtools__find" type="search" value={find} placeholder="find a street" aria-label="find a street" onChange={(e) => setFind(e.target.value)} />
        </div>
        <table className="pl-table">
          <thead>
            <tr>
              <th>#</th>
              <th>place</th>
              <th>new</th>
              <th>reports</th>
              <th>riders</th>
              <th>7 days</th>
              <th style={{ textAlign: 'left' }}>status</th>
            </tr>
          </thead>
          <tbody>
            {list.map((x, i) => {
              const days = byDay(x.hs, 7);
              const top = Math.max(1, ...days);
              const rung = placeRung(x.f, city.byId, city.planning);
              return (
                <tr key={x.f.key} className={i === sel ? 'pl-sel' : ''} onClick={() => setSel(i)} onDoubleClick={() => onPlace(x.f.key)}>
                  <td>{i + 1}</td>
                  <td>
                    <span className="pl-place__name">{x.f.where}</span>
                    <span className="pl-tag">{kindOf(x.f)}</span>
                    {x.hs.some((h) => isMine(h) && h.source !== 'fixture') ? <span className="pl-tag pl-tag--on" style={{ marginLeft: 6 }}>a report from this phone</span> : null}
                  </td>
                  <td>{x.fresh ? `+${x.fresh}` : '0'}</td>
                  <td>{x.hs.length}</td>
                  <td>{x.f.riders}</td>
                  <td>
                    <span className="pl-spark" aria-label={`by day: ${days.join(', ')}`}>
                      {days.map((d, k) => (
                        <span key={k} className={k === 6 && d ? 'pl-spark--today' : ''} style={{ height: d ? Math.max(3, (d / top) * 18) : 2 }} />
                      ))}
                    </span>
                  </td>
                  <td style={{ textAlign: 'left' }}>
                    <Status rung={rung} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!list.length ? <p className="pl-body pl-muted" style={{ padding: '18px 24px' }}>no place matches. take the filter off to see the week’s places.</p> : null}
        {cur ? <Suggestion x={cur} assigned={!!desk[cur.f.ids[0]]?.assign} onReview={() => onPlace(cur.f.key)} onNext={() => setSel((sel + 1) % list.length)} /> : null}
        <div className="pl-queue__foot">
          <span className="pl-cap">{kind || find.trim() ? `${list.length} ${list.length === 1 ? 'place matches' : 'places match'}, most new first` : `${Math.max(0, all - list.length)} more groupings below the line`}</span>
          <button type="button" className="pl-link" onClick={onLineage}>
            how places are grouped <Chevron />
          </button>
        </div>
      </aside>
      <section className="pl-queue__map">
        {city.area ? (
          <PlMap ref={map} city={city.area} dots={dots} labels={labels} start={{ fit, maxS: 0.9, pad: [60, 60] }} label="reports across cambridge: drag to move, the buttons zoom" />
        ) : null}
        <div className="pl-mapkey">
          <p className="pl-lbl">reports per block</p>
          <p className="pl-row pl-cap">
            fewer
            {HEAT.map((h) => (
              <span key={h.cls} className={`pl-heatdot ${h.cls}`} style={{ width: 8, height: 8 }} />
            ))}
            more
          </p>
          <p className="pl-row pl-cap">
            <span className="pl-heatdot pl-heat4" style={{ width: 10, height: 10, outline: '1.5px solid #ffffff' }} /> the chosen place, one dot per report {/* brand-ok: anqi dec 14, the key's white ring matches the map's */}
          </p>
        </div>
      </section>
    </div>
  );
}

function shortWhere(w: string): string {
  return w.replace(/ avenue\b/g, ' ave').replace(/ street\b/g, ' st').replace(/^between /, '');
}

function Suggestion({ x, assigned, onReview, onNext }: { x: { f: Finding; hs: CityRow[] }; assigned: boolean; onReview: () => void; onNext: () => void }) {
  const against = againstOf(x.hs);
  const sure = sureOf(x.f, against.length, goneShareOf(x.hs));
  return (
    <div className="pl-sugg">
      <div className="pl-sugg__top">
        <span className="pl-lbl">suggestion for {x.f.where}</span>
        <span className="pl-lbl">
          confidence <span className="pl-ink">{sure}</span>
        </span>
      </div>
      <p className="pl-h2">{x.f.say}</p>
      <p className="pl-cap" style={{ marginTop: 6 }}>
        {plural(x.hs.length, 'report')} from {plural(x.f.riders, 'rider')} · {kindOf(x.f)}
        {against.length ? ` · ${plural(against.length, 'thing argues', 'things argue')} against it` : ''}
        {assigned ? ' · assigned' : ''}
      </p>
      <div className="pl-row">
        <button type="button" className="pl-btn" onClick={onReview}>
          review the evidence
        </button>
        <button type="button" className="pl-btn2" onClick={onNext}>
          not now
        </button>
      </div>
    </div>
  );
}

/* ---------------- the place: the decision ---------------- */

function Place({ city, k, onQueue, onPlace, onLineage }: { city: City; k: string; onQueue: () => void; onPlace: (k: string) => void; onLineage: (k: string) => void }) {
  const navigate = useNavigate();
  const desk = useDeskActs();
  const list = useMemo(() => queueOf(city), [city]);
  const idx = list.findIndex((x) => x.f.key === k);
  const f = idx >= 0 ? list[idx].f : city.ai!.all.find((x) => x.key === k);
  const hs = useMemo(() => (f ? rowsOf(f, city.byId) : []), [f, city.byId]);
  const on = useMemo(() => new Set(hs.map((h) => h.id)), [hs]);
  const near = useMemo(() => {
    const m = middleOf(hs);
    return m ? city.rows.filter((h) => h.at && Math.hypot(h.at[0] - m[0], h.at[1] - m[1]) < 600) : [];
  }, [hs, city.rows]);
  const dots = useMemo(() => dotsOf(near, on), [near, on]);
  if (!f) return <p className="pl-body" style={{ padding: 32 }}>this place is not in the queue any more.</p>;

  const sentOn = city.planning.get(f.key);
  const against = againstOf(hs, !!sentOn);
  const sure = sureOf(f, against.length, goneShareOf(hs));
  const told = riders(hs);
  const rung = placeRung(f, city.byId, city.planning);
  const team = teamOf(f.tags[0]);
  const assigned = hs.some((h) => desk[h.id]?.assign);
  const days = byDay(hs, 14);
  const top = Math.max(1, ...days);
  const firstOn = [...hs].sort((a, b) => b.age - a.age)[0];
  const pics = [...new Map(hs.map((h) => [sharedPhotoOf(h), h] as const).filter(([p]) => !p.none).map(([p, h]) => [p.src, { p, h }])).values()].slice(0, 4);
  const stood = (r: Rung) => hs.filter((h) => rungOf(h) === r).length;
  const pastSent = hs.filter((h) => !['new', 'sent'].includes(rungOf(h))).length;
  const most = (() => {
    const by = new Map<string, number>();
    hs.forEach((h) => by.set(reporterOf(h).id, (by.get(reporterOf(h).id) || 0) + 1));
    return Math.max(0, ...by.values());
  })();
  // the city's acts across the place, each once with how many reports it covers
  const events = (() => {
    const m = new Map<string, { e: ReturnType<typeof cityEvents>[number]; n: number }>();
    cityEvents(hs).forEach((e) => {
      const key = `${e.kind}|${e.text}|${e.date}`;
      const had = m.get(key);
      if (had) had.n++;
      else m.set(key, { e, n: 1 });
    });
    return [...m.values()].slice(0, 4).map(({ e, n }) => ({ ...e, text: n > 1 ? `${e.text} · ${n} reports` : e.text }));
  })();

  const send = () => {
    undoMemo.set(
      f.key,
      hs.map((h) => [h.id, cityActOf(h.id)]),
    );
    deskAct('place:' + f.key, { planning: today() });
    hs.forEach((h) => actOn(h, { status: 'in progress', statusNote: `a planner sent ${f.where} to planning` }));
  };
  const undo = () => {
    (undoMemo.get(f.key) || []).forEach(([id, a]) => citySet(id, a));
    undoMemo.delete(f.key);
    deskAct('place:' + f.key, { planning: undefined });
  };
  const assign = () => hs.forEach((h) => deskAct(h.id, { assign: assigned ? undefined : team || 'planning' }));

  return (
    <div className="pl-placepage">
      <p className="pl-crumb">
        <button type="button" className="pl-link" onClick={onQueue}>
          <Chevron dir="left" /> queue
        </button>
        {idx >= 0 ? (
          <span className="pl-cap">
            / {idx + 1} of {list.length}
          </span>
        ) : null}
      </p>
      <div className="pl-placepage__head">
        <div className="pl-placepage__title">
          <h1 className="pl-h1 pl-h1--big">{f.where}</h1>
          <span className="pl-body pl-muted">
            {plural(hs.length, 'report')} · {plural(told, 'rider')} · {hs.filter((h) => h.age < NEW_DAYS).length} new this week
          </span>
        </div>
        <div className="pl-row" style={{ gap: 16 }}>
          <span className="pl-lbl">place status</span>
          <Status rung={rung} />
          <span className="pl-vr" />
          <button type="button" className="pl-btn2 pl-btn--s" disabled={idx <= 0} onClick={() => onPlace(list[idx - 1].f.key)} aria-label="the place before">
            <Chevron dir="left" />
          </button>
          <button type="button" className="pl-btn2 pl-btn--s" disabled={idx < 0 || idx >= list.length - 1} onClick={() => onPlace(list[idx + 1].f.key)} aria-label="the next place">
            <Chevron />
          </button>
        </div>
      </div>

      <div className="pl-placepage__grid">
        <div>
          <div className="pl-case">
            <div className="pl-case__for">
              <p className="pl-lbl">suggestion</p>
              <p className="pl-h1">{f.say}</p>
              <p className="pl-body">
                <span className="pl-muted">confidence</span> <span className="pl-ink" style={{ fontWeight: 500 }}>{sure}</span> · {f.tags.length === 1 ? 'one kind' : 'two kinds together'}, {plural(f.riders, 'rider')}, {f.kind === 'cluster' ? 'one stretch' : f.kind === 'repeat' ? 'back after a fix' : f.kind === 'rising' ? 'rising' : 'one place'}.
              </p>
              <div className="pl-case__basis">
                <span className="pl-lbl">basis</span>
                <span className="pl-body">{f.why}</span>
                <span className="pl-lbl">rule</span>
                <span className="pl-body">{f.rule}</span>
              </div>
              <p style={{ marginTop: 10 }}>
                <button type="button" className="pl-link" onClick={() => onLineage(f.key)}>
                  how this was grouped <Chevron />
                </button>
              </p>
            </div>
            <div className="pl-case__against">
              <p className="pl-lbl">what argues against it</p>
              {against.length ? (
                against.map((a) => (
                  <div key={a.line} className="pl-against">
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                      <circle cx="7" cy="7" r="5.6" />
                      <path d="M4.6 7h4.8" />
                    </svg>
                    <span>
                      <span className="pl-body pl-ink">{a.line}</span>
                      <br />
                      <span className="pl-cap">{a.sub}</span>
                    </span>
                  </div>
                ))
              ) : (
                <p className="pl-body" style={{ marginTop: 12 }}>
                  nothing in these reports argues against it yet.
                </p>
              )}
            </div>
          </div>

          <div className="pl-ev">
            <div className="pl-row" style={{ justifyContent: 'space-between' }}>
              <h2 className="pl-h2" style={{ fontSize: 19 }}>
                evidence
              </h2>
              <span className="pl-sample">sample, with this phone’s reports among them</span>
            </div>
            <div className="pl-ev__grid">
              <div>
                <p className="pl-lbl">when, by the day it was pushed</p>
                <div className="pl-bars" aria-label={`reports by day, the last 14 days: ${days.join(', ')}`}>
                  {days.map((d, i) => (
                    <span key={i} className={`pl-bars__b${d ? '' : ' pl-bars__b--quiet'}`}>
                      <span style={{ height: d ? `${Math.max(6, (d / top) * 100)}%` : 2 }} />
                    </span>
                  ))}
                </div>
                <p className="pl-bars__x pl-cap">
                  <span style={{ textAlign: 'left' }}>14 days ago</span>
                  <span style={{ textAlign: 'right' }}>today</span>
                </p>
              </div>
              <div>
                <p className="pl-lbl">where each report stands, one square per report</p>
                <div className="pl-squares">
                  {hs.map((h) => (
                    <span key={h.id} className={['new', 'sent'].includes(rungOf(h)) ? 'pl-sq--off' : ''} title={h.place} />
                  ))}
                </div>
                <p className="pl-row pl-cap" style={{ marginTop: 8, gap: 14 }}>
                  <span>
                    <span className="pl-ink">{pastSent}</span> seen or further
                  </span>
                  <span>
                    <span className="pl-ink">{hs.length - pastSent}</span> not opened yet
                  </span>
                </p>
                <p className="pl-lbl" style={{ marginTop: 18 }}>
                  who reported it
                </p>
                <p className="pl-body" style={{ marginTop: 6 }}>
                  {plural(told, 'rider')} behind {plural(hs.length, 'report')}
                  {most >= 2 ? `; at most ${most} from any one rider` : ''}. the city sees counts, never who.
                </p>
              </div>
            </div>

            <p className="pl-lbl" style={{ marginTop: 26 }}>
              photos from this place <span className="pl-cap">· shown only within 40 m of where they were taken · faces and plates blurred</span>
            </p>
            {pics.length ? (
              <div className="pl-photos">
                {pics.map(({ p, h }) => (
                  <div key={p.src} className="pl-photo">
                    <img className="pl-ph" src={p.src} alt={SHORT[h.tag] || h.tag} />
                    {isMine(h) && h.source !== 'fixture' ? (
                      <span className="pl-photo__flag">
                        <b>r</b> a rider’s report
                      </span>
                    ) : null}
                    <p className="pl-h3">{SHORT[h.tag] || h.tag}</p>
                    <p className="pl-cap">
                      {h.place}
                      {p.sample ? ' · sample' : ''}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="pl-body pl-muted" style={{ marginTop: 10 }}>
                no unit has taken a photo here yet.
              </p>
            )}
          </div>
        </div>

        <aside className="pl-side">
          <div className="pl-decide">
            <p className="pl-lbl">decision</p>
            {sentOn ? (
              <>
                <div className="pl-sentrow">
                  <StatusGlyph rung="working" />
                  <span>
                    <span className="pl-h3">sent to planning</span>
                    <span className="pl-cap">{sentOn === today() ? 'today' : sentOn} · a planner</span>
                  </span>
                  {undoMemo.has(f.key) ? (
                    <button type="button" className="pl-btn2 pl-btn--s" onClick={undo}>
                      undo
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
                <div className="pl-tell pl-tell--done">
                  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden style={{ marginTop: 3 }}>
                    <path d="M2.5 7.4 5.6 10.4 11.6 4" fill="none" stroke="currentColor" strokeWidth="1.6" />
                  </svg>
                  <span>
                    <span className="pl-h3">{told} riders told:</span>
                    <span className="pl-body">a planner is looking into this</span>
                    <br />
                    <button type="button" className="pl-link" style={{ marginTop: 6 }} onClick={() => navigate('/m/report')}>
                      see what a rider sees <Chevron />
                    </button>
                  </span>
                </div>
              </>
            ) : (
              <>
                <button type="button" className="pl-btn" onClick={send}>
                  send to planning
                </button>
                <div className="pl-decide__two">
                  <button type="button" className="pl-btn2" onClick={assign}>
                    {assigned ? `assigned to ${team || 'planning'}` : 'assign'}
                  </button>
                  <button type="button" className="pl-btn2" onClick={() => (idx >= 0 && idx < list.length - 1 ? onPlace(list[idx + 1].f.key) : onQueue())}>
                    not now
                  </button>
                </div>
                <p className="pl-lbl" style={{ marginTop: 18 }}>
                  riders will see
                </p>
                <div className="pl-tell">
                  <StatusGlyph rung="working" />
                  <span>
                    <span className="pl-body pl-ink">a planner is looking into this</span>
                    <br />
                    <span className="pl-cap">being worked on · to all {told} riders</span>
                  </span>
                </div>
              </>
            )}
          </div>

          <Reply k={f.key} hs={hs} told={told} />

          <div className="pl-minimap" style={{ marginTop: 20 }}>
            {city.area ? <PlMap city={city.area} dots={dots} start={{ fit: hs.map((h) => h.at).filter((a): a is [number, number] => !!a), maxS: 2.6, pad: [40, 40] }} label={`the reports at ${f.where}`} /> : null}
          </div>
          <p className="pl-row pl-cap" style={{ marginTop: 8, gap: 14 }}>
            <span className="pl-row" style={{ gap: 6 }}>
              <span className="pl-heatdot pl-heat4" style={{ width: 8, height: 8 }} /> this place, one dot per report
            </span>
            <span className="pl-row" style={{ gap: 6 }}>
              <span className="pl-heatdot pl-heat1" style={{ width: 8, height: 8 }} /> other reports nearby
            </span>
          </p>

          <p className="pl-lbl pl-sec__lbl" style={{ marginTop: 22 }}>
            the reports, by status
          </p>
          <div className="pl-ladder" aria-hidden>
            {(['working', 'backed', 'seen', 'sent'] as Rung[]).map((r) => (stood(r) ? <span key={r} className={r === 'sent' ? 'pl-ladder--sent' : ''} style={{ flex: stood(r) }} /> : null))}
          </div>
          <p className="pl-row" style={{ flexWrap: 'wrap', gap: 14 }}>
            {(['sent', 'seen', 'backed', 'working', 'fixed'] as Rung[]).map((r) =>
              stood(r) ? (
                <span key={r} className="pl-status">
                  <StatusGlyph rung={r} /> {r === 'working' ? 'being worked on' : r} <span className="pl-ink">{stood(r)}</span>
                </span>
              ) : null,
            )}
          </p>

          <p className="pl-lbl pl-sec__lbl" style={{ marginTop: 22 }}>
            history
          </p>
          {sentOn ? (
            <div className="pl-hist pl-hist--now">
              <StatusGlyph rung="working" />
              <span>a planner sent it to planning, riders told</span>
              <span className="pl-cap">{sentOn === today() ? 'today' : sentOn}</span>
            </div>
          ) : null}
          {events
            .filter((e) => e.kind !== 'working' || !sentOn)
            .map((e, i) => (
              <div key={i} className="pl-hist">
                <StatusGlyph rung={e.kind === 'thumbs' ? 'backed' : e.kind === 'fixed' ? 'fixed' : e.kind === 'working' ? 'working' : 'seen'} />
                <span>{e.text.replace(/^the city wrote: /, 'a planner wrote: ')}</span>
                <span className="pl-cap">{e.date}</span>
              </div>
            ))}
          {firstOn ? (
            <div className="pl-hist">
              <span />
              <span>co-look grouped the first reports here</span>
              <span className="pl-cap">{firstOn.sentOn || firstOn.date}</span>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

/** a line to every rider behind a place (dec 14): it lands on each of their reports, and
 *  their phones show it under "from the city" */
function Reply({ k, hs, told }: { k: string; hs: CityRow[]; told: number }) {
  const desk = useDeskActs();
  const id = 'place:' + k;
  const [draft, setDraft] = useState(desk[id]?.draft || '');
  const [sent, setSent] = useState<string | null>(null);
  useEffect(() => {
    setDraft(desk[id]?.draft || '');
    setSent(null);
  }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = () => {
    const t = draft.trim();
    if (!t) return;
    hs.forEach((h) => actOn(h, { note: t, seen: h.seenOn || today() }));
    deskAct(id, { draft: undefined });
    setDraft('');
    setSent(t);
  };
  return (
    <div className="pl-sidecard pl-reply">
      <p className="pl-lbl">write to the riders</p>
      {sent ? (
        <div className="pl-tell pl-tell--done">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden style={{ marginTop: 3 }}>
            <path d="M2.5 7.4 5.6 10.4 11.6 4" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
          <span>
            <span className="pl-h3">sent to {told} riders today</span>
            <span className="pl-body">“{sent}”</span>
          </span>
        </div>
      ) : null}
      <textarea
        className="pl-input pl-input--area"
        rows={3}
        value={draft}
        placeholder="what the city is doing here, in a line"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => deskAct(id, { draft: draft.trim() || undefined })}
      />
      <div className="pl-row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
        <span className="pl-cap">to all {told} riders behind these {hs.length} reports</span>
        <button type="button" className="pl-btn pl-btn--s" disabled={!draft.trim()} onClick={send}>
          send
        </button>
      </div>
    </div>
  );
}

/* ---------------- lineage: from one rider's rides to one decision ---------------- */

interface RiderSide {
  rides: { id: string; when: string; moments: number; camera: boolean }[];
  moments: number;
  edges: number;
  suggested: number;
}

function useRiderSide(): RiderSide | null {
  const [s, setS] = useState<RiderSide | null>(null);
  useEffect(() => {
    let on = true;
    loadIndex()
      .then(async (list) => {
        const own = list.filter((e) => !e.fixture);
        const rides = await Promise.all(own.map((e) => loadRide(e.id).catch(() => null)));
        const out: RiderSide = { rides: [], moments: 0, edges: 0, suggested: 0 };
        rides.forEach((r) => {
          if (!r) return;
          const ms = momentsOf(r);
          out.rides.push({ id: r.id, when: `${r.date.replace(/,?\s*\d{4}$/, '')}, ${r.start}`, moments: ms.length, camera: !!r.media });
          out.moments += ms.length;
          out.edges += ms.filter((m) => /not counted/.test(m.read.headline)).length;
          out.suggested += suggestionsOf(r, null).length;
        });
        if (on) setS(out);
      })
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);
  return s;
}

export function useLineage(city: City) {
  const rider = useRiderSide();
  const mineSent = city.rows.filter((h) => isMine(h) && h.source !== 'fixture');
  const month = city.rows.filter((h) => h.age < DAYS);
  const places = new Set(month.map((h) => h.place)).size;
  const list = queueOf(city);
  const decided = list.filter((x) => city.planning.has(x.f.key));
  const told = decided.reduce((a, x) => a + riders(x.hs), 0);
  return { rider, mineSent, month, places, list, decided, told };
}

function Lineage({ city, k, onPlace }: { city: City; k: string | null; onPlace: (k: string) => void }) {
  const navigate = useNavigate();
  const L = useLineage(city);
  const focus = (k && L.list.find((x) => x.f.key === k)) || L.list.find((x) => x.hs.some((h) => isMine(h) && h.source !== 'fixture')) || L.list[0];
  const r = L.rider;
  const cols: { n: string; who: string; whoKind: 'rider' | 'unit' | 'co-look' | 'riders' | 'planner'; what: string; line: string; left: string; go?: () => void; goText?: string }[] = [
    { n: r ? String(r.rides.length) : '…', who: 'anqi.rides', whoKind: 'rider', what: 'rides', line: r ? r.rides.map((x) => `${x.when} · ${x.moments}${x.camera ? '' : ', no camera'}`).join('\n') : '', left: 'a ride with no camera keeps its moments, with no photo', go: () => navigate('/m/rides'), goText: 'see the rides' },
    { n: r ? String(r.moments) : '…', who: 'the unit', whoKind: 'unit', what: 'moments noticed', line: 'the lidar and the camera caught door zones, passes, bumps and blocked lanes', left: r ? `${r.edges} at the start or end of a ride, getting on or off the bike, are not counted` : '' },
    { n: r ? String(r.suggested) : '…', who: 'co-look', whoKind: 'co-look', what: 'suggested', line: 'the clearest place of each kind, with a frame and how sure the reading is', left: r ? `${r.moments - r.suggested} not suggested: repeats of a place, unclear, or no frame` : '' },
    { n: String(L.mineSent.length), who: 'anqi.rides', whoKind: 'rider', what: 'sent to the city', line: 'the rider checked each one before it went', left: 'the rest stay on the phone, not sent', go: () => navigate('/m/report'), goText: 'see her reports' },
    { n: L.month.length.toLocaleString('en-US'), who: 'riders', whoKind: 'riders', what: 'reports', line: 'hers join those from every other rider, last 30 days (sample)', left: 'reports past the cambridge city line are left out' },
    { n: L.places.toLocaleString('en-US'), who: 'co-look', whoKind: 'co-look', what: 'places', line: 'grouped by street, kind and distance', left: 'a report on its own joins no grouping' },
    { n: String(L.list.length), who: 'co-look', whoKind: 'co-look', what: 'places this week', line: 'ranked by new reports; a planner sees these first', left: `${Math.max(0, (city.ai?.all.length || 0) - L.list.length)} groupings wait below the line` },
    { n: String(L.decided.length), who: 'a planner', whoKind: 'planner', what: L.decided.length === 1 ? 'decision' : 'decisions', line: 'a planner reads the evidence and decides', left: 'the other places stay open in the queue', go: focus ? () => onPlace(focus.f.key) : undefined, goText: 'open the decision' },
  ];
  return (
    <div className="pl-lineage">
      <p className="pl-crumb">
        {focus ? (
          <button type="button" className="pl-link" onClick={() => onPlace(focus.f.key)}>
            <Chevron dir="left" /> {focus.f.where}
          </button>
        ) : null}
        <span className="pl-cap">/ lineage</span>
      </p>
      <h1 className="pl-h1 pl-h1--big">from rides to one decision</h1>
      <div className="pl-lin__band">
        <div>
          <span className="pl-h3">one rider</span> <span className="pl-cap">anqi.rides, real rides</span>
        </div>
        <div>
          <span className="pl-h3">all riders</span> <span className="pl-cap">sample</span>
        </div>
      </div>
      <div className="pl-lin">
        {cols.map((c, i) => (
          <div key={i} className="pl-lin__col">
            <p className="pl-lin__who">
              <span className="pl-cap">{String(i + 1).padStart(2, '0')}</span>
              <span className={`pl-tag${c.whoKind === 'planner' ? ' pl-tag--dark' : c.whoKind === 'co-look' ? ' pl-tag--on' : ''}`}>{c.who}</span>
            </p>
            <p className="pl-num">{c.n}</p>
            <p className="pl-lin__what">{c.what}</p>
            <p className="pl-cap" style={{ whiteSpace: 'pre-line' }}>
              {c.line}
            </p>
            {c.go ? (
              <p style={{ marginTop: 10 }}>
                <button type="button" className="pl-link" onClick={c.go}>
                  {c.goText} <Chevron />
                </button>
              </p>
            ) : null}
            <div className="pl-lin__left">
              <p className="pl-lbl">left out</p>
              <p className="pl-cap">{c.left}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="pl-lin__band" style={{ marginTop: 28 }}>
        <div>
          <p className="pl-cap">09 · the app</p>
          <p className="pl-num">{L.told}</p>
          <p className="pl-lin__what">riders told</p>
        </div>
        <div>
          <p className="pl-lbl">what they see</p>
          <div className="pl-tell" style={{ maxWidth: 520 }}>
            <StatusGlyph rung="working" />
            <span>
              <span className="pl-body pl-ink">{focus ? `a planner is looking into ${focus.f.where}` : 'a planner is looking into this'}</span>
              <br />
              <span className="pl-cap">being worked on · on every phone whose rider reported there</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
