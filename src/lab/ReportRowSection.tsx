import { ReportRow } from '../components/ReportRow';
import { sampleReports } from '../data/fixtures';

export function ReportRowSection() {
  return (
    <div className="cl-pad">
      <ReportRow report={sampleReports[2]} />
    </div>
  );
}
