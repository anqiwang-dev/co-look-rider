import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Report } from '../data/types';
import { sampleReports } from '../data/fixtures';
import { ReportList } from '../components/ReportList';
import { ReportDetail } from './ReportDetail';

const STATUS_ORDER = ['draft', 'sent', 'acknowledged', 'in progress', 'resolved', 'closed without action'];

function sortRows(rows: Report[], sort: string): Report[] {
  const r = rows.slice();
  if (sort === 'by confirmations') r.sort((a, b) => b.confirmations - a.confirmations);
  else if (sort === 'by status') r.sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status));
  return r; // by date: the fixture order is already newest first
}

/* screen 6: the reports ledger */
export function ReportsPage() {
  const navigate = useNavigate();
  const { reportId } = useParams();
  const [sort, setSort] = useState('by date');
  if (reportId) return <ReportDetail />;
  const drafts = sortRows(sampleReports.filter((r) => r.status === 'draft'), sort);
  const sent = sortRows(sampleReports.filter((r) => r.status !== 'draft'), sort);
  return (
    <div className="cl-page" style={{ maxWidth: 1100 }}>
      <ReportList drafts={drafts} sent={sent} sort={sort} onSort={setSort} onOpen={(r) => navigate('/reports/' + r.id)} />
    </div>
  );
}
