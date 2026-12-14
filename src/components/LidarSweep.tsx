import { cx } from '../lib/util';
import { sampleRide } from '../data/fixtures';
import './LidarSweep.css';

export interface LidarSweepProps {
  /** distances in decimetres, one per ray; 0 means no return */
  scan?: number[];
  rays?: number;
  /** metres, the rplidar c1 */
  range?: number;
  /** metres drawn; 7 by default so returns in the door zone read at thumbnail size */
  viewRange?: number;
  /** degrees in the scan's frame, so the bike points up */
  heading?: number;
  size?: number;
  closest?: boolean;
  scaleMeters?: number;
  className?: string;
}

export function LidarSweep({ scan = sampleRide.events[0].scan, rays = 120, range = 12, viewRange = 7, heading = 0, size = 112, closest = true, scaleMeters = 2, className }: LidarSweepProps) {
  const c = size / 2;
  const s = (size / 2 - 8) / Math.min(range, viewRange);
  const pts: [number, number, number][] = [];
  let best = -1;
  scan.forEach((d, i) => {
    if (!d) return;
    if (best < 0 || d < scan[best]) best = i;
    if (d / 10 > viewRange) return;
    const rel = (((i * 360) / rays - heading) * Math.PI) / 180;
    const m = d / 10;
    pts.push([c - Math.sin(rel) * m * s, c - Math.cos(rel) * m * s, i]);
  });
  const bp = pts.find((p) => p[2] === best);
  return (
    <svg className={cx('cl-sweep', className)} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="lidar returns">
      {pts.map((p) => (
        <circle key={p[2]} cx={p[0]} cy={p[1]} r={1.1} className="cl-sweep-dot" />
      ))}
      <path d={`M${c} ${c - 4}L${c + 2.5} ${c + 2.5}L${c - 2.5} ${c + 2.5}Z`} className="cl-sweep-bike" />
      {closest && bp ? <line x1={c} y1={c} x2={bp[0]} y2={bp[1]} className="cl-sweep-line" /> : null}
      {closest && bp ? (
        <text x={bp[0] + (bp[0] >= c ? 4 : -4)} y={bp[1] + (bp[1] >= c ? 10 : -3)} textAnchor={bp[0] >= c ? 'start' : 'end'} className="cl-sweep-num">
          {(scan[best] / 10).toFixed(1) + ' m'}
        </text>
      ) : null}
      <line x1={4} y1={size - 4} x2={4 + scaleMeters * s} y2={size - 4} className="cl-sweep-line" />
      <text x={6 + scaleMeters * s} y={size - 2} className="cl-sweep-scale">
        {scaleMeters + ' m'}
      </text>
    </svg>
  );
}
