import { SensorReadout } from '../components/SensorReadout';
import { sampleRide } from '../data/fixtures';

export function SensorReadoutSection() {
  return (
    <div className="cl-pad">
      <SensorReadout readout={sampleRide.events[6].readout} />
    </div>
  );
}
