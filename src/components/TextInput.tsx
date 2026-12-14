import { useId } from 'react';
import { cx } from '../lib/util';
import './TextInput.css';

export interface TextInputProps {
  label?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  id?: string;
  className?: string;
}

export function TextInput({ label, value, defaultValue, onChange, placeholder, multiline, rows = 3, className, id }: TextInputProps) {
  const uid = useId();
  const iid = id || 'in' + uid.replace(/[^a-zA-Z0-9]/g, '');
  const props = {
    id: iid,
    className: 'cl-input',
    value,
    defaultValue,
    placeholder,
    onChange: onChange
      ? (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value)
      : undefined,
  };
  return (
    <div className={cx('cl-field', className)}>
      {label ? (
        <label htmlFor={iid} className="cl-field__label small">
          {label}
        </label>
      ) : null}
      {multiline ? <textarea rows={rows} {...props} /> : <input type="text" {...props} />}
    </div>
  );
}
