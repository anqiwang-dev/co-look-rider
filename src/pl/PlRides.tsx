import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { City, Ride } from '../data/types';
import { EmptyLine } from '../components/EmptyLine';
import { ProgressLine } from '../components/ProgressLine';
import { loadPlate, loadRide, mmss, shortDate, shortLabel, useHazards, useRideIndex, type RideEntry } from '../mobile/store';
import { RideThumb } from '../mobile/RideMap';
import { MeName } from '../mobile/Faces';
import { SHORT } from '../mobile/HazardPicker';
import { closestPass, highlightsOf, momentsOf } from '../mobile/moments';
import { suggestionsOf } from './suggest';
import { Chevron, StatusGlyph } from './glyphs';
import './pl.css';

/* your rides, in the new structure (dec 14, anqi: "build the whole interface"): what the
   unit has recorded in four figures, then one card per ride: when, its name, three figures,
   its route, every moment in one line, and what is still worth a report with the way to
   review it. the ride opens when its card is tapped; the review opens from its own line. */

// the rides already read this visit, so coming back the list is whole at once
const seen: Record<string, { ride: Ride; city: City }> = {};

export function PlRides() {
  const navigate = useNavigate();
  const list = useRideIndex();
  const hazards = useHazards();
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

  // a suggestion is done once it is in your reports from that ride
  const filed = useMemo(() => new Set(hazards.filter((h) => h.rideId && h.eventId).map((h) => `${h.rideId}|${h.eventId}`)), [hazards]);

  if (!list) return <ProgressLine />;
  if (!list.length) return <EmptyLine>no rides yet. your first upload will appear here.</EmptyLine>;

  const real = list.filter((e) => !e.fixture);
  const km = real.reduce((a, e) => a + e.distanceKm, 0);
  const momentsN = real.reduce((a, e) => a + (loaded[e.id] ? momentsOf(loaded[e.id].ride).length : e.alerts + e.confirms), 0);
  const flagsN = real.reduce((a, e) => a + (loaded[e.id] ? momentsOf(loaded[e.id].ride).filter((m) => m.flag).length : e.confirms), 0);

  return (
    <div className="pl pl-phone pl-rides">
      <h1 className="pl-h1 pl-h1--big">your rides</h1>
      <p className="pl-cap pl-rides__sub">{real.length ? `from the unit · last upload ${shortDate(real[0].date)}` : 'only the sample ride so far'}</p>

      {real.length ? (
        <div className="pl-card pl-rides__figs">
          <Fig label={real.length === 1 ? 'ride' : 'rides'} value={`${real.length}`} />
          <Fig label="km" value={km.toFixed(1)} />
          <Fig label="moments" value={`${momentsN}`} />
          <Fig label="flags" value={`${flagsN}`} />
        </div>
      ) : null}

      {list.map((e) => (
        <RideCard key={e.id} entry={e} data={loaded[e.id]} filed={filed} onOpen={() => navigate('/m/rides/' + e.id)} onReview={() => navigate('/m/report?ride=' + e.id)} />
      ))}

      <p className="pl-cap pl-rides__foot">maps: data © openstreetmap contributors.</p>
    </div>
  );
}

function Fig({ label, value }: { label: string; value: string }) {
  return (
    <span className="pl-fig">
      <span className="pl-lbl">{label}</span>
      <span className="pl-num">{value}</span>
    </span>
  );
}

function RideCard({ entry, data, filed, onOpen, onReview }: { entry: RideEntry; data?: { ride: Ride; city: City }; filed: Set<string>; onOpen: () => void; onReview: () => void }) {
  const ms = useMemo(() => (data ? momentsOf(data.ride) : null), [data]);
  const sugg = useMemo(() => (data ? suggestionsOf(data.ride, data.city) : null), [data]);
  const near = ms ? closestPass(ms)?.near ?? null : null;
  const hl = ms ? highlightsOf(ms) : [];
  const flagN = ms ? ms.filter((m) => m.flag).length : entry.confirms;
  const open = sugg ? sugg.filter((s) => !filed.has(`${entry.id}|${s.id}`)) : null;
  const done = sugg ? sugg.length - (open?.length || 0) : 0;

  return (
    <article className="pl-card pl-ridecard">
      <button type="button" className="pl-ridecard__open" onClick={onOpen} aria-label={`open the ride on ${entry.date}, ${shortLabel(entry.label)}`}>
        <span className="pl-cap">
          {shortDate(entry.date)}
          {data ? ` · ${data.ride.start}` : ''} · <MeName />
          {entry.fixture ? ' · sample ride' : ''}
        </span>
        <span className="pl-h2 pl-ridecard__name">{shortLabel(entry.label)}</span>
        <span className="pl-ridecard__figs">
          <span>
            <span className="pl-lbl">distance</span>
            <span className="pl-ridecard__v">
              {entry.distanceKm}
              <span className="pl-unit">km</span>
            </span>
          </span>
          <span>
            <span className="pl-lbl">time</span>
            <span className="pl-ridecard__v">{data ? mmss(data.ride.durationS) : ' '}</span>
          </span>
          <span>
            <span className="pl-lbl">closest car</span>
            <span className="pl-ridecard__v">
              {near !== null ? (
                <>
                  {near.toFixed(1)}
                  <span className="pl-unit">m</span>
                </>
              ) : (
                <span className="pl-muted">none</span>
              )}
            </span>
          </span>
        </span>
        <span className="pl-ridecard__map">{data ? <RideThumb ride={data.ride} city={data.city} height={150} /> : <span className="cl-sv-thumb" style={{ height: 150 }} />}</span>
        <span className="pl-ridecard__line">
          <span className="pl-body">
            {ms ? ms.length : entry.alerts + entry.confirms} moments
            {hl.length ? ` · mostly ${SHORT[hl[0].kind] || hl[0].kind}` : ''}
          </span>
          <span className="pl-cap">
            {flagN} {flagN === 1 ? 'flag' : 'flags'}
          </span>
        </span>
      </button>
      {open && open.length ? (
        <button type="button" className="pl-ridecard__worth" onClick={onReview}>
          <span className="pl-ridecard__dot" aria-hidden />
          <span className="pl-body pl-ink">
            {open.length} {open.length === 1 ? 'looks' : 'look'} worth reporting
          </span>
          <span className="pl-link">
            review <Chevron />
          </span>
        </button>
      ) : sugg && sugg.length ? (
        <p className="pl-ridecard__worth pl-ridecard__worth--done">
          <StatusGlyph rung="sent" />
          <span className="pl-body">
            {done === 1 ? 'its one report is' : `all ${done} reports are`} in your reports
          </span>
        </p>
      ) : null}
    </article>
  );
}
