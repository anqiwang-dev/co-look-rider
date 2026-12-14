/* ride selection shared by the desktop and phone rides screens. real rides imported by
   scripts/import-ride.ts are listed first and load with the plate they were parsed against;
   the fixture ride on the schematic plate remains the fallback. */
import { useEffect, useMemo, useState } from 'react';
import type { City, Ride, RideListItem } from './types';
import { sampleCity, sampleRide, sampleRides } from './fixtures';

export interface RealRideEntry extends RideListItem {
  plate: string;
}

export function useRideSelection() {
  const [entries, setEntries] = useState<RealRideEntry[]>([]);
  const [base, setBase] = useState<Ride>(sampleRide);
  const [city, setCity] = useState<City>(sampleCity);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [time, setTime] = useState(sampleRide.events[7].t);
  const [selectedId, setSelectedId] = useState<string | null>(sampleRide.events[7].id);

  const open = async (e: RealRideEntry) => {
    const [r, c] = await Promise.all([
      fetch(`/rides/${e.id}.json`).then((x) => x.json() as Promise<Ride>),
      fetch(`/plates/${e.plate}.json`).then((x) => x.json() as Promise<City>),
    ]);
    setBase(r);
    setCity(c);
    setDismissed([]);
    setTime(r.events[0]?.t ?? 0);
    setSelectedId(r.events[0]?.id ?? null);
  };

  useEffect(() => {
    let on = true;
    fetch('/rides/index.json')
      .then((r) => (r.ok ? (r.json() as Promise<RealRideEntry[]>) : []))
      .then((list) => {
        if (!on || !Array.isArray(list)) return;
        setEntries(list);
        if (list[0]) open(list[0]);
      })
      .catch(() => {});
    return () => {
      on = false;
    };
  }, []);

  const select = (id: string) => {
    const real = entries.find((e) => e.id === id);
    if (real) {
      open(real);
      return;
    }
    setBase(sampleRide);
    setCity(sampleCity);
    setDismissed([]);
    setTime(sampleRide.events[7].t);
    setSelectedId(sampleRide.events[7].id);
  };

  const dismiss = (id: string) => {
    setDismissed((d) => d.concat(id));
    setSelectedId(null);
  };

  const ride = useMemo(() => ({ ...base, events: base.events.filter((e) => !dismissed.includes(e.id)) }), [base, dismissed]);
  const listItems: RideListItem[] = useMemo(() => [...entries, ...sampleRides], [entries]);

  return { ride, city, listItems, select, dismiss, time, setTime, selectedId, setSelectedId };
}
