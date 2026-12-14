import { useState } from 'react';
import { Filmstrip } from '../components/Filmstrip';
import { sampleRide } from '../data/fixtures';

export function FilmstripSection() {
  const [time, setTime] = useState(sampleRide.events[7].t);
  const [selectedId, setSelectedId] = useState<string | null>(sampleRide.events[7].id);
  return (
    <div style={{ padding: '150px 32px 16px' }}>
      <Filmstrip time={time} onScrub={setTime} selectedId={selectedId} onSelect={(e) => setSelectedId(e.id)} />
    </div>
  );
}
