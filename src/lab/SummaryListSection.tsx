import { SummaryList } from '../components/SummaryList';

export function SummaryListSection() {
  return (
    <div className="cl-pad">
      <SummaryList
        items={[
          { label: 'date', value: 'nov 6, 2026' },
          { label: 'time', value: '07:42 to 07:54' },
          { label: 'distance', value: '2.3 km' },
          { label: 'alerts', value: 12 },
          { label: 'confirmations', value: 5 },
          { label: 'shared hazards touched', value: 3 },
        ]}
      />
    </div>
  );
}
