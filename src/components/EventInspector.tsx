import { useEffect, useState } from 'react';
import type { Ride, RideEvent } from '../data/types';
import { rideKit } from '../data/rideKit';
import { sampleRide } from '../data/fixtures';
import { TAGS } from '../data/tags';
import { cx, clamp } from '../lib/util';
import { TextLink } from './TextLink';
import { TextInput } from './TextInput';
import { OptionList } from './OptionList';
import { PlaceholderFrame } from './PlaceholderFrame';
import { LidarSweep } from './LidarSweep';
import { MomentView } from './MomentView';
import { SensorReadout } from './SensorReadout';
import { bearing as bearingOf, nearestLidar } from '../mobile/reading';
import './EventInspector.css';

export interface EventInspectorProps {
  event?: RideEvent;
  ride?: Ride;
  tag?: string | null;
  onTagChange?: (tag: string, event: RideEvent) => void;
  note?: string;
  onNoteChange?: (note: string) => void;
  onAction?: (action: string, event: RideEvent) => void;
  onScrub?: (seconds: number) => void;
  onOpenHazard?: (event: RideEvent) => void;
  /** shared playhead; the frame and sweep follow it when provided */
  time?: number;
  /** selection from the expanded view's filmstrip */
  onSelectEvent?: (event: RideEvent) => void;
  className?: string;
}

export function EventInspector({ event: eventProp, ride = sampleRide, tag, onTagChange, note, onNoteChange, onAction, onScrub, onOpenHazard, time, onSelectEvent, className }: EventInspectorProps) {
  const kit = rideKit(ride);
  const event = eventProp || ride.events.find((e) => e.shared) || ride.events[0];
  const [tagS, setTagS] = useState<string | null>(event.tag || null);
  const [det, setDet] = useState(false);
  useEffect(() => {
    setTagS(event.tag || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.id]);
  const curTag = tag !== undefined ? tag : tagS;
  const isAlert = event.kind === 'alert';
  const t = time ?? event.t;
  // live readout at the playhead when the ride carries raw traces;
  // the event's own stored readout otherwise
  let readout = event.readout;
  if (time != null && (ride.lidarGram || ride.imuTrace)) {
    let closest = event.readout.closest;
    let bearing: string | number = event.readout.bearing;
    const gram = ride.lidarGram;
    if (gram?.grid.length) {
      // the same nearest return the ride's figures and list print (dec 13 walk: one
      // distance everywhere): the rays that always see the rider left out, not the raw
      // column's minimum, which is the rider's own bag or knee
      const near = nearestLidar(ride, t);
      if (near) {
        closest = near.dist;
        bearing = bearingOf(near.angle);
      }
    }
    const tr = ride.imuTrace;
    readout = {
      speed: Math.round(kit.posAt(t).speed * 10) / 10,
      closest,
      bearing,
      jolt: tr ? tr.g[clamp(Math.round(t * 2), 0, tr.g.length - 1)] : event.readout.jolt,
    };
  }
  const act = (a: string) => onAction && onAction(a, event);
  const step = (d: number) => onScrub && onScrub(clamp(event.t + d, 0, kit.dur));
  const actions = isAlert ? ['confirm', 'dismiss as false alert', 'add to report', 'mark private'] : ['add to report', 'mark private', 'remove confirmation'];
  return (
    <div className={cx('cl-evi', className)}>
      <p className="cl-evi__head">
        <span className="subheading">{isAlert ? 'system alert' : 'rider confirmation'}</span>
        <span className="meta cl-evi__time">{kit.clock(event.t)}</span>
      </p>
      <p className="small cl-evi__place">{event.place}</p>
      {ride.media ? (
        <MomentView ride={ride} time={time ?? event.t} onScrub={onScrub} selectedId={event.id} onSelectEvent={onSelectEvent} onTagChange={onTagChange} className="cl-evi__frame" />
      ) : (
        <PlaceholderFrame seed={Math.floor(event.t / 4) + 1} width={272} height={153} vehicle={isAlert ? 'near' : 'ahead'} detections={det} className="cl-evi__frame" />
      )}
      <p className="cl-evi__scrub">
        <TextLink quiet onClick={() => step(-3)}>
          −3 s
        </TextLink>
        <TextLink quiet onClick={() => step(-1)}>
          −1 s
        </TextLink>
        <TextLink quiet onClick={() => step(1)}>
          +1 s
        </TextLink>
        <TextLink quiet onClick={() => step(3)}>
          +3 s
        </TextLink>
        <TextLink quiet={!det} active={det} onClick={() => setDet(!det)} className="cl-evi__det">
          detections
        </TextLink>
      </p>
      <div className="cl-evi__sense">
        <LidarSweep
          scan={ride.lidarGram?.grid.length ? ride.lidarGram.grid[clamp(Math.floor((time ?? event.t) / ride.lidarGram.dt), 0, ride.lidarGram.grid.length - 1)] : event.scan}
          rays={ride.lidarGram?.rays ?? ride.rays}
          range={ride.range}
          heading={kit.headingGrid(time ?? event.t)}
          size={112}
        />
        <SensorReadout
          readout={readout}
          extra={
            ride.imuTrace?.roll?.length
              ? (() => {
                  const i = Math.min(ride.imuTrace!.roll!.length - 1, Math.max(0, Math.round(t * 2)));
                  return [
                    { label: 'roll', value: ride.imuTrace!.roll![i] + '°' },
                    { label: 'pitch', value: ride.imuTrace!.pitch![i] + '°' },
                  ];
                })()
              : []
          }
        />
      </div>
      <p className="small cl-evi__label">what was it</p>
      <OptionList
        options={TAGS}
        value={curTag}
        onChange={(v: string) => {
          setTagS(v);
          onTagChange && onTagChange(v, event);
        }}
        label="tag"
      />
      <TextInput className="cl-evi__note" placeholder="add a note" value={note} onChange={onNoteChange} />
      <p className="cl-evi__actions">
        {actions.map((a) => (
          <TextLink key={a} onClick={() => act(a)}>
            {a}
          </TextLink>
        ))}
      </p>
      {isAlert ? <p className="small cl-evi__quiet">dismissing hides this moment and helps the detector learn what a false alert looks like.</p> : null}
      {event.shared ? (
        <p className="small cl-evi__shared">
          also confirmed by{' '}
          <b>
            {event.shared.count} riders
          </b>
          , mostly {event.shared.tag}. <TextLink onClick={() => onOpenHazard && onOpenHazard(event)}>open hazard record</TextLink>
        </p>
      ) : null}
    </div>
  );
}
