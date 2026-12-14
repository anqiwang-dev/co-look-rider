import type { ReactNode } from 'react';
import { cx } from '../lib/util';
import './EmptyLine.css';

export interface EmptyLineProps {
  children?: ReactNode;
  className?: string;
}

export function EmptyLine({ children, className }: EmptyLineProps) {
  return <p className={cx('cl-empty', className)}>{children}</p>;
}
