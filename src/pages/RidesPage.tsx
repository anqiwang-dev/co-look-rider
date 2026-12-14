import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LeafletPlate } from '../components/LeafletPlate';
import { Filmstrip } from '../components/Filmstrip';
import { SensorStrips } from '../components/SensorStrips';
import { Inspector } from '../components/Inspector';
import { RideSummary } from '../components/RideSummary';
import { EventInspector } from '../components/EventInspector';
import { RideList } from '../components/RideList';
import { OptionList } from '../components/OptionList';
import { TextLink } from '../components/TextLink';
import { useRideSelection } from '../data/useRides';
import { useMediaQuery, MOBILE_QUERY } from '../lib/useMediaQuery';
import { RidesPageMobile } from './RidesPageMobile';

const NAV_H = 50;
const BAR_H = 40;
const STRIP_H = 176;
/* lidargram (72) + seen, lean, imu and speed rows (26 each) + gaps + margin */
const STRIPS_H = 212;
const TOGGLE_H = 24;

/* the rides screen: map, filmstrip and inspector share one playhead. screens 1 to 5 of the brief.
   under the breakpoint the phone composition takes over; this desktop layout is untouched by it. */
export function RidesPage() {
  const mobile = useMediaQuery(MOBILE_QUERY);
  if (mobile) return <RidesPageMobile />;
  return <RidesPageDesktop />;
}

function RidesPageDesktop() {
  const navigate = useNavigate();
  const { ride, city, listItems, select, dismiss, time, setTime, selectedId, setSelectedId } = useRideSelection();
  const [layers, setLayers] = useState<string[]>([]);
  const [drawer, setDrawer] = useState(false);
  const [frames, setFrames] = useState(true);
  const L = { lidar: layers.includes('lidar sweep'), speed: layers.includes('speed'), heading: layers.includes('heading') };
  const ev = ride.events.find((e) => e.id === selectedId);
  const mapH = `calc(100vh - ${NAV_H + BAR_H + TOGGLE_H + (frames ? STRIP_H + STRIPS_H : 0)}px)`;

  const onAction = (a: string, e: { id: string }) => {
    if (a === 'dismiss as false alert') dismiss(e.id);
    else if (a === 'add to report') navigate('/reports');
  };

  return (
    <div>
      <div className="cl-row-inline" style={{ height: BAR_H, padding: '0 32px', alignItems: 'baseline', gap: '0 32px' }}>
        <TextLink active={drawer} onClick={() => setDrawer(!drawer)}>
          rides
        </TextLink>
        <span className="small" style={{ color: 'var(--ink-muted)' }}>
          {ride.date} · {ride.label}
        </span>
        <OptionList direction="row" multiple options={['lidar sweep', 'speed', 'heading']} value={layers} onChange={setLayers} label="layers" />
      </div>
      <div style={{ position: 'relative', height: mapH }}>
        <LeafletPlate
          key={ride.id + '-' + city.view.join(',')}
          height="100%"
          city={city}
          ride={ride}
          speedMode="ramp"
          time={time}
          onScrub={setTime}
          selectedId={selectedId}
          onSelect={(e) => setSelectedId(e.id)}
          layers={L}
          insetRight={320}
        />
        <Inspector style={{ position: 'absolute', top: 0, right: 0, height: '100%' }}>
          {ev ? (
            <div>
              <p style={{ marginBottom: 12 }}>
                <TextLink quiet onClick={() => setSelectedId(null)}>
                  ride summary
                </TextLink>
              </p>
              <EventInspector
                event={ev}
                ride={ride}
                time={time}
                onScrub={setTime}
                onSelectEvent={(e) => {
                  setSelectedId(e.id);
                  setTime(e.t);
                }}
                onAction={onAction}
                onOpenHazard={() => navigate('/hazards/h-mass-marlborough-pothole')}
              />
            </div>
          ) : (
            <RideSummary
              ride={ride}
              time={time}
              onScrub={setTime}
              onOpenEvent={(e) => {
                setTime(e.t);
                setSelectedId(e.id);
              }}
            />
          )}
        </Inspector>
        {drawer ? (
          <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0 }}>
            <RideList
              rides={listItems}
              currentId={ride.id}
              uploading
              onSelect={(r) => {
                select(r.id);
                setDrawer(false);
              }}
            />
          </div>
        ) : null}
      </div>
      <div style={{ height: TOGGLE_H, padding: '4px 32px 0' }}>
        <TextLink quiet onClick={() => setFrames(!frames)}>
          {frames ? 'hide frames' : 'show frames'}
        </TextLink>
      </div>
      {frames ? (
        <div style={{ padding: '0 32px' }}>
          <Filmstrip ride={ride} time={time} onScrub={setTime} selectedId={selectedId} onSelect={(e) => setSelectedId(e.id)} speedLine={false} />
          <SensorStrips ride={ride} time={time} onScrub={setTime} />
        </div>
      ) : null}
    </div>
  );
}
