import type { CSSProperties, ReactNode } from 'react';
import { cx } from '../lib/util';
import './Inspector.css';

export interface InspectorProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function Inspector({ children, className, style }: InspectorProps) {
  return (
    <aside className={cx('cl-inspector', className)} style={style}>
      {children}
    </aside>
  );
}
