import type { ReactNode } from 'react';
import { cx } from '../lib/util';
import './StatStrip.css';

export interface StatStripProps {
  items: { label: string; value: ReactNode; typical?: ReactNode }[];
  className?: string;
}

export function StatStrip({ items, className }: StatStripProps) {
  return (
    <p className={cx('cl-stat', className)}>
      {items.map((it, i) => (
        <span key={i} className="cl-stat__item">
          <span className="cl-stat__label">{it.label} </span>
          <b>{it.value}</b>
          {it.typical != null ? <span className="cl-stat__typ"> typical {it.typical}</span> : null}
        </span>
      ))}
    </p>
  );
}
