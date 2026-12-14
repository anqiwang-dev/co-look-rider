import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LeafletPlate } from '../components/LeafletPlate';
import { Filmstrip } from '../components/Filmstrip';
import { Inspector } from '../components/Inspector';
import { RideSummary } from '../components/RideSummary';
import { EventInspector } from '../components/EventInspector';
import { RideList } from '../components/RideList';
import { OptionList } from '../components/OptionList';
import { TextLink } from '../components/TextLink';
import { useRideSelection } from '../data/useRides';

/* the phone composition of the rides screen: map, filmstrip, then the inspector in the page flow.
   same components as the desktop screen; only the arrangement changes. */
export function RidesPageMobile() {
  const navigate = useNavigate();
  const { ride, city, listItems, select, dismiss, time, setTime, selectedId, setSelectedId } = useRideSelection();
  const [layers, setLayers] = useState<string[]>([]);
  const [drawer, setDrawer] = useState(false);
  const [frames, setFrames] = useState(true);
  const L = { lidar: layers.includes('lidar sweep'), speed: layers.includes('speed'), heading: layers.includes('heading') };
  const ev = ride.events.find((e) => e.id === selectedId);

  const onAction = (a: string, e: { id: string }) => {
    if (a === 'dismiss as false alert') dismiss(e.id);
    else if (a === 'add to report') navigate('/reports');
  };

  if (drawer) {
    return (
      <div>
        <div style={{ padding: '8px 20px 0' }}>
          <TextLink active onClick={() => setDrawer(false)}>
            rides
          </TextLink>
        </div>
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
    );
  }

  return (
    <div>
      <div className="cl-row-inline" style={{ padding: '8px 20px 12px', alignItems: 'baseline', gap: '4px 20px' }}>
        <TextLink onClick={() => setDrawer(true)}>rides</TextLink>
        <span className="small" style={{ color: 'var(--ink-muted)' }}>
          {ride.date} · {ride.label}
        </span>
        <OptionList direction="row" multiple size="small" options={['lidar sweep', 'speed', 'heading']} value={layers} onChange={setLayers} label="layers" />
      </div>
      <LeafletPlate
        key={ride.id + '-' + city.view.join(',')}
        height="44vh"
        city={city}
        ride={ride}
        time={time}
        onScrub={setTime}
        selectedId={selectedId}
        onSelect={(e) => setSelectedId(e.id)}
        layers={L}
        padding={24}
      />
      <div style={{ padding: '6px 20px 0' }}>
        <TextLink quiet onClick={() => setFrames(!frames)}>
          {frames ? 'hide frames' : 'show frames'}
        </TextLink>
      </div>
      {frames ? (
        <div style={{ padding: '2px 20px 8px' }}>
          <Filmstrip ride={ride} time={time} onScrub={setTime} selectedId={selectedId} onSelect={(e) => setSelectedId(e.id)} thumbHeight={56} />
        </div>
      ) : null}
      <Inspector style={{ overflow: 'visible' }}>
        {ev ? (
          <div>
            <p style={{ marginBottom: 12 }}>
              <TextLink quiet onClick={() => setSelectedId(null)}>
                ride summary
              </TextLink>
            </p>
            <EventInspector event={ev} ride={ride} onScrub={setTime} onAction={onAction} onOpenHazard={() => navigate('/hazards/h-mass-marlborough-pothole')} />
          </div>
        ) : (
          <RideSummary ride={ride} />
        )}
      </Inspector>
    </div>
  );
}
