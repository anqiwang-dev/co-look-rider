import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ProgressLine } from '../components/ProgressLine';
import { EmptyLine } from '../components/EmptyLine';
import { addHazard, sendHazards, shortDate, shortLabel, useHazards, useRide } from '../mobile/store';
import { SHORT } from '../mobile/HazardPicker';
import { momentsOf } from '../mobile/moments';
import { suggestionsOf, sureLine } from './suggest';
import { Check, Chevron } from './glyphs';
import './pl.css';

/* report from this ride (the palantir version's review, with the reason on every row): the
   few places worth a report, ticked when the reading is sure enough, unticked when it is
   not; the rider ticks and unticks, and the button says how many go. one tap sends them to
   the city's dashboard, and the report tab opens on what was sent, with undo. */

/** "14:13" plus seconds, as a clock */
function later(start: string, s: number): string {
  const [h, m] = start.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return '';
  const t = h * 60 + m + Math.round(s / 60);
  return `${Math.floor(t / 60) % 24}:${String(t % 60).padStart(2, '0')}`;
}

export function PlReview({ rideId }: { rideId: string }) {
  const navigate = useNavigate();
  const { data, failed } = useRide(rideId);
  const hazards = useHazards();
  const list = useMemo(() => (data ? suggestionsOf(data.ride, data.city) : []), [data]);
  const total = useMemo(() => (data ? momentsOf(data.ride).length : 0), [data]);
  // a suggestion already in your reports from this ride: sent, or waiting to be sent
  const filed = useMemo(() => new Map(hazards.filter((h) => h.rideId === rideId && h.eventId).map((h) => [h.eventId as string, h])), [hazards, rideId]);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const isSent = (id: string) => !!filed.get(id)?.sentOn;
  const on = (id: string, sure: string) => (isSent(id) ? false : picked[id] ?? sure !== 'low');

  if (failed) return <EmptyLine>this ride could not be opened.</EmptyLine>;
  if (!data) return <ProgressLine />;
  const { ride } = data;
  const chosen = list.filter((s) => on(s.id, s.sure));
  const open = list.filter((s) => !isSent(s.id));

  const send = () => {
    if (!chosen.length) return;
    const ids = chosen.map((s) => {
      const had = filed.get(s.id);
      if (had) return had.id;
      return addHazard({
        tag: s.kind,
        place: s.place,
        confirmations: 1,
        source: 'ride',
        rideId: ride.id,
        eventId: s.id,
        t: s.m.e.t,
        date: shortDate(ride.date),
        still: s.still || undefined,
        reading: s.m.read.headline,
        lat: s.lat,
        lon: s.lon,
      }).id;
    });
    const sent = sendHazards(ids, 'dashboard');
    navigate(`/m/report?sent=${sent.id}`, { replace: true });
  };

  return (
    <div className="pl pl-phone pl-review">
      <button type="button" className="pl-back" onClick={() => navigate(`/m/rides/${ride.id}`)}>
        <Chevron dir="left" /> ride
      </button>
      <p className="pl-lbl pl-review__ride">
        {shortLabel(ride.label)} · {shortDate(ride.date)}
      </p>
      <h1 className="pl-h1">report from this ride</h1>

      <div className="pl-well pl-review__sum">
        <p className="pl-h3">
          {list.length} of {total} moments look worth reporting
        </p>
        <p className="pl-body pl-muted">
          basis: the whole ride, {ride.start} to {later(ride.start, ride.durationS)}
          <br />
          confidence: {sureLine(list) || 'none'}
        </p>
      </div>

      {list.length ? (
        <>
          <div className="pl-review__head pl-lbl" aria-hidden>
            <span>suggested</span>
            <span>confidence</span>
            <span>send</span>
          </div>
          <ul className="pl-review__list">
            {list.map((s) => {
              const sent = isSent(s.id);
              const checked = on(s.id, s.sure);
              return (
                <li key={s.id} className={`pl-review__row${checked || sent ? '' : ' pl-review__row--off'}`}>
                  {s.still ? <img className="pl-ph pl-review__ph" src={s.still} alt={SHORT[s.kind] || s.kind} /> : <span className="pl-ph pl-review__ph pl-ph--none">no photo</span>}
                  <span className="pl-review__text">
                    <span className="pl-h3">{SHORT[s.kind] || s.kind}</span>
                    <span className="pl-body pl-muted">{s.place}</span>
                    <span className="pl-cap pl-review__why">{s.why}</span>
                  </span>
                  <span className="pl-body pl-review__sure">{s.sure}</span>
                  {sent ? (
                    <span className="pl-cap pl-review__sent">sent</span>
                  ) : (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      aria-label={`send ${SHORT[s.kind] || s.kind} at ${s.place}`}
                      className={`pl-check${checked ? ' pl-check--on' : ''}`}
                      onClick={() => setPicked({ ...picked, [s.id]: !checked })}
                    >
                      {checked ? <Check /> : null}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="pl-body pl-muted pl-review__none">nothing on this ride looks worth a report. you can still add one by hand from the report tab.</p>
      )}

      <div className="pl-review__foot">
        <div className="pl-row">
          <button type="button" className="pl-btn pl-btn--grow" disabled={!chosen.length} onClick={send}>
            {chosen.length ? `send ${chosen.length} to the city` : open.length ? 'tick one to send' : 'all of these are sent'}
          </button>
          <button type="button" className="pl-btn2" onClick={() => navigate(`/m/rides/${ride.id}`)}>
            not now
          </button>
        </div>
        <p className="pl-cap">to the city of cambridge, transportation. faces and plates are blurred before it leaves your phone.</p>
      </div>
    </div>
  );
}
