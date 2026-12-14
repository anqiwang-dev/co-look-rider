import type { ReactNode } from 'react';
import { cx } from '../lib/util';
import './PlaceholderFrame.css';

export interface PlaceholderFrameProps {
  /** deterministic layout */
  seed?: number;
  width?: number;
  height?: number;
  vehicle?: 'near' | 'ahead';
  /** imx500 boxes as highlight hairlines with a one-word label */
  detections?: boolean;
  /** a flat frame-empty rectangle labelled "no video" */
  noVideo?: boolean;
  className?: string;
}

/* a stand-in forward-camera frame drawn in the six stops. never show a placeholder in a city-facing export. */
export function PlaceholderFrame({ seed = 1, width = 160, height = 90, noVideo, vehicle, detections, className }: PlaceholderFrameProps) {
  if (noVideo)
    return (
      <svg className={cx('cl-frame', className)} width={width} height={height} viewBox="0 0 160 90" preserveAspectRatio="none">
        <rect width={160} height={90} className="cl-frame-empty" />
        <text x={6} y={84} className="cl-frame-empty-text">
          no video
        </text>
      </svg>
    );
  let st = (seed * 2654435761) >>> 0;
  const r = () => {
    st = (st * 1664525 + 1013904223) >>> 0;
    return st / 4294967296;
  };
  const hz = 34 + r() * 8;
  const vx = 74 + r() * 16;
  const els: ReactNode[] = [];
  els.push(<rect key="sky" width={160} height={hz} className="cl-fill-80" />);
  els.push(<rect key="sky2" width={160} height={hz * 0.45} className="cl-fill-100" />);
  // facades: left and right, sliced into buildings
  const side = (dir: number) => {
    const x0 = dir < 0 ? 0 : 160;
    const xv = vx + dir * 16;
    let u = 0;
    const out: ReactNode[] = [];
    while (u < 1) {
      const du = 0.12 + r() * 0.22;
      const u2 = Math.min(1, u + du);
      const top = 2 + r() * 26;
      const xa = x0 + (xv - x0) * u;
      const xb = x0 + (xv - x0) * u2;
      const ya = top * (1 - u) + (hz - 6) * u;
      const yb = top * (1 - u2) + (hz - 6) * u2;
      const ga = 78 * (1 - u) + (hz + 2) * u;
      const gb = 78 * (1 - u2) + (hz + 2) * u2;
      const cls = ['cl-fill-0', 'cl-fill-20', 'cl-fill-40'][Math.floor(r() * 3)];
      out.push(<path key={dir + 'b' + u} d={`M${xa} ${ya}L${xb} ${yb}L${xb} ${gb}L${xa} ${ga}Z`} className={cls} />);
      // window rhythm
      if (u < 0.6)
        for (let k = 1; k < 4; k++) {
          const yy = ya + (ga - ya) * (k / 4.3);
          out.push(<path key={dir + 'w' + u + k} d={`M${xa} ${yy}L${xb} ${yb + (gb - yb) * (k / 4.3)}`} className="cl-frame-line" />);
        }
      u = u2;
    }
    return out;
  };
  els.push(...side(-1), ...side(1));
  els.push(<path key="road" d={`M0 90L160 90L${vx + 10} ${hz + 2}L${vx - 10} ${hz + 2}Z`} className="cl-fill-60" />);
  els.push(<path key="walkL" d={`M0 78L0 90L18 90L${vx - 10} ${hz + 2}L${vx - 14} ${hz + 2}Z`} className="cl-fill-80" />);
  els.push(<path key="walkR" d={`M160 78L160 90L142 90L${vx + 10} ${hz + 2}L${vx + 14} ${hz + 2}Z`} className="cl-fill-80" />);
  els.push(<path key="bike" d={`M118 90L${vx + 7} ${hz + 2}`} className="cl-frame-stripe" />);
  els.push(<path key="center" d={`M${vx} ${hz + 2}L64 90`} className="cl-frame-dash" />);
  // parked cars on the right curb
  const cars: [number, number, number, number][] = [];
  for (let k = 0; k < 3; k++) {
    if (r() < 0.25) continue;
    const u = 0.15 + k * 0.25 + r() * 0.08;
    const sc = 1 - u;
    const x = 140 + (vx + 12 - 140) * u;
    const y = 86 + (hz + 4 - 86) * u;
    cars.push([x - 6 * sc, y - 9 * sc, 14 * sc, 9 * sc]);
  }
  cars.forEach((c, k) => els.push(<rect key={'car' + k} x={c[0]} y={c[1]} width={c[2]} height={c[3]} className="cl-fill-0" />));
  let ahead: [number, number, number, number] | null = null;
  if (vehicle === 'near') ahead = [96, 44, 52, 40];
  else if (vehicle === 'ahead' || (vehicle === undefined && r() < 0.5)) {
    const sc = 0.35 + r() * 0.3;
    ahead = [vx - 8 * sc - 4 + r() * 12, hz + 18 * sc, 22 * sc, 15 * sc];
  }
  if (ahead) {
    els.push(<rect key="veh" x={ahead[0]} y={ahead[1]} width={ahead[2]} height={ahead[3]} className="cl-fill-0" />);
    els.push(<rect key="vehw" x={ahead[0] + ahead[2] * 0.15} y={ahead[1] + ahead[3] * 0.12} width={ahead[2] * 0.7} height={ahead[3] * 0.3} className="cl-fill-40" />);
  }
  if (detections) {
    const boxes: [[number, number, number, number], string][] = [];
    if (ahead) boxes.push([ahead, 'car']);
    if (cars[0]) boxes.push([cars[0], 'car']);
    boxes.forEach(([b, l], k) => {
      els.push(<rect key={'det' + k} x={b[0] - 1.5} y={b[1] - 1.5} width={b[2] + 3} height={b[3] + 3} className="cl-frame-det" />);
      els.push(
        <text key={'dl' + k} x={b[0] - 1.5} y={b[1] - 3} className="cl-frame-det-text">
          {l}
        </text>,
      );
    });
  }
  return (
    <svg className={cx('cl-frame', className)} width={width} height={height} viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" role="img" aria-label="forward camera frame (placeholder)">
      {els}
    </svg>
  );
}
