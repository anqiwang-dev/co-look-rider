import { useEffect, useState } from 'react';

export type Plate = 'light' | 'dark';
const KEY = 'colook-plate';

// the plate chosen on this visit, so a browser that keeps no storage still agrees with itself
let current: Plate | null = null;

export function getPlate(): Plate {
  if (current) return current;
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/* every part that draws with the plate (the top bar, the 3d map, the city end) hears a
   switch at once: one plate for the page, not one per component */
const listeners = new Set<(p: Plate) => void>();

export function usePlate(): [Plate, (p: Plate) => void] {
  const [plate, set] = useState<Plate>(getPlate);
  useEffect(() => {
    listeners.add(set);
    // a switch made between the first draw and this effect
    set(getPlate());
    return () => {
      listeners.delete(set);
    };
  }, []);
  const setPlate = (p: Plate) => {
    current = p;
    document.documentElement.setAttribute('data-theme', p);
    try {
      localStorage.setItem(KEY, p);
    } catch {
      // private windows: the plate still switches for this visit
    }
    listeners.forEach((l) => l(p));
  };
  return [plate, setPlate];
}
