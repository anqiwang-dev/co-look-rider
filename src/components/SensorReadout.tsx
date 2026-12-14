import type { Readout } from '../data/types';
import { sampleRide } from '../data/fixtures';
import { cx } from '../lib/util';
import { SummaryList } from './SummaryList';

export interface SensorReadoutProps {
  readout?: Readout;
  /** appended rows, e.g. imu tilt when the ride carries a trace */
  extra?: { label: string; value: string | number }[];
  className?: string;
}

export function SensorReadout({ readout = sampleRide.events[0].readout, extra = [], className }: SensorReadoutProps) {
  return (
    <SummaryList
      className={cx('cl-sum--tight', className)}
      items={[
        { label: 'speed', value: readout.speed + ' km/h' },
        { label: 'closest', value: readout.closest + ' m' },
        { label: 'bearing', value: readout.bearing },
        { label: 'jolt', value: readout.jolt + ' g' },
        ...extra,
      ]}
    />
  );
}
