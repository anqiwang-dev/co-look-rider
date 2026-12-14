import { useState } from 'react';
import { ReportList } from '../components/ReportList';

export function ReportListSection() {
  const [sort, setSort] = useState('by date');
  return (
    <div className="cl-pad">
      <ReportList sort={sort} onSort={setSort} />
    </div>
  );
}
