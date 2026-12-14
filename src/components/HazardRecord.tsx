import type { Hazard, Report } from '../data/types';
import { sampleHazard } from '../data/fixtures';
import { cx } from '../lib/util';
import { TextLink } from './TextLink';
import { EmptyLine } from './EmptyLine';
import { ReportRow } from './ReportRow';
import './NewsItem.css';
import './HazardRecord.css';

export interface HazardRecordProps {
  hazard?: Hazard;
  onOpenReport?: (report: Report) => void;
  className?: string;
}

export function HazardRecord({ hazard = sampleHazard, onOpenReport, className }: HazardRecordProps) {
  const z = hazard;
  return (
    <div className={cx('cl-hazard', className)}>
      <p className="heading">{z.tag}</p>
      <p className="ui cl-hazard__place">{z.place}</p>
      <p className="cl-hazard__count">
        <b>{z.count}</b> confirmations from <b>{z.riders}</b> riders, {z.first} to {z.last}
      </p>
      <p className="small cl-hazard__label">confirmation history</p>
      <ol className="cl-hazard__hist">
        {z.history.map((x, i) => (
          <li key={i}>
            <span className="cl-news__date">{x.date}</span>
            <span>{x.text}</span>
          </li>
        ))}
      </ol>
      <p className="small cl-hazard__label">reports</p>
      {z.reports.length ? z.reports.map((r) => <ReportRow key={r.id} report={r} onClick={onOpenReport} className="cl-report--compact" />) : <EmptyLine>no reports yet.</EmptyLine>}
      <p className="cl-evi__actions">
        <TextLink>start a report</TextLink>
        <TextLink>co-sign</TextLink>
      </p>
    </div>
  );
}
