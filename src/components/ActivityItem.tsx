import type { ReactNode } from 'react';
import { cx } from '../lib/util';
import './NewsItem.css';
import './ActivityItem.css';

export interface ActivityItemProps {
  date: string;
  children?: ReactNode;
  onClick?: () => void;
  className?: string;
}

export function ActivityItem({ date, children, onClick, className }: ActivityItemProps) {
  return (
    <button type="button" className={cx('cl-row', 'cl-activity', className)} onClick={onClick}>
      <span className="cl-news__date">{date}</span>
      <span className="cl-activity__text">{children}</span>
    </button>
  );
}
