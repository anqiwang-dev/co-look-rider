import type { ReactNode } from 'react';
import { cx } from '../lib/util';
import { TextLink } from './TextLink';
import './Nav.css';

export interface NavProps {
  active?: string;
  onNavigate?: (section: string) => void;
  items?: string[];
  right?: ReactNode;
  className?: string;
}

export function Nav({ active = 'rides', onNavigate, items = ['rides', 'reports', 'news'], right, className }: NavProps) {
  return (
    <nav className={cx('cl-nav', className)}>
      <span className="cl-nav__mark">co-look</span>
      {items.map((it) => (
        <TextLink key={it} active={it === active} onClick={() => onNavigate && onNavigate(it)}>
          {it}
        </TextLink>
      ))}
      {right ? <span className="cl-nav__right">{right}</span> : null}
    </nav>
  );
}
