import { useEffect, useRef, type ReactNode } from 'react';
import type { Ride } from '../data/types';
import { rideKit } from '../data/rideKit';
import { cx, clamp } from '../lib/util';
import { useSize } from '../lib/useSize';
import './SensorStrips.css';

export interface SensorStripsProps {
  ride: Ride;
  time?: number;
  onScrub?: (seconds: number) => void;
  className?: string;
}

const GRAM_H = 72;
const ROW = 26;
const GAP = 6;

/** raw sensor rows under the filmstrip, on the filmstrip's exact time axis:
 * lidargram (time x angle, forward at centre, nearest return per cell),
 * imu peak g, gps speed. labels sit over the rows so nothing shifts. */
export function SensorStrips({ ride, time = 0, onScrub, className }: SensorStripsProps) {
  const kit = rideKit(ride);
  const ref = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef(false);
  const size = useSize(ref, { w: 960, h: GRAM_H });
  const W = Math.max(200, size.w);
  const dur = kit.dur;
  const xt = (t: number) => (clamp(t, 0, dur) / dur) * W;

  const gram = ride.lidarGram;
  const hasGram = !!(gram && gram.grid.length);
  const imu = ride.imuTrace;
  const hasImu = !!(imu && imu.t.length > 1);

  const hasLean = !!(imu && imu.roll && imu.roll.length > 1);
  const hasSeen = !!(ride.tracks?.tracks.length || ride.detections?.length);
  let y = 0;
  const gramY = y;
  if (hasGram) y += GRAM_H + GAP;
  const seenY = y;
  if (hasSeen) y += ROW + GAP;
  const leanY = y;
  if (hasLean) y += ROW + GAP;
  const imuY = y;
  if (hasImu) y += ROW + GAP;
  const speedY = y;
  const H = y + ROW;

  // the lidargram is thousands of cells: canvas, not svg
  useEffect(() => {
    if (!hasGram) return;
    const cv = canvasRef.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const styles = getComputedStyle(cv);
    // nearest = darkest; the ramp's ends are the theme grounds, so stay inside
    const FALLBACK = ['--stop-20', '--stop-40', '--stop-60', '--stop-80'];
    const stops = ['--gram-0', '--gram-1', '--gram-2', '--gram-3'].map((v, i) => styles.getPropertyValue(v).trim() || styles.getPropertyValue(FALLBACK[i]).trim());
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(GRAM_H * dpr);
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, GRAM_H);
    const g = gram!;
    const cols = g.grid.length;
    const cw = Math.max(1, (g.dt / dur) * W) + 0.5;
    const rh = GRAM_H / g.rays;
    for (let c = 0; c < cols; c++) {
      const x = ((c * g.dt) / dur) * W;
      const col = g.grid[c];
      for (let r = 0; r < g.rays; r++) {
        const dm = col[r];
        if (!dm) continue;
        const prox = clamp(1 - dm / 120, 0, 1);
        ctx.fillStyle = stops[3 - Math.min(3, Math.floor(prox * 4))];
        // ray 0 is straight ahead: put forward at the vertical centre
        const ry = (((r + g.rays / 2) % g.rays) / g.rays) * GRAM_H;
        ctx.fillRect(x, ry, cw, rh + 0.5);
      }
    }
  }, [hasGram, gram, W, dur, ride.id]);

  const toT = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return (clamp(e.clientX - r.left, 0, W) / W) * dur;
  };
  const down = (e: React.PointerEvent<SVGSVGElement>) => {
    drag.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onScrub && onScrub(toT(e));
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drag.current && onScrub) onScrub(toT(e));
  };

  const lines: ReactNode[] = [];
  if (hasSeen) {
    // the story row: what the mac's offline pass saw vs what the unit's
    // on-chip model saw, per second. people in ink, vehicles on the ramp.
    const lane = (y0: number, person: Set<number>, veh: Set<number>, key: string) => {
      const marks: ReactNode[] = [];
      const w = Math.max(1.5, W / Math.max(1, dur));
      for (let s = 0; s <= Math.ceil(dur); s++) {
        if (!person.has(s) && !veh.has(s)) continue;
        marks.push(<rect key={key + s} x={xt(s)} y={y0} width={w} height={10} className={person.has(s) ? 'cl-seen-person' : 'cl-seen-veh'} />);
      }
      return marks;
    };
    const mp = new Set<number>();
    const mv = new Set<number>();
    for (const tr of ride.tracks?.tracks || [])
      for (const b of tr.boxes) (tr.cls === 'person' ? mp : mv).add(Math.round(b[0]));
    const up = new Set<number>();
    const uv = new Set<number>();
    for (const d of ride.detections || [])
      for (const x of d.d) (x.label === 'person' ? up : uv).add(Math.round(d.t));
    lines.push(<g key="seen-mac">{lane(seenY + 1, mp, mv, 'm')}</g>);
    lines.push(<g key="seen-unit">{lane(seenY + 14, up, uv, 'u')}</g>);
  }
  if (hasLean) {
    // degrees off this ride's upright (its median roll absorbs the mount)
    const roll = imu!.roll!;
    const base = [...roll].sort((a, b) => a - b)[roll.length >> 1];
    const span = Math.max(15, ...roll.map((r) => Math.abs(r - base)));
    const mid = leanY + ROW / 2;
    const pts = imu!.t.map((t, i) => `${xt(t).toFixed(1)} ${(mid - ((roll[i] - base) / span) * (ROW / 2 - 2)).toFixed(1)}`).join(' ');
    lines.push(<line key="lean0" x1={0} y1={mid} x2={W} y2={mid} className="cl-strip-zero" />);
    lines.push(<polyline key="lean" points={pts} className="cl-strip-imu" />);
  }
  if (hasImu) {
    const gmax = Math.max(1.5, ...imu!.g);
    const pts = imu!.t.map((t, i) => `${xt(t).toFixed(1)} ${(imuY + ROW - 2 - (imu!.g[i] / gmax) * (ROW - 6)).toFixed(1)}`).join(' ');
    lines.push(<polyline key="imu" points={pts} className="cl-strip-imu" />);
  }
  if (ride.t.length > 1) {
    const smax = Math.max(20, ...ride.speed);
    const step = Math.max(1, Math.floor(ride.t.length / 480));
    const pts: string[] = [];
    for (let i = 0; i < ride.t.length; i += step) pts.push(`${xt(ride.t[i]).toFixed(1)} ${(speedY + ROW - 2 - (ride.speed[i] / smax) * (ROW - 6)).toFixed(1)}`);
    lines.push(<polyline key="speed" points={pts.join(' ')} className="cl-strip-speed" />);
  }

  const px = xt(time);
  return (
    <div className={cx('cl-strips', className)} ref={ref} style={{ height: H }} aria-label="sensor strips">
      {hasGram ? <canvas ref={canvasRef} className="cl-strips-gram" style={{ top: gramY, width: W, height: GRAM_H }} /> : null}
      <svg className="cl-strips-svg" width={W} height={H} onPointerDown={down} onPointerMove={move} onPointerUp={() => (drag.current = false)}>
        {lines}
        {hasGram ? (
          <g>
            <text x={4} y={gramY + 11} className="cl-strip-label">
              lidar · ahead at centre, dark is near
            </text>
          </g>
        ) : null}
        {hasSeen ? (
          <g>
            <text x={4} y={seenY + 10} className="cl-strip-label">
              seen
            </text>
            <text x={W - 4} y={seenY + 9} textAnchor="end" className="cl-strip-sublabel">
              mac
            </text>
            <text x={W - 4} y={seenY + 23} textAnchor="end" className="cl-strip-sublabel">
              unit
            </text>
          </g>
        ) : null}
        {hasLean ? (
          <text x={4} y={leanY + 11} className="cl-strip-label">
            lean °
          </text>
        ) : null}
        {hasImu ? (
          <text x={4} y={imuY + 11} className="cl-strip-label">
            imu g
          </text>
        ) : null}
        <text x={4} y={speedY + 11} className="cl-strip-label">
          speed
        </text>
        <line x1={px} y1={0} x2={px} y2={H} className="cl-strips-playhead" />
      </svg>
    </div>
  );
}
