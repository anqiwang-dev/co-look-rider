import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SHORT } from '../mobile/HazardPicker';
import { cityEvents, deskAct, useDeskActs } from '../mobile/cityActs';
import { isMine, sharedPhotoOf, today } from '../mobile/store';
import type { Finding } from '../mobile/cityAi';
import { Chevron, Status, StatusGlyph, type Rung } from './glyphs';
import { DAYS, actOn, pushedOn, rungOf, type CityData, type CityRow } from './useCity';
import './pl.css';

/* every report, in the new structure (dec 14, anqi: "build the city end well"): the
   reports pushed in the last 30 days as one table a planner can narrow by kind, by where
   each stands, by street, or to this phone's; a report opens beside the table with its
   photo (the blurred copy, from within 40 m), the place co-look grouped it into, where it
   stands, and what the planner can do: mark it seen, back it, set its status, write to the
   riders behind it. opening a report tells the rider nothing; every act after that does.
   the planner sees counts, never who reported. */

const PAGE = 40;
const LADDER: { r: Rung; w: string }[] = [
  { r: 'sent', w: 'sent' },
  { r: 'seen', w: 'seen' },
  { r: 'backed', w: 'backed' },
  { r: 'working', w: 'being worked on' },
  { r: 'fixed', w: 'fixed' },
];
type Stand = 'any' | 'unopened' | 'seen' | 'backed' | 'working' | 'done';
const STANDS: { id: Stand; w: string; test: (h: CityRow) => boolean }[] = [
  { id: 'any', w: 'any status', test: () => true },
  { id: 'unopened', w: 'not opened', test: (h) => rungOf(h) === 'sent' && !h.opened },
  { id: 'seen', w: 'seen', test: (h) => rungOf(h) === 'seen' },
  { id: 'backed', w: 'backed', test: (h) => rungOf(h) === 'backed' },
  { id: 'working', w: 'being worked on', test: (h) => rungOf(h) === 'working' },
  { id: 'done', w: 'fixed or closed', test: (h) => ['fixed', 'closed'].includes(rungOf(h)) },
];

const fromPhone = (h: CityRow) => isMine(h) && h.source !== 'fixture';

export function EveryReport({ city, mineOnly, onPlace, open, onOpen }: { city: CityData; mineOnly: boolean; onPlace: (k: string) => void; open: string | null; onOpen: (id: string | null) => void }) {
  const desk = useDeskActs();
  const navigate = useNavigate();
  const [kind, setKind] = useState<string | null>(null);
  const [stand, setStand] = useState<Stand>('any');
  const [find, setFind] = useState('');
  const [mine, setMine] = useState(mineOnly);
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setMine(mineOnly), [mineOnly]);

  const month = useMemo(() => city.rows.filter((h) => h.age < DAYS).sort((a, b) => a.age - b.age || (b.sentOn || '').localeCompare(a.sentOn || '')), [city.rows]);
  const kinds = useMemo(() => {
    const c = new Map<string, number>();
    month.forEach((h) => c.set(h.tag, (c.get(h.tag) || 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [month]);
  // the place co-look grouped each report into, when it did
  const placeOf = useMemo(() => {
    const m = new Map<string, Finding>();
    (city.ai?.all || []).forEach((f) => f.ids.forEach((id) => !m.has(id) && m.set(id, f)));
    return m;
  }, [city.ai]);

  const q = find.trim().toLowerCase();
  const list = month.filter((h) => (!kind || h.tag === kind) && STANDS.find((s) => s.id === stand)!.test(h) && (!q || h.place.toLowerCase().includes(q)) && (!mine || fromPhone(h)));
  const cur = open ? city.byId.get(open) || null : null;
  useEffect(() => setShown(PAGE), [kind, stand, q, mine]);
  // opening a report is the planner's own: the rider is not told
  useEffect(() => {
    if (cur && !desk[cur.id]?.opened) deskAct(cur.id, { opened: today() });
  }, [cur?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="pl-every">
      <section className="pl-every__main">
        <div className="pl-every__title">
          <div>
            <h1 className="pl-h1">every report</h1>
            <p className="pl-cap">
              {month.length.toLocaleString('en-US')} pushed in the last 30 days, cambridge only · sample, with this phone’s reports among them
            </p>
          </div>
          <label className="pl-find">
            <span className="pl-lbl">find a street</span>
            <input className="pl-input" type="search" value={find} placeholder="putnam avenue" onChange={(e) => setFind(e.target.value)} />
          </label>
        </div>

        <div className="pl-filters" role="group" aria-label="narrow the reports">
          <div className="pl-chips">
            <button type="button" className={!kind ? 'pl-chip pl-chip--on' : 'pl-chip'} onClick={() => setKind(null)}>
              every kind <span>{month.length}</span>
            </button>
            {kinds.map(([k, n]) => (
              <button key={k} type="button" className={kind === k ? 'pl-chip pl-chip--on' : 'pl-chip'} onClick={() => setKind(kind === k ? null : k)}>
                {SHORT[k] || k} <span>{n}</span>
              </button>
            ))}
          </div>
          <div className="pl-chips">
            {STANDS.map((s) => (
              <button key={s.id} type="button" className={stand === s.id ? 'pl-chip pl-chip--on' : 'pl-chip'} onClick={() => setStand(s.id)}>
                {s.w}
                {s.id !== 'any' ? <span>{month.filter(s.test).length}</span> : null}
              </button>
            ))}
            <span className="pl-vr" />
            <button type="button" className={mine ? 'pl-chip pl-chip--on' : 'pl-chip'} onClick={() => setMine(!mine)}>
              from this phone <span>{month.filter(fromPhone).length}</span>
            </button>
          </div>
        </div>

        <table className="pl-table pl-every__table">
          <thead>
            <tr>
              <th style={{ textAlign: 'left' }}>pushed</th>
              <th style={{ textAlign: 'left' }}>kind</th>
              <th style={{ textAlign: 'left' }}>place</th>
              <th>riders</th>
              <th style={{ textAlign: 'left' }}>photo</th>
              <th style={{ textAlign: 'left' }}>status</th>
            </tr>
          </thead>
          <tbody>
            {list.slice(0, shown).map((h) => {
              const f = placeOf.get(h.id);
              const p = sharedPhotoOf(h);
              return (
                <tr key={h.id} className={cur?.id === h.id ? 'pl-sel' : ''} onClick={() => onOpen(h.id)}>
                  <td style={{ textAlign: 'left' }}>
                    <span className={h.opened || rungOf(h) !== 'sent' ? '' : 'pl-every__unread'}>{pushedOn(h)}</span>
                  </td>
                  <td style={{ textAlign: 'left' }}>
                    <span className="pl-tag">{SHORT[h.tag] || h.tag}</span>
                  </td>
                  <td style={{ textAlign: 'left' }}>
                    <span className="pl-place__name">{h.place}</span>
                    <span className="pl-cap">
                      {f ? `part of ${f.where}` : 'on its own'}
                      {fromPhone(h) ? ' · this phone' : ''}
                    </span>
                  </td>
                  <td>{h.confirmations}</td>
                  <td style={{ textAlign: 'left' }}>{p.none ? <span className="pl-cap">none</span> : <img className="pl-ph pl-every__thumb" src={p.src} alt="" loading="lazy" />}</td>
                  <td style={{ textAlign: 'left' }}>
                    <Status rung={rungOf(h)} words={rungOf(h) === 'sent' && !h.opened ? 'not opened' : undefined} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!list.length ? <p className="pl-body pl-muted pl-every__none">no report matches. take a filter off to see more.</p> : null}
        <div className="pl-queue__foot">
          <span className="pl-cap">
            {Math.min(shown, list.length)} of {list.length} shown
          </span>
          {list.length > shown ? (
            <button type="button" className="pl-link" onClick={() => setShown(shown + PAGE)}>
              show {Math.min(PAGE, list.length - shown)} more <Chevron dir="down" />
            </button>
          ) : null}
          <button type="button" className="pl-link" onClick={() => navigate('/city/all')}>
            the earlier dashboard <Chevron />
          </button>
        </div>
      </section>

      <aside className="pl-every__side">{cur ? <ReportCard h={cur} f={placeOf.get(cur.id)} onPlace={onPlace} onClose={() => onOpen(null)} /> : <Nothing n={list.length} />}</aside>
    </div>
  );
}

function Nothing({ n }: { n: number }) {
  return (
    <div className="pl-sidecard pl-every__empty">
      <p className="pl-h3">open a report</p>
      <p className="pl-body pl-muted">
        pick any of the {n.toLocaleString('en-US')} reports to see its photo, where it stands, and what you can do with it. opening one tells the rider nothing; marking it seen does.
      </p>
    </div>
  );
}

/** one report, beside the table */
function ReportCard({ h, f, onPlace, onClose }: { h: CityRow; f?: Finding; onPlace: (k: string) => void; onClose: () => void }) {
  const desk = useDeskActs();
  const d = desk[h.id] || {};
  const p = sharedPhotoOf(h);
  const rung = rungOf(h);
  const at = LADDER.findIndex((x) => x.r === rung);
  const events = cityEvents([h]);
  const [draft, setDraft] = useState(d.draft || '');
  const [memo, setMemo] = useState(d.memo || '');
  useEffect(() => {
    setDraft(desk[h.id]?.draft || '');
    setMemo(desk[h.id]?.memo || '');
  }, [h.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = h.confirmations;
  const send = () => {
    const t = draft.trim();
    if (!t) return;
    actOn(h, { note: t, seen: h.seenOn || today() });
    deskAct(h.id, { draft: undefined });
    setDraft('');
  };
  const set = (status: 'in progress' | 'resolved' | 'closed without action') => actOn(h, { status: h.status === status ? undefined : status, statusNote: undefined, seen: h.seenOn || today() });

  return (
    <div className="pl-rcard">
      <div className="pl-rcard__top">
        <span className="pl-lbl">report</span>
        <button type="button" className="pl-link" onClick={onClose}>
          close
        </button>
      </div>
      {p.none ? (
        <p className="pl-ph pl-ph--none pl-rcard__ph">no unit has taken a photo within 40 m of here yet</p>
      ) : (
        <img className="pl-ph pl-rcard__ph" src={p.src} alt={SHORT[h.tag] || h.tag} />
      )}
      <p className="pl-cap pl-rcard__phline">{p.none ? 'it rests on the riders’ word' : `a rider’s photo from here, faces and plates blurred${p.sample ? ' · sample' : ''}`}</p>
      <h2 className="pl-h1 pl-rcard__kind">{SHORT[h.tag] || h.tag}</h2>
      <p className="pl-body">{h.place}</p>
      <p className="pl-cap">
        pushed {pushedOn(h)} · {n} {n === 1 ? 'rider' : 'riders'} behind it
        {h.source === 'fixture' ? ' · sample' : ' · from this phone'}
      </p>
      {f ? (
        <button type="button" className="pl-rcard__place" onClick={() => onPlace(f.key)}>
          <span>
            <span className="pl-lbl">part of</span>
            <span className="pl-body pl-ink">{f.where}</span>
            <span className="pl-cap">
              {f.n} reports · {f.riders} riders
            </span>
          </span>
          <Chevron />
        </button>
      ) : null}

      <p className="pl-lbl pl-rcard__sec">where it stands</p>
      <ol className="pl-steps" aria-label={`where it stands: ${LADDER[Math.max(0, at)]?.w || rung}`}>
        {LADDER.map((x, i) => (
          <li key={x.r} className={i <= at ? 'pl-steps__on' : ''}>
            <StatusGlyph rung={i <= at ? x.r : 'sent'} />
            <span>{x.w}</span>
          </li>
        ))}
      </ol>
      {rung === 'closed' ? <p className="pl-cap">closed, no change</p> : null}

      <div className="pl-rcard__acts">
        <button type="button" className="pl-btn2 pl-btn--s" disabled={!!h.seenOn} onClick={() => actOn(h, { seen: today() })}>
          {h.seenOn ? `seen ${h.seenOn}` : 'mark seen'}
        </button>
        <button type="button" className="pl-btn2 pl-btn--s" onClick={() => actOn(h, { thumbs: h.thumbsOn ? undefined : today(), seen: h.seenOn || today() })}>
          {h.thumbsOn ? 'backed · undo' : 'back it'}
        </button>
      </div>
      <div className="pl-rcard__acts">
        <button type="button" className={h.status === 'in progress' ? 'pl-btn pl-btn--s' : 'pl-btn2 pl-btn--s'} onClick={() => set('in progress')}>
          being worked on
        </button>
        <button type="button" className={h.status === 'resolved' ? 'pl-btn pl-btn--s' : 'pl-btn2 pl-btn--s'} onClick={() => set('resolved')}>
          fixed
        </button>
        <button type="button" className={h.status === 'closed without action' ? 'pl-btn pl-btn--s' : 'pl-btn2 pl-btn--s'} onClick={() => set('closed without action')}>
          close, no change
        </button>
      </div>

      <p className="pl-lbl pl-rcard__sec">write to the riders</p>
      <textarea
        className="pl-input pl-input--area"
        rows={3}
        value={draft}
        placeholder="what the city is doing about it, in a line"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => deskAct(h.id, { draft: draft.trim() || undefined })}
      />
      <div className="pl-row pl-rcard__sendrow">
        <button type="button" className="pl-btn pl-btn--s" disabled={!draft.trim()} onClick={send}>
          send to {n === 1 ? 'the rider' : `the ${n} riders`}
        </button>
        <span className="pl-cap">it shows on their phones under “from the city”</span>
      </div>

      <p className="pl-lbl pl-rcard__sec">a note for the desk</p>
      <textarea className="pl-input pl-input--area" rows={2} value={memo} placeholder="riders never see this" onChange={(e) => setMemo(e.target.value)} onBlur={() => deskAct(h.id, { memo: memo.trim() || undefined })} />

      <p className="pl-lbl pl-rcard__sec">history</p>
      {events.map((e, i) => (
        <div key={i} className="pl-hist">
          <StatusGlyph rung={e.kind === 'thumbs' ? 'backed' : e.kind === 'fixed' ? 'fixed' : e.kind === 'closed' ? 'closed' : e.kind === 'working' ? 'working' : 'seen'} />
          <span>{e.text.replace(/^the city wrote: /, 'you wrote: ')}</span>
          <span className="pl-cap">
            {e.date}
            {e.h.citySample ? ' · sample' : ''}
          </span>
        </div>
      ))}
      {(h.earlierNotes || []).map((e, i) => (
        <div key={'e' + i} className="pl-hist">
          <StatusGlyph rung="seen" />
          <span>you wrote: {e.text}</span>
          <span className="pl-cap">{e.on}</span>
        </div>
      ))}
      <div className="pl-hist">
        <StatusGlyph rung="sent" />
        <span>pushed to the dashboard</span>
        <span className="pl-cap">{pushedOn(h)}</span>
      </div>
      <p className="pl-cap pl-rcard__fine">the city sees counts, never who reported.</p>
    </div>
  );
}
