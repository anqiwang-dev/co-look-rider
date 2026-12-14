import { forwardRef, useImperativeHandle, useRef } from 'react';
import type { City } from '../data/types';
import { PanMap, S_MAX, type Box, type PanMapHandle } from '../mobile/PanMap';
import { Picto } from '../mobile/HazardPicker';
import { Bubble } from './Bubble';
import './pl.css';

/* the community map, simpler (dec 14, anqi: "the map is broken up", "too many words",
   "hard to work", "put other riders' photos in"): the street plate, and on it each place
   as one round mark, its colour and size by how many reports it holds, the count inside.
   places close together on screen gather into one mark with their sum, and a tap on that
   zooms in to part them; a tap on a single place opens it. the busiest places with a
   rider's photo from there show the photo itself, round, with the count on its corner.
   no words on the map, no legend under it. */

export interface MapPlace {
  key: string;
  x: number;
  y: number;
  n: number;
  /** a rider's photo from within 40 m of it (another rider's in its blurred copy) */
  photo?: string;
  /** its most reported kind, for the drawing when there is no photo */
  tag?: string;
}

/** px: places closer than this on screen gather into one bubble */
const GATHER = 50;

/** a rider's photo on the map, where it was taken (another rider's, blurred) */
export interface MapPhoto {
  key: string;
  x: number;
  y: number;
  src: string;
  tag: string;
}

interface Mark {
  x: number;
  y: number;
  n: number;
  members: MapPlace[];
  photo?: string;
}

export const PlaceMap = forwardRef<
  PanMapHandle,
  {
    city: City;
    places: MapPlace[];
    start: { x: number; y: number; s: number };
    height?: string;
    selected?: string | null;
    onPlace: (key: string) => void;
    onSettle?: (b: Box) => void;
    onMiss?: () => void;
    /** riders' photos, shown once the map is close enough in */
    photos?: MapPhoto[];
    onPhoto?: (p: MapPhoto) => void;
  }
>(function PlaceMap({ city, places, start, height = '56vh', selected, onPlace, onSettle, onMiss, photos = [], onPhoto }, ref) {
  const inner = useRef<PanMapHandle>(null);
  useImperativeHandle(ref, () => ({
    flyTo: (x, y, s) => inner.current?.flyTo(x, y, s),
    centre: (x, y) => inner.current?.centre?.(x, y),
  }));
  const fly = (x: number, y: number, s: number) => inner.current?.flyTo(x, y, s);
  return (
    <div className="pl-placemap">
      <PanMap
        ref={inner}
        city={city}
        start={start}
        height={height}
        label="the community map: drag to move, pinch or the buttons to zoom, tap a place to open it"
        className="pl-placemap__pan"
        onSettle={onSettle}
        onTap={() => onMiss?.()}
      >
        {(v, w, h) => {
          const px = (x: number) => (x - v.x) * v.s;
          const py = (y: number) => (y - v.y) * v.s;
          // gather: the busiest first, each later place joins the first mark within reach
          const marks: Mark[] = [];
          [...places]
            .sort((a, b) => b.n - a.n)
            .forEach((p) => {
              const x = px(p.x);
              const y = py(p.y);
              if (x < -30 || y < -30 || x > w + 30 || y > h + 30) return;
              const m = marks.find((k) => Math.hypot(k.x - x, k.y - y) < GATHER);
              if (m) {
                m.n += p.n;
                m.members.push(p);
                if (!m.photo && p.photo) m.photo = p.photo;
              } else marks.push({ x, y, n: p.n, members: [p], photo: p.photo });
            });
          // riders' photos between the places, close in, where no place bubble already shows one
          const pics =
            v.s >= 0.75
              ? photos
                  .map((p) => ({ p, x: px(p.x), y: py(p.y) }))
                  .filter(({ x, y }) => x > -20 && y > -10 && x < w + 20 && y < h + 50)
                  .filter(({ x, y }) => !marks.some((m) => Math.hypot(m.x - x, m.y - y) < 40))
                  .filter((a, i, all) => !all.slice(0, i).some((b) => Math.hypot(b.x - a.x, b.y - a.y) < 34))
              : [];
          return (
            <>
              {pics.map(({ p, x, y }, i) => (
                <Bubble key={p.key} x={x} y={y} photo={p.src} tag={p.tag} size={32} state="sent" delay={i * 30} label="a rider's photo from here: open" onClick={() => onPhoto?.(p)} />
              ))}
              {[...marks]
                .sort((a, b) => a.y - b.y)
                .map((m, i) => {
                  const one = m.members.length === 1;
                  const on = !!selected && m.members.some((p) => p.key === selected);
                  const tap = () => {
                    if (one || v.s >= S_MAX * 0.8) onPlace(m.members[0].key);
                    else fly(m.members[0].x, m.members[0].y, Math.min(S_MAX, v.s * 2.4));
                  };
                  const name = one ? `a place with ${m.n} ${m.n === 1 ? 'report' : 'reports'}` : `${m.members.length} places, ${m.n} reports: zoom in`;
                  const top = [...m.members].sort((a, b) => b.n - a.n)[0];
                  return (
                    <Bubble
                      key={m.members[0].key}
                      x={m.x}
                      y={m.y}
                      photo={m.photo}
                      tag={top.tag}
                      n={m.n}
                      state={one ? 'place' : 'many'}
                      size={Math.round(Math.min(50, 36 + Math.sqrt(m.n) * 2.2))}
                      on={on}
                      delay={i * 25}
                      label={name}
                      onClick={tap}
                    />
                  );
                })}
            </>
          );
        }}
      </PanMap>
    </div>
  );
});

/** a place's picture in a list: its photo, else the drawing of its kind on a tinted tile */
export function PlaceThumb({ photo, tag, size = 56 }: { photo?: string; tag?: string; size?: number }) {
  if (photo) return <img className="pl-ph pl-thumb" src={photo} alt="" loading="lazy" style={{ width: size, height: size }} />;
  return (
    <span className="pl-thumb pl-thumb--none" style={{ width: size, height: size }} aria-hidden>
      <Picto tag={tag || 'other'} />
    </span>
  );
}
