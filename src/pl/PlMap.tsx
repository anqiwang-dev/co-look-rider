import { forwardRef } from 'react';
import type { City } from '../data/types';
import { PanMap, type PanMapHandle, type PanStart } from '../mobile/PanMap';

/* the palantir version's map: the city plate in greys, every report a small dot whose
   colour steps with how many reports share its block (the lightest indigo to the busiest
   pink), the places on the queue as numbered labels, and the chosen place's reports drawn
   larger, one dot each. */

export interface MapDot {
  id: string;
  x: number;
  y: number;
  /** reports within one block of it, itself included */
  n: number;
  on?: boolean;
}

export interface MapLabel {
  key: string;
  x: number;
  y: number;
  n: number;
  text: string;
  on?: boolean;
  onTap?: () => void;
}

/** the heat's steps, by reports on one block */
export const HEAT = [
  { from: 1, cls: 'pl-heat1', label: 'fewer' },
  { from: 3, cls: 'pl-heat2', label: '' },
  { from: 6, cls: 'pl-heat3', label: '' },
  { from: 10, cls: 'pl-heat4', label: '' },
  { from: 15, cls: 'pl-heat5', label: 'more' },
];
const heatOf = (n: number) => [...HEAT].reverse().find((h) => n >= h.from)!.cls;

export interface PlMapProps {
  city: City;
  dots: MapDot[];
  labels?: MapLabel[];
  start: PanStart;
  height?: string;
  label: string;
  onDot?: (id: string) => void;
}

export const PlMap = forwardRef<PanMapHandle, PlMapProps>(function PlMap({ city, dots, labels = [], start, height = '100%', label, onDot }, ref) {
  return (
    <div className="pl-map">
      <PanMap ref={ref} city={city} start={start} height={height} label={label} className="pl-map__pan">
        {(v, w, h) => {
          const px = (x: number) => (x - v.x) * v.s;
          const py = (y: number) => (y - v.y) * v.s;
          const r = Math.max(2.5, Math.min(6, v.s * 4));
          const inView = (x: number, y: number) => x > -20 && y > -20 && x < w + 20 && y < h + 20;
          return (
            <>
              {dots.map((d) => {
                const x = px(d.x);
                const y = py(d.y);
                if (!inView(x, y)) return null;
                const s = d.on ? Math.max(7, r * 1.6) : r * 2;
                return (
                  <span
                    key={d.id}
                    className={`pl-dotm ${d.on ? 'pl-dotm--on' : heatOf(d.n)}`}
                    style={{ left: x - s / 2, top: y - s / 2, width: s, height: s }}
                    onClick={onDot ? () => onDot(d.id) : undefined}
                  />
                );
              })}
              {(() => {
                // the chosen place's name first; a name that would sit on another keeps
                // only its number (a tap still opens it)
                const boxes: [number, number, number, number][] = [];
                const hits = (b: [number, number, number, number]) => boxes.some((o) => b[0] < o[0] + o[2] && o[0] < b[0] + b[2] && b[1] < o[1] + o[3] && o[1] < b[1] + b[3]);
                return [...labels]
                  .sort((a, b) => Number(!!b.on) - Number(!!a.on) || a.n - b.n)
                  .map((l) => {
                    const x = px(l.x);
                    const y = py(l.y);
                    if (!inView(x, y)) return null;
                    const full: [number, number, number, number] = [x + 10, y - 12, 34 + l.text.length * 7, 24];
                    const short = hits(full);
                    boxes.push(short ? [x + 10, y - 12, 26, 24] : full);
                    return (
                      <button
                        key={l.key}
                        type="button"
                        className={`pl-maplbl${l.on ? ' pl-maplbl--on' : ''}`}
                        style={{ left: x + 10, top: y - 12, zIndex: l.on ? 2 : 1 }}
                        onClick={l.onTap}
                        aria-label={`${l.n}, ${l.text}`}
                        title={short ? l.text : undefined}
                      >
                        <b>{l.n}</b>
                        {short ? null : l.text}
                      </button>
                    );
                  });
              })()}
            </>
          );
        }}
      </PanMap>
    </div>
  );
});
