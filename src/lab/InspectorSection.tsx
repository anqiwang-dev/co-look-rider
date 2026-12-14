import { Inspector } from '../components/Inspector';
import { RideSummary } from '../components/RideSummary';

export function InspectorSection() {
  return (
    <div style={{ display: 'flex' }}>
      <Inspector style={{ minHeight: 540 }}>
        <RideSummary />
      </Inspector>
    </div>
  );
}
