import { Inspector } from '../components/Inspector';
import { EventInspector } from '../components/EventInspector';
import { sampleRide } from '../data/fixtures';

export function EventInspectorSection() {
  return (
    <div style={{ display: 'flex' }}>
      <Inspector>
        <EventInspector event={sampleRide.events[7]} />
      </Inspector>
    </div>
  );
}
