import { LidarSweep } from '../components/LidarSweep';
import { sampleRide } from '../data/fixtures';
import { rideKit } from '../data/rideKit';

export function LidarSweepSection() {
  const k = rideKit(sampleRide);
  const evs = [sampleRide.events[6], sampleRide.events[7], sampleRide.events[10]];
  return (
    <div className="cl-pad cl-row-inline" style={{ gap: 40 }}>
      {evs.map((e) => (
        <div key={e.id} className="cl-stack" style={{ gap: 4 }}>
          <LidarSweep scan={e.scan} heading={k.headingGrid(e.t)} size={112} />
          <p className="cl-caption">{(e.tag || 'system alert') + ' · ' + e.readout.closest + ' m'}</p>
        </div>
      ))}
    </div>
  );
}
