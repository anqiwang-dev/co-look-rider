import type * as React from 'react';
import { cx } from '../lib/util';
import './Marker.css';

export interface MarkerProps {
  kind?: 'alert' | 'confirm' | 'hazard' | 'playhead';
  x?: number;
  y?: number;
  count?: number;
  selected?: boolean;
  angle?: number;
  onClick?: () => void;
  onMouseEnter?: React.MouseEventHandler<SVGGElement>;
  onMouseLeave?: React.MouseEventHandler<SVGGElement>;
  title?: string;
}

/* the hazard circle grows a pixel per doubling of its count, never past size-hazard plus 6px */
const hazardR = (count?: number) => (15 + Math.min(6, Math.floor(Math.log2(Math.max(1, count || 1))))) / 2;

export function Marker({ kind = 'alert', x = 0, y = 0, count, selected, angle = 0, onClick, onMouseEnter, onMouseLeave, title }: MarkerProps) {
  const r = kind === 'hazard' ? hazardR(count) : 3;
  const parts: React.ReactNode[] = [];
  if (kind === 'playhead') {
    const a = angle + Math.PI / 2;
    const dx = Math.cos(a) * 7;
    const dy = Math.sin(a) * 7;
    parts.push(<line key="p" x1={-dx} y1={-dy} x2={dx} y2={dy} className="cl-mk-playhead" />);
  } else {
    if (selected) parts.push(<circle key="ring" r={r + 4} className="cl-mk-ring" />);
    parts.push(<circle key="m" r={r} className={kind === 'confirm' ? 'cl-mk-solid' : 'cl-mk-open'} />);
    if (kind === 'hazard')
      parts.push(
        <text key="n" className="cl-mk-num" textAnchor="middle" dy="0.36em">
          {count}
        </text>,
      );
    parts.push(<circle key="hit" r={Math.max(r + 4, 9)} className="cl-mk-hit" />);
  }
  return (
    <g
      transform={`translate(${x},${y})`}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={cx('cl-mk', 'cl-mk--' + kind)}
    >
      {title ? <title>{title}</title> : null}
      {parts}
    </g>
  );
}
