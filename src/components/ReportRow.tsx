import type { Report } from '../data/types';
import { cx } from '../lib/util';
import './ReportRow.css';

export interface ReportRowProps {
  report: Report;
  onClick?: (report: Report) => void;
  className?: string;
}

export function ReportRow({ report: r, onClick, className }: ReportRowProps) {
  return (
    <button type="button" className={cx('cl-row', 'cl-report', className)} onClick={() => onClick && onClick(r)}>
      <span className="cl-report__tag">{r.tag}</span>
      <span className="cl-report__place">{r.place}</span>
      <span className="cl-report__n">
        <b>{r.confirmations}</b> confirmations
      </span>
      <span className="cl-report__n">
        <b>{r.cosigners}</b> co-signers
      </span>
      <span className="cl-report__to">{r.recipient}</span>
      <span className="cl-report__date">{r.date}</span>
      <span className="cl-report__status">{r.status}</span>
    </button>
  );
}
