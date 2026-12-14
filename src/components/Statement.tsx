import { cx } from '../lib/util';
import './StatsField.css';

export interface StatementProps {
  text: string;
  source?: string;
  className?: string;
}

export function Statement({ text, source, className }: StatementProps) {
  return (
    <div className={cx('cl-statement', className)}>
      <p className="heading">{text}</p>
      {source ? <p className="small cl-statement__src">{source}</p> : null}
    </div>
  );
}
