import type * as React from 'react';
import { cx } from '../lib/util';
import './Button.css';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children?: React.ReactNode;
}

export function Button({ children, onClick, disabled, type = 'button', className, ...rest }: ButtonProps) {
  return (
    <button type={type} className={cx('cl-button', className)} onClick={onClick} disabled={disabled} {...rest}>
      {children}
    </button>
  );
}
