import { useMemo, useRef, type PointerEvent } from 'react';
import type { Ride, RideEvent } from '../data/types';
import { rideKit } from '../data/rideKit';
import { useSize } from '../lib/useSize';
import { mmss } from './store';
import { DOOR_REACH, nearestLidar } from './reading';

/* the ride's analysis, as strava stacks pace and elevation under an activity (anqi's call,
   nov 27): speed over the ride, and under it how close things came, from the lidar: the
   taller the bar, the nearer something was. your flags run through both as purple lines.
   running a finger along either moves the dot on the map and reads out that second. */

const PAD_L = 0;
const PAD_R = 34; // the scale labels sit at the right, as strava's do
const TOP = 16; // room for the flag labels
const SPEED_H = 86;
const GAP = 22;
const NEAR_H = 64;
const AXIS = 18;
// the lidar range the bars cover: in a street something is always within a few metres, so
// only what came within three counts as near
const FAR = 3;
// the distance the unit reads as a close pass or the door zone
const CLOSE = DOOR_REACH;

export interface RideChartsProps {
  ride: Ride;
  flags: RideEvent[];
  /** seconds: the readout line, or null for none */
  time: number | null;
  onScrub: (t: number) => void;
}

export function RideCharts({ ride, flags, time, onScrub }: RideChartsProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const { w } = useSize(wrap);
  const dur = ride.durationS || 1;
  const plotW = Math.max(10, w - PAD_L - PAD_R);
  const X = (t: number) => PAD_L + (t / dur) * plotW;
  const kit = rideKit(ride);

  // how near the nearest thing was, second by second: the same nearest return the moments'
  // figures and rows print (dec 13 walk: one distance everywhere)
  const near = useMemo(() => {
    const out: (number | null)[] = [];
    for (let s = 0; s <= Math.floor(dur); s++) out.push(nearestLidar(ride, s)?.dist ?? null);
    return out;
  }, [ride, dur]);

  const top = Math.max(10, Math.ceil(Math.max(...ride.speed) / 10) * 10);
  const avg = ride.durationS > 0 ? ride.distanceKm / (ride.durationS / 3600) : 0;
  const speedY = (v: number) => TOP + SPEED_H - (v / top) * SPEED_H;
  const speedLine = ride.t.map((t, i) => `${i ? 'L' : 'M'}${X(t).toFixed(1)} ${speedY(ride.speed[i] || 0).toFixed(1)}`).join('');
  const speedArea = `${speedLine}L${X(ride.t[ride.t.length - 1]).toFixed(1)} ${TOP + SPEED_H}L${X(ride.t[0]).toFixed(1)} ${TOP + SPEED_H}Z`;
  const nearTop = TOP + SPEED_H + GAP;
  const barH = (d: number | null) => (d === null ? 0 : ((FAR - Math.min(d, FAR)) / FAR) * NEAR_H);
  const closeY = nearTop + NEAR_H - ((FAR - CLOSE) / FAR) * NEAR_H;
  const H = nearTop + NEAR_H + AXIS;
  const barW = Math.max(1, plotW / near.length - 0.6);

  const scrub = (ev: PointerEvent<SVGSVGElement>) => {
    const r = ev.currentTarget.getBoundingClientRect();
    const t = ((ev.clientX - r.left - PAD_L) / plotW) * dur;
    onScrub(Math.min(dur, Math.max(0, t)));
  };

  const at = time === null ? null : Math.round(Math.min(dur, Math.max(0, time)));
  const speedAt =
    at === null
      ? null
      : (() => {
          const k = ride.t.findIndex((x) => x >= at);
          return ride.speed[k < 0 ? ride.speed.length - 1 : k] ?? 0;
        })();
  const nearAt = at === null ? null : near[at];

  return (
    <div className="cl-sv-charts" ref={wrap}>
      <p className="cl-sv-readout">
        {at === null ? (
          <span className="cl-sv-label">run a finger along the charts</span>
        ) : (
          <>
            <b>{mmss(at)}</b>
            <span className="cl-sv-label"> {kit.clock(at)}</span>
            <span> · {Math.round(speedAt || 0)} km/h</span>
            <span> · {nearAt !== null ? `nearest ${nearAt.toFixed(1)} m` : 'nothing near'}</span>
          </>
        )}
      </p>
      {w ? (
        <svg
          className="cl-sv-chart"
          width={w}
          height={H}
          viewBox={`0 0 ${w} ${H}`}
          onPointerDown={(ev) => {
            ev.currentTarget.setPointerCapture(ev.pointerId);
            scrub(ev);
          }}
          onPointerMove={(ev) => {
            if (ev.buttons || ev.pointerType === 'mouse') scrub(ev);
          }}
          role="img"
          aria-label={`speed and how close things came over the ride; average ${avg.toFixed(1)} km/h`}
        >
          {/* speed */}
          <text x={PAD_L} y={TOP - 5} className="cl-sv-chart__title">
            speed
          </text>
          <line x1={PAD_L} x2={PAD_L + plotW} y1={TOP} y2={TOP} className="cl-sv-chart__grid" />
          <line x1={PAD_L} x2={PAD_L + plotW} y1={TOP + SPEED_H} y2={TOP + SPEED_H} className="cl-sv-chart__base" />
          <path d={speedArea} className="cl-sv-chart__area" />
          <path d={speedLine} className="cl-sv-chart__line" />
          <line x1={PAD_L} x2={PAD_L + plotW} y1={speedY(avg)} y2={speedY(avg)} className="cl-sv-chart__avg" />
          <text x={PAD_L + plotW + 4} y={TOP + 4} className="cl-sv-chart__scale">
            {top}
          </text>
          <text x={PAD_L + plotW + 4} y={speedY(avg) + 3} className="cl-sv-chart__scale">
            {avg.toFixed(0)} avg
          </text>
          <text x={PAD_L + plotW + 4} y={TOP + SPEED_H} className="cl-sv-chart__scale">
            km/h
          </text>

          {/* how close things came */}
          <text x={PAD_L} y={nearTop - 5} className="cl-sv-chart__title">
            how close things came
          </text>
          <line x1={PAD_L} x2={PAD_L + plotW} y1={nearTop + NEAR_H} y2={nearTop + NEAR_H} className="cl-sv-chart__base" />
          {near.map((d, s) =>
            d !== null && d < FAR ? (
              <rect
                key={s}
                x={X(s) - barW / 2}
                y={nearTop + NEAR_H - barH(d)}
                width={barW}
                height={barH(d)}
                className={d <= CLOSE ? 'cl-sv-chart__bar cl-sv-chart__bar--close' : 'cl-sv-chart__bar'}
              />
            ) : null,
          )}
          <line x1={PAD_L} x2={PAD_L + plotW} y1={closeY} y2={closeY} className="cl-sv-chart__avg" />
          {/* the scale runs from 3 m at the foot to touching at the top: the taller, the nearer */}
          <text x={PAD_L + plotW + 4} y={nearTop + 6} className="cl-sv-chart__scale">
            0 m
          </text>
          <text x={PAD_L + plotW + 4} y={closeY + 3} className="cl-sv-chart__scale">
            {CLOSE} m
          </text>
          <text x={PAD_L + plotW + 4} y={nearTop + NEAR_H} className="cl-sv-chart__scale">
            {FAR} m
          </text>

          {/* your flags through both */}
          {flags.map((f) => (
            <g key={f.id}>
              <line x1={X(f.t)} x2={X(f.t)} y1={TOP} y2={nearTop + NEAR_H} className="cl-sv-chart__flag" />
              <rect x={X(f.t) - 3} y={TOP - 3} width={6} height={6} className="cl-sv-chart__flaghead" />
            </g>
          ))}

          {/* the second you are reading */}
          {at !== null ? (
            <g>
              <line x1={X(at)} x2={X(at)} y1={TOP} y2={nearTop + NEAR_H} className="cl-sv-chart__now" />
              <circle cx={X(at)} cy={speedY(speedAt || 0)} r={3.5} className="cl-sv-chart__nowdot" />
            </g>
          ) : null}

          {/* time along the bottom */}
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <text key={f} x={PAD_L + f * plotW} y={H - 4} className="cl-sv-chart__scale" textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}>
              {mmss(f * dur)}
            </text>
          ))}
        </svg>
      ) : null}
      {/* the chart's key, under it (dec 13 walk: two bar colours and the flag ticks had none) */}
      {w ? (
        <p className="cl-sv-chartkey">
          {near.some((d) => d !== null) ? (
            <>
              <span className="cl-sv-chartkey__i">
                <svg width="8" height="12" viewBox="0 0 8 12" aria-hidden>
                  <rect x="1" y="2" width="6" height="10" className="cl-sv-chart__bar" />
                </svg>
                something within {FAR} m
              </span>
              <span className="cl-sv-chartkey__i">
                <svg width="8" height="12" viewBox="0 0 8 12" aria-hidden>
                  <rect x="1" y="0" width="6" height="12" className="cl-sv-chart__bar cl-sv-chart__bar--close" />
                </svg>
                within {CLOSE} m
              </span>
            </>
          ) : (
            <span className="cl-sv-chartkey__i">no lidar trace on this ride, so no bars</span>
          )}
          {flags.length ? (
            <span className="cl-sv-chartkey__i">
              <svg width="8" height="12" viewBox="0 0 8 12" aria-hidden>
                <line x1="4" x2="4" y1="2" y2="12" className="cl-sv-chart__flag" />
                <rect x="1" y="0" width="6" height="6" className="cl-sv-chart__flaghead" />
              </svg>
              your flag
            </span>
          ) : null}
          <span className="cl-sv-chartkey__i">
            <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden>
              <line x1="0" x2="14" y1="6" y2="6" className="cl-sv-chart__avg" />
            </svg>
            average speed, and {CLOSE} m
          </span>
        </p>
      ) : null}
    </div>
  );
}
