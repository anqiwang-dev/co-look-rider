import { useEffect, useState } from 'react';
import { MapPlate } from '../components/MapPlate';
import { OptionList } from '../components/OptionList';
import type { City } from '../data/types';
import { sampleRide } from '../data/fixtures';
import { rideKit } from '../data/rideKit';

export function MapPlateSection() {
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
      <MapPlate height={600} time={time} onScrub={setTime} selectedId={selectedId} onSelect={(e) => setSelectedId(e.id)} layers={L} />
      <p className="cl-caption" style={{ padding: '8px 32px' }}>
        the schematic back bay plate with the fixture ride. drawn, not surveyed.
      </p>
      {realPlate ? (
        <div style={{ paddingTop: 16 }}>
          <MapPlate height={600} city={realPlate} ride={null} />
          <p className="cl-caption" style={{ padding: '8px 32px' }}>
            the real plate from building footprints, plain. rides land on it when real rides upload (phase 8).
          </p>
        </div>
      ) : (
        <p className="cl-caption" style={{ padding: '8px 32px' }}>
          no real plate found. run node scripts/build-plate.mjs to fetch one into public/plates.
        </p>
      )}
    </div>
  );
}
