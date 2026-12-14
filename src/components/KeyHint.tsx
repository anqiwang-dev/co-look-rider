import type { ReactNode } from 'react';
import { cx } from '../lib/util';
import './KeyHint.css';

export interface KeyHintProps {
  children?: ReactNode;
  className?: string;
}

export function KeyHint({ children, className }: KeyHintProps) {
  return (
    <p className={cx('cl-hint', className)}>
      {children || '← → step a second · shift ← → jump between events · j k previous and next event · space play and pause'}
    </p>
  );
}
