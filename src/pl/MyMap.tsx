import { useEffect, useMemo, useRef, useState } from 'react';
import type { City } from '../data/types';
import { PanMap, S_MAX, type PanMapHandle } from '../mobile/PanMap';
import { hazardOn } from '../mobile/geo';
import { loadPlate, photoOf, type MyHazard } from '../mobile/store';
import { SHORT } from '../mobile/HazardPicker';
import { Bubble } from './Bubble';

/* your reports on the map (dec 14, late, anqi: "not yellow dots and blue dots"): each one a
   bubble with the photo from your ride, or the kind drawn by hand where there is none; a
   breathing indigo dot on the ones still yours to send. reports close together on screen
   gather into one bubble with their count, and a tap on it moves in. */

const GATHER = 46;

export function MyMap({ hazards, fresh, onSelect, height = '280px' }: { hazards: MyHazard[]; fresh: string[]; onSelect: (id: string) => void; height?: string }) {
  const [city, setCity] = useState<City | null>(null);
  useEffect(() => {
    let on = true;
    loadPlate('area')
      .then((c) => on && setCity(c))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);
  const placed = useMemo(() => {
    const out: { h: MyHazard; at: [number, number] }[] = [];
    if (city)
      hazards.forEach((h) => {
        const at = hazardOn(city, h);
        if (at) out.push({ h, at });
      });
    return out;
  }, [city, hazards]);
  const freshSet = new Set(fresh);
  const pan = useRef<PanMapHandle>(null);
  if (!city) return <div className="cl-pan cl-pan--wait" style={{ height }} />;
  return (
    <PanMap ref={pan} city={city} start={{ fit: placed.map((p) => p.at), maxS: 1.5, pad: [90, 110] }} height={height} className="cl-fm__pan pl-mymap" label="your reports: drag to move, pinch or the buttons to zoom, tap a bubble to open it">
      {(v, w, h) => {
        const marks: { x: number; y: number; items: MyHazard[] }[] = [];
        // new ones first, so a gathered bubble shows something still to send
        [...placed]
          .sort((a, b) => Number(freshSet.has(b.h.id)) - Number(freshSet.has(a.h.id)))
          .forEach(({ h: hz, at }) => {
            const x = (at[0] - v.x) * v.s;
            const y = (at[1] - v.y) * v.s;
            if (x < -40 || y < -10 || x > w + 40 || y > h + 60) return;
            const m = marks.find((k) => Math.hypot(k.x - x, k.y - y) < GATHER);
            if (m) m.items.push(hz);
            else marks.push({ x, y, items: [hz] });
          });
        return marks
          .sort((a, b) => a.y - b.y)
          .map((m, i) => {
            const first = m.items[0];
            const at = placed.find((p) => p.h.id === first.id)!.at;
            const ph = photoOf(first);
            const isNew = m.items.some((x) => freshSet.has(x.id));
            const one = m.items.length === 1;
            return (
              <Bubble
                key={first.id}
                x={m.x}
                y={m.y}
                photo={ph.none ? undefined : ph.src}
                tag={first.tag}
                n={m.items.length}
                state={isNew ? 'new' : one ? 'sent' : 'many'}
                size={one ? 40 : 44}
                delay={i * 45}
                label={one ? `${SHORT[first.tag] || first.tag}${isNew ? ', not sent yet' : ', sent'}` : `${m.items.length} reports here: zoom in`}
                onClick={() => (one || v.s >= S_MAX * 0.8 ? onSelect(first.id) : pan.current?.flyTo(at[0], at[1], Math.min(S_MAX, v.s * 2.6)))}
              />
            );
          });
      }}
    </PanMap>
  );
}
