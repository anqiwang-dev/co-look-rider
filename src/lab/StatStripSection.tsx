import { StatStrip } from '../components/StatStrip';

export function StatStripSection() {
  return (
    <div className="cl-pad">
      <StatStrip
        items={[
          { label: 'alerts / mi', value: '8.4', typical: 3.1 },
          { label: 'confirms / mi', value: '3.5', typical: 1.2 },
          { label: 'closest pass', value: '0.4 m', typical: '0.9 m' },
        ]}
      />
    </div>
  );
}
