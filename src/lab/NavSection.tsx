import { useState } from 'react';
import { Nav } from '../components/Nav';

export function NavSection() {
  const [active, setActive] = useState('rides');
  return <Nav active={active} onNavigate={setActive} right="roman" />;
}
