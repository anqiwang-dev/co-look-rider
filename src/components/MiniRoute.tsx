import { useRef } from 'react';
import type { Ride } from '../data/types';
import { rideKit } from '../data/rideKit';
import { cx, clamp } from '../lib/util';
import './MiniRoute.css';

export interface MiniRouteProps {
  ride: Ride;
  time?: number;
  /** click to seek; omit for a display-only locator */
  onScrub?: (seconds: number) => void;
  width?: number;
  className?: string;
}

/** a small fixed locator: the whole route, a dot where the playhead is.
 * no plate, no labels; just "where on the ride is this moment". */
export function MiniRoute({ ride, time = 0, onScrub, width = 150, className }: MiniRouteProps) {
  const ref = useRef<SVGSVGElement>(null);
  const kit = rideKit(ride);
  const R = ride.route;
  if (R.length < 2) return null;
  const xs = R.map((p) => p[0]);
  const ys = R.map((p) => p[1]);
  const mnx = Math.min(...xs);
  const mxx = Math.max(...xs);
  const mny = Math.min(...ys);
  const mxy = Math.max(...ys);
  const H = Math.round((width * 2) / 3);
  const PAD = 8;
  const s = Math.min((width - 2 * PAD) / Math.max(mxx - mnx, 1), (H - 2 * PAD) / Math.max(mxy - mny, 1));
  const X = (x: number) => width / 2 + (x - (mnx + mxx) / 2) * s;
  const Y = (y: number) => H / 2 + (y - (mny + mxy) / 2) * s;
  const d = R.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('');
  const pos = kit.posAt(time);

  const seek = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onScrub || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * width;
    const py = ((e.clientY - r.top) / r.height) * H;
    // nearest route point in mini coords
    let bi = 0;
    let bd = Infinity;
    for (let i = 0; i < R.length; i++) {
      const dx = X(R[i][0]) - px;
      const dy = Y(R[i][1]) - py;
      const dist = dx * dx + dy * dy;
      if (dist < bd) {
        bd = dist;
        bi = i;
      }
    }
    onScrub(clamp(ride.t[bi], 0, kit.dur));
  };

  return (
    <svg ref={ref} className={cx('cl-miniroute', onScrub && 'cl-miniroute--seek', className)} viewBox={`0 0 ${width} ${H}`} style={{ width }} onClick={seek} aria-label="position on the ride">
      <path d={d} className="cl-miniroute__path" />
      <circle cx={X(R[0][0])} cy={Y(R[0][1])} r={2.5} className="cl-miniroute__start" />
      <circle cx={X(pos.x)} cy={Y(pos.y)} r={4} className="cl-miniroute__here" />
    </svg>
  );
}
