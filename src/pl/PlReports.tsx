import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MyMap } from './MyMap';
import { isMine, photoOf, sendHazards, sendTitle, unsend, useAllHazards, useSends, type Send } from '../mobile/store';
import { SHORT } from '../mobile/HazardPicker';
import { cityEvents, type CityEvent, type WithCity } from '../mobile/cityActs';
import { Chevron, Status, StatusGlyph, type Rung } from './glyphs';
import { rungOf, rowsOf, riders, useCity } from './useCity';
import './pl.css';

/* your reports (the palantir version's status screen, on the real store). dec 14, late
   (anqi: "the report tab has far too many words, you cannot tell what is going on"): the map
   of what you reported as photo bubbles; one button that sends what is new; your last three
   sends, each with where it stands; and the one thing the city said last. nothing else. */

const ORDER: Rung[] = ['new', 'sent', 'seen', 'backed', 'working', 'fixed', 'closed'];
const furthest = (hs: WithCity[]): Rung => hs.reduce<Rung>((b, h) => (ORDER.indexOf(rungOf(h)) > ORDER.indexOf(b) ? rungOf(h) : b), 'sent');

const EVENT_RUNG: Record<CityEvent['kind'], Rung> = { seen: 'seen', thumbs: 'backed', note: 'seen', working: 'working', fixed: 'fixed', closed: 'closed' };

export function PlReports() {
  const navigate = useNavigate();
  const [q] = useSearchParams();
  const all = useAllHazards();
  const sends = useSends();
  const city = useCity();
  const mine = useMemo(() => all.filter((h) => isMine(h) && !h.removed), [all]);
  const fresh = mine.filter((h) => !h.sentOn && !h.letterOn);
  const sent = mine.filter((h) => !!h.sentOn);
  const byId = useMemo(() => new Map(all.map((h) => [h.id, h])), [all]);
  const justSent = q.get('sent') ? sends.find((s) => s.id === q.get('sent') && !s.sample) || null : null;

  // what the city said, newest first: three lines
  const events = useMemo(() => cityEvents(sent).slice(0, 1), [sent]);

  // the place your latest sent report joined at the city, if co-look grouped it into one
  const joined = useMemo(() => {
    if (!city.ai) return null;
    const latest = [...sent].sort((a, b) => (b.sentOn || '').localeCompare(a.sentOn || ''));
    for (const h of latest) {
      const f = city.ai.picks.find((x) => x.ids.includes(h.id)) || city.ai.all.find((x) => x.ids.includes(h.id));
      if (f) {
        const hs = rowsOf(f, city.byId);
        return { f, n: hs.length, riders: riders(hs) };
      }
    }
    return null;
  }, [city.ai, city.byId, sent]);

  const sendAll = () => {
    if (!fresh.length) return;
    const s = sendHazards(
      fresh.map((h) => h.id),
      'dashboard',
    );
    navigate(`/m/report?sent=${s.id}`, { replace: true });
  };

  const samples = sends.slice(0, 3).filter((x) => x.sample).length;
  const said = events[0];
  const saidPhoto = said ? photoOf(said.h) : null;
  return (
    <div className="pl pl-reports pl-reports--calm">
      <div className="pl-reports__map">
        <MyMap hazards={mine} fresh={fresh.map((h) => h.id)} onSelect={(id) => navigate(`/m/map?open=${id}`)} height="300px" />
      </div>
      <div className="pl-phone">
        <div className="pl-reports__head">
          <h1 className="pl-h1 pl-h1--big">reports</h1>
          <button type="button" className="pl-add" onClick={() => navigate('/m/report?manual=1')} aria-label="add a report by hand">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
              <path d="M8 2.5v11M2.5 8h11" />
            </svg>
          </button>
        </div>

        {justSent ? (
          <div className="pl-undo" role="status">
            <span>sent {justSent.ids.length} · +{justSent.ids.length * 10} points</span>
            <button
              type="button"
              className="pl-link"
              onClick={() => {
                unsend(justSent.id);
                navigate('/m/report', { replace: true });
              }}
            >
              undo
            </button>
          </div>
        ) : null}

        {fresh.length ? (
          <div className="pl-reports__go">
            <button type="button" className="pl-btn pl-btn--grow pl-btn--big" onClick={sendAll}>
              send {fresh.length} new to the city
            </button>
            <button type="button" className="pl-link pl-reports__choose" onClick={() => navigate('/m/report?classic=1')}>
              choose which
            </button>
          </div>
        ) : null}

        {sends.length ? (
          <div className="pl-sec">
            <p className="pl-lbl pl-sec__lbl pl-row" style={{ justifyContent: 'space-between' }}>
              <span>sent</span>
              {samples ? <span className="pl-cap">sample</span> : null}
            </p>
            <div className="pl-cardlist">
              {sends.slice(0, 3).map((x) => (
                <SendLine key={x.id} s={x} byId={byId} onOpen={() => navigate(`/m/map?open=${x.ids[0]}`)} />
              ))}
            </div>
          </div>
        ) : null}

        {said ? (
          <button type="button" className="pl-said" onClick={() => (joined ? navigate(`/city?place=${encodeURIComponent(joined.f.key)}`) : navigate(`/m/map?open=${said.h.id}`))}>
            {saidPhoto && !saidPhoto.none ? <img className="pl-said__ph" src={saidPhoto.src} alt="" /> : null}
            <span className="pl-said__text">
              <span className="pl-cap">the city</span>
              <span className="pl-body pl-ink">{said.kind === 'note' ? `“${said.h.cityNote}”` : said.text.replace(/:.*$/, '')}</span>
            </span>
            <StatusGlyph rung={EVENT_RUNG[said.kind]} />
            <Chevron />
          </button>
        ) : null}
      </div>
    </div>
  );
}

function SendLine({ s, byId, onOpen }: { s: Send; byId: Map<string, WithCity>; onOpen: () => void }) {
  const hs = s.ids.map((id) => byId.get(id)).filter(Boolean) as WithCity[];
  const t = sendTitle(s, hs);
  const pics = hs.map((h) => photoOf(h)).filter((p) => !p.none).map((p) => p.src);
  const rung = s.pending ? null : furthest(hs);
  const kind = hs.length ? SHORT[hs[0].tag] || hs[0].tag : t.title;
  return (
    <button type="button" className="pl-send" onClick={onOpen}>
      {pics.length ? <img className="pl-ph pl-send__ph" src={pics[0]} alt="" /> : <span className="pl-ph pl-send__ph pl-ph--none" />}
      <span className="pl-send__text">
        <span className="pl-h3">
          {kind}
          {hs.length > 1 ? <span className="pl-muted"> +{hs.length - 1}</span> : null}
        </span>
        {rung ? <Status rung={rung} /> : <span className="pl-cap">in a letter</span>}
      </span>
      <span className="pl-cap pl-send__date">{s.date}</span>
    </button>
  );
}
