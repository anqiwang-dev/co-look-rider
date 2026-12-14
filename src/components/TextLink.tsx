import type * as React from 'react';
import { cx } from '../lib/util';
import './TextLink.css';

export interface TextLinkProps extends React.HTMLAttributes<HTMLElement> {
  href?: string;
  active?: boolean;
  quiet?: boolean;
  disabled?: boolean;
  children?: React.ReactNode;
}

export function TextLink({ children, href, onClick, active, quiet, disabled, className, ...rest }: TextLinkProps) {
  const cls = cx('cl-link', active && 'cl-link--active', quiet && 'cl-link--quiet', className);
  if (href) {
    return (
      <a href={href} className={cls} onClick={onClick} aria-current={active ? 'page' : undefined} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <button type="button" className={cls} onClick={onClick} disabled={disabled} aria-pressed={active === undefined ? undefined : !!active} {...rest}>
      {children}
    </button>
  );
}
