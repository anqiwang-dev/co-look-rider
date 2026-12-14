import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { City, Ride } from '../data/types';
import { EmptyLine } from '../components/EmptyLine';
import { ProgressLine } from '../components/ProgressLine';
import { loadPlate, loadRide, mmss, shortDate, shortLabel, useRideIndex, type RideEntry } from './store';
import { RideThumb } from './RideMap';
import { MeFace, MeName } from './Faces';
import { SHORT } from './HazardPicker';
import { closestPass, highlightsOf, momentsOf } from './moments';
import './fix-rides.css';

// the rides already loaded this visit: coming back from a ride, the list is whole at once,
// so it can come back to where you were in it (dec 13 walk)
const seen: Record<string, { ride: Ride; city: City }> = {};

/* home: your rides as strava's feed lists activities (anqi's call, nov 27), in co-look's
   purple. the totals from the unit first, then one block per ride: you and when, its name,
   three figures, its map, and the closest thing that came near. a ride opens when tapped. */
export function RidesFeed() {
  const navigate = useNavigate();
  const list = useRideIndex();
  const [loaded, setLoaded] = useState<Record<string, { ride: Ride; city: City }>>(() => ({ ...seen }));

  useEffect(() => {
    if (!list) return;
    let on = true;
    list.forEach((e) => {
      if (seen[e.id]) return;
      Promise.all([loadRide(e.id), loadPlate(e.fixture ? undefined : e.plate)])
        .then(([ride, city]) => {
          seen[e.id] = { ride, city };
          if (on) setLoaded((m) => ({ ...m, [e.id]: { ride, city } }));
        })
        .catch(() => {});
    });
    return () => {
      on = false;
    };
  }, [list]);

  if (!list) return <ProgressLine />;
  if (!list.length) return <EmptyLine>no rides yet. your first upload will appear here.</EmptyLine>;

  const real = list.filter((e) => !e.fixture);
  const km = real.reduce((a, e) => a + e.distanceKm, 0);
  // the same counts each ride's own page shows, once its moments are read (an alert in the
  // same second as a flag is the flag); the index's until then
  const counts = (e: RideEntry) => {
    const d = loaded[e.id];
    if (!d) return { noticed: e.alerts, flags: e.confirms };
    const ms = momentsOf(d.ride);
    const f = ms.filter((m) => m.flag).length;
    return { noticed: ms.length - f, flags: f };
  };
  const alerts = real.reduce((a, e) => a + counts(e).noticed, 0);
  const flags = real.reduce((a, e) => a + counts(e).flags, 0);

  return (
    <div className="cl-sv cl-sv--feed">
      <section className="cl-sv-panel cl-sv-head">
        <h1 className="heading cl-sv-title">your rides</h1>
        {real.length ? (
          <>
            <p className="cl-sv-label cl-sv-sub">from the unit. last upload {shortDate(real[0].date)}.</p>
            <div className="cl-sv-grid cl-sv-grid--four">
              <Stat label={real.length === 1 ? 'ride' : 'rides'} value={`${real.length}`} />
              <Stat label="km" value={km.toFixed(1)} />
              <Stat label="noticed" value={`${alerts}`} />
              <Stat label="flags" value={`${flags}`} accent={flags > 0} />
            </div>
          </>
        ) : null}
      </section>

      {list.map((e) => (
        <Activity key={e.id} entry={e} data={loaded[e.id]} onOpen={() => navigate('/m/rides/' + e.id)} />
      ))}

      <section className="cl-sv-feed__foot">
        <p className="meta cl-sv-label">maps: data © openstreetmap contributors.</p>
      </section>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <span className="cl-sv-stat">
      <span className="cl-sv-label">{label}</span>
      <span className={accent ? 'cl-sv-stat__v cl-sv-stat__v--accent' : 'cl-sv-stat__v'}>{value}</span>
    </span>
  );
}

/** one ride, as one strava activity in the feed: what it held under its name, as strava
 *  puts an activity's highlights (dec 13 walk), counted by place as the ride's page does */
function Activity({ entry, data, onOpen }: { entry: RideEntry; data?: { ride: Ride; city: City }; onOpen: () => void }) {
  const ms = data ? momentsOf(data.ride) : null;
  const near = ms ? closestPass(ms)?.near ?? null : null;
  const hl = ms ? highlightsOf(ms) : [];
  const flagN = ms ? ms.filter((m) => m.flag).length : entry.confirms;
  const noticed = ms ? ms.length - flagN : entry.alerts;
  return (
    <button type="button" className="cl-sv-panel cl-sv-card" onClick={onOpen} aria-label={`open the ride on ${entry.date}, ${shortLabel(entry.label)}`}>
      <span className="cl-sv-who">
        <MeFace />
        <span className="cl-sv-who__text">
          <MeName />
          <span className="cl-sv-label">
            {entry.date}
            {data ? ` at ${data.ride.start}` : ''}
            {entry.fixture ? ' · sample ride' : ''}
          </span>
        </span>
      </span>
      <span className={hl.length ? 'heading cl-sv-title cl-sv-title--tight' : 'heading cl-sv-title'}>{shortLabel(entry.label)}</span>
      {hl.length ? <span className="cl-sv-hl cl-sv-hl--card">{hl.map((h) => `${SHORT[h.kind] || h.kind} ${h.n}`).join(' · ')}</span> : null}
      <span className="cl-sv-grid">
        <Stat label="distance" value={`${entry.distanceKm} km`} />
        <Stat label="time" value={data ? mmss(data.ride.durationS) : ''} />
        <Stat label="flags" value={`${flagN}`} accent={flagN > 0} />
      </span>
      <span className="cl-sv-card__map">
        {data ? <RideThumb ride={data.ride} city={data.city} /> : <span className="cl-sv-thumb" style={{ height: 190 }} />}
      </span>
      <span className="cl-sv-card__foot">
        {near !== null ? (
          <>
            closest car <b className="cl-sv-accent">{near.toFixed(1)} m</b> ·{' '}
          </>
        ) : null}
        {noticed} noticed
      </span>
    </button>
  );
}
