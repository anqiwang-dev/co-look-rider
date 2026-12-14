import { useMemo } from 'react';
import type { Ride } from '../data/types';
import { cx } from '../lib/util';

export interface RouteLineProps {
  ride: Ride;
  width?: number;
  height?: number;
  /** draw the line in on first paint, the same gesture as the opening */
  draw?: boolean;
  /** open circles for system alerts; off in the feed, where a busy ride would bury the line */
  alerts?: boolean;
  className?: string;
}

/* the feed's picture of a ride: the route alone as one constant line, hairline ticks at
   start and end, confirmations as solid circles (alerts as open ones when asked). no
   plate, no labels; the full map opens with the ride. */
export function RouteLine({ ride, width = 360, height = 150, draw = true, alerts = false, className }: RouteLineProps) {
  const W = width;
  const H = height;
  const geo = useMemo(() => {
    const R = ride.route;
    if (R.length < 2) return null;
    const xs = R.map((p) => p[0]);
    const ys = R.map((p) => p[1]);
    const mnx = Math.min(...xs);
    const mxx = Math.max(...xs);
    const mny = Math.min(...ys);
    const mxy = Math.max(...ys);
    const PAD = 12;
    const s = Math.min((W - 2 * PAD) / Math.max(mxx - mnx, 1), (H - 2 * PAD) / Math.max(mxy - mny, 1));
    const X = (x: number) => W / 2 + (x - (mnx + mxx) / 2) * s;
    const Y = (y: number) => H / 2 + (y - (mny + mxy) / 2) * s;
    const d = R.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('');
    const tick = (i: number, j: number) => {
      const [x0, y0] = [X(R[i][0]), Y(R[i][1])];
      const [x1, y1] = [X(R[j][0]), Y(R[j][1])];
      const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      const nx = (-(y1 - y0) / len) * 5;
      const ny = ((x1 - x0) / len) * 5;
      return `M${(x0 - nx).toFixed(1)} ${(y0 - ny).toFixed(1)}L${(x0 + nx).toFixed(1)} ${(y0 + ny).toFixed(1)}`;
    };
    const last = R.length - 1;
    const ev = ride.events.map((e) => ({ id: e.id, kind: e.kind, x: X(e.x), y: Y(e.y) }));
    return { d, start: tick(0, Math.min(3, last)), end: tick(last, Math.max(0, last - 3)), ev };
  }, [ride, H]);
  if (!geo) return null;
  return (
    <svg className={cx('cl-m-route', draw && 'cl-m-route--draw', className)} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" aria-label={`route of the ride, ${ride.label}`}>
      <path d={geo.d} pathLength={1} className="cl-m-route__line" />
      <path d={geo.start + geo.end} className="cl-m-route__tick" />
      {alerts
        ? geo.ev
            .filter((e) => e.kind === 'alert')
            .map((e) => <circle key={e.id} cx={e.x} cy={e.y} r={2} className="cl-m-route__alert" />)
        : null}
      {geo.ev
        .filter((e) => e.kind === 'confirm')
        .map((e) => (
          <circle key={e.id} cx={e.x} cy={e.y} r={3} className="cl-m-route__confirm" />
        ))}
    </svg>
  );
}
