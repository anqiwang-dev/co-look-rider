import type { Ride, RideEvent } from '../data/types';
import { rideKit } from '../data/rideKit';
import { sampleRide } from '../data/fixtures';
import { cx } from '../lib/util';
import { SummaryList } from './SummaryList';
import { StatStrip } from './StatStrip';
import { TextLink } from './TextLink';
import { MomentView } from './MomentView';
import './RideSummary.css';

export interface RideSummaryProps {
  ride?: Ride;
  typical?: { alertsPerMi: number; confirmsPerMi: number; closest: number };
  /** seek the shared playhead and open an event, from the flag list */
  onOpenEvent?: (event: RideEvent) => void;
  /** shared playhead; shows the live moment view when provided */
  time?: number;
  onScrub?: (seconds: number) => void;
  className?: string;
}

export function RideSummary({ ride = sampleRide, typical = { alertsPerMi: 3.1, confirmsPerMi: 1.2, closest: 0.9 }, onOpenEvent, time, onScrub, className }: RideSummaryProps) {
  const kit = rideKit(ride);
  const alerts = ride.events.filter((e) => e.kind === 'alert').length;
  const confs = ride.events.filter((e) => e.kind === 'confirm').length;
  const shared = ride.events.filter((e) => e.shared).length;
  const mi = ride.distanceKm / 1.609;
  const closest = Math.min(...ride.events.map((e) => e.readout.closest));
  const flags = ride.events.filter((e) => e.kind === 'confirm');
  const still = (id: string) => ride.media?.stills.find((s) => s.id === id)?.src;
  return (
    <div className={cx('cl-ridesum', className)}>
      {ride.media && time != null ? (
        <MomentView ride={ride} time={time} onScrub={onScrub} onSelectEvent={onOpenEvent} className="cl-ridesum__frame" />
      ) : ride.media?.thumbs.length ? (
        <img className="cl-ridesum__frame" src={ride.media.thumbs[0]} alt="start of ride" />
      ) : null}
      <p className="subheading cl-ridesum__title">{ride.label}</p>
      <SummaryList
        items={[
          { label: 'date', value: ride.date },
          { label: 'time', value: kit.clock(0, false) + ' to ' + kit.clock(kit.dur, false) },
          { label: 'distance', value: ride.distanceKm + ' km' },
          { label: 'duration', value: Math.round(kit.dur / 60) + ' min' },
          { label: 'average speed', value: ((ride.distanceKm / kit.dur) * 3600).toFixed(1) + ' km/h' },
          { label: 'alerts', value: alerts },
          { label: 'confirmations', value: confs },
          { label: 'shared hazards touched', value: shared },
        ]}
      />
      <StatStrip
        className="cl-ridesum__stat"
        items={[
          { label: 'alerts / mi', value: (alerts / mi).toFixed(1), typical: typical.alertsPerMi },
          { label: 'confirms / mi', value: (confs / mi).toFixed(1), typical: typical.confirmsPerMi },
          { label: 'closest pass', value: closest + ' m', typical: typical.closest + ' m' },
        ]}
      />
      {flags.length ? (
        <div className="cl-ridesum__flags">
          <p className="small cl-ridesum__flags-label">moments you flagged</p>
          {flags.map((e) => (
            <p key={e.id} className="cl-ridesum__flag">
              {still(e.id) ? <img src={still(e.id)} alt="" onClick={() => onOpenEvent && onOpenEvent(e)} /> : null}
              <TextLink onClick={() => onOpenEvent && onOpenEvent(e)}>{kit.clock(e.t)}</TextLink>
              <span className="small">{e.place}</span>
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
