import { useState } from 'react';
import { RideList } from '../components/RideList';
import { sampleRides } from '../data/fixtures';

export function RideListSection() {
  const [currentId, setCurrentId] = useState(sampleRides[0].id);
  return <RideList currentId={currentId} onSelect={(r) => setCurrentId(r.id)} uploading />;
}
