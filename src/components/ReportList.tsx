import type { Report } from '../data/types';
import { sampleReports } from '../data/fixtures';
import { cx } from '../lib/util';
import { OptionList } from './OptionList';
import { EmptyLine } from './EmptyLine';
import { ReportRow } from './ReportRow';
import './ReportList.css';

export interface ReportListProps {
  drafts?: Report[];
  sent?: Report[];
  sort?: string;
  onSort?: (sort: string) => void;
  onOpen?: (report: Report) => void;
  className?: string;
}

export function ReportList({ drafts, sent, sort = 'by date', onSort, onOpen, className }: ReportListProps) {
  if (!drafts && !sent) {
    drafts = sampleReports.filter((r) => r.status === 'draft');
    sent = sampleReports.filter((r) => r.status !== 'draft');
  }
  const group = (title: string, rows: Report[]) => (
    <section className="cl-reports__group">
      <p className="subheading">{title}</p>
      {rows.length ? rows.map((r) => <ReportRow key={r.id} report={r} onClick={onOpen} />) : <EmptyLine>no reports. confirm a hazard in a ride to start one.</EmptyLine>}
    </section>
  );
  return (
    <div className={cx('cl-reports', className)}>
      <OptionList direction="row" size="small" separator="·" options={['by date', 'by confirmations', 'by status']} value={sort} onChange={onSort} label="sort" />
      {group('drafts', drafts || [])}
      {group('sent', sent || [])}
    </div>
  );
}
