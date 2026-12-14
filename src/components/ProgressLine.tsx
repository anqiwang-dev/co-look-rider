import { cx, clamp } from '../lib/util';
import './ProgressLine.css';

export interface ProgressLineProps {
  value?: number;
  className?: string;
}

export function ProgressLine({ value, className }: ProgressLineProps) {
  const ind = value == null;
  return (
    <div
      className={cx('cl-progress', ind && 'cl-progress--ind', className)}
      role="progressbar"
      aria-valuenow={ind ? undefined : Math.round(value * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="cl-progress__bar" style={ind ? undefined : { width: clamp(value, 0, 1) * 100 + '%' }} />
    </div>
  );
}
