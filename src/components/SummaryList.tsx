import { Fragment, type ReactNode } from 'react';
import { cx } from '../lib/util';
import './SummaryList.css';

export interface SummaryListProps {
  items: { label: ReactNode; value: ReactNode }[];
  className?: string;
}

export function SummaryList({ items, className }: SummaryListProps) {
  return (
    <dl className={cx('cl-sum', className)}>
      {items.map((it, i) => (
        <Fragment key={i}>
          <dt>{it.label}</dt>
          <dd>{it.value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}
