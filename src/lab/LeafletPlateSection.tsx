import { useEffect, useState } from 'react';
import { LeafletPlate } from '../components/LeafletPlate';
import { OptionList } from '../components/OptionList';
import type { City } from '../data/types';
import { sampleRide } from '../data/fixtures';
import { rideKit } from '../data/rideKit';

export function LeafletPlateSection() {
  const k = rideKit(sampleRide);
  const [time, setTime] = useState(k.events[7].t);
  const [selectedId, setSelectedId] = useState<string | null>(k.events[7].id);
  const [layers, setLayers] = useState<string[]>([]);
  const L = { lidar: layers.includes('lidar sweep'), speed: layers.includes('speed'), heading: layers.includes('heading') };

  const [realPlate, setRealPlate] = useState<City | null>(null);
  useEffect(() => {
    let on = true;
    fetch('/plates/backbay.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => on && setRealPlate(c))
      .catch(() => on && setRealPlate(null));
    return () => {
      on = false;
    };
  }, []);

  return (
    <div>
      <div className="cl-row-inline" style={{ padding: '12px 32px' }}>
        <OptionList direction="row" multiple options={['lidar sweep', 'speed', 'heading']} value={layers} onChange={setLayers} label="layers" />
      </div>
      <LeafletPlate height={600} time={time} onScrub={setTime} selectedId={selectedId} onSelect={(e) => setSelectedId(e.id)} layers={L} />
      <p className="cl-caption" style={{ padding: '8px 32px' }}>
        the same plate drawn over the gesture engine: inertial pan, continuous wheel and pinch zoom, no tiles, no chrome. compare with the mapplate section above.
      </p>
      {realPlate ? (
        <div style={{ paddingTop: 16 }}>
          <LeafletPlate height={600} city={realPlate} ride={null} />
          <p className="cl-caption" style={{ padding: '8px 32px' }}>
            the real back bay footprints on the gesture engine.
          </p>
        </div>
      ) : null}
    </div>
  );
}
