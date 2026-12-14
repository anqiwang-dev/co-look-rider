import { Fragment } from 'react';
import { cx } from '../lib/util';
import './OptionList.css';

export interface OptionListProps {
  options: (string | { value: string; label: string })[];
  value?: string | string[] | null;
  onChange?: (value: any) => void;
  multiple?: boolean;
  direction?: 'column' | 'row';
  size?: 'ui' | 'small';
  separator?: string;
  label?: string;
  className?: string;
}

export function OptionList({ options, value, onChange, multiple, direction = 'column', size = 'ui', separator, label, className }: OptionListProps) {
  const opts = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  const sel = (v: string) => (multiple ? ((value as string[]) || []).includes(v) : value === v);
  const pick = (v: string) => {
    if (!onChange) return;
    if (multiple) {
      const cur = (value as string[]) || [];
      onChange(cur.includes(v) ? cur.filter((x) => x !== v) : cur.concat(v));
    } else onChange(v);
  };
  return (
    <div
      className={cx('cl-opts', direction === 'row' && 'cl-opts--row', size === 'small' && 'cl-opts--small', className)}
      role="group"
      aria-label={label}
    >
      {opts.map((o, i) => (
        <Fragment key={o.value}>
          {i > 0 && separator ? (
            <span className="cl-sep" aria-hidden>
              {separator}
            </span>
          ) : null}
          <button type="button" className="cl-opt" aria-pressed={sel(o.value)} onClick={() => pick(o.value)}>
            {o.label}
          </button>
        </Fragment>
      ))}
    </div>
  );
}
