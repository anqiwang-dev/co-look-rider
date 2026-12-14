import { TAGS } from '../data/tags';
import { cx } from '../lib/util';

/* what was it, as pictures: each hazard type as a small line drawing in the same hand as
   the opening, three to a row, a short name beneath. hover or tap draws the line in again.
   the stored tag stays the full phrase from the brief (tags.ts); only the label is short.
   a deliberate exception to "no icons", at anqi's request: the words alone were hard to
   tell apart at a glance. */

// 24 x 24 icons (anqi's call, nov 30: rounder, fewer strokes, read as icons): round ends and
// joins, two to four strokes each, one path so the line can draw itself in
export const PICTOS: Record<string, string> = {
  // from above: the road between its edges, a hole in it
  'pothole or surface defect': 'M2.5 6.5h19 M2.5 17.5h19 M6.5 12a5.5 2.75 0 1 0 11 0a5.5 2.75 0 1 0-11 0',
  // two rocks on the road and a shard
  debris: 'M3 19.5h18 M5 19.5a3.5 3.5 0 0 1 7 0 M14 19.5a2.5 2.5 0 0 1 5 0 M14.5 11.5l2-4 2 4z',
  // a car on the dashed bike lane
  'vehicle in bike lane': 'M5 15H3.5v-3l2.5-5h12l2.5 5v3H19 M9 15h6 M5 15a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M15 15a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M3 20.5h3.5 M10.25 20.5h3.5 M17.5 20.5h3.5',
  // from above: a parked car, its door open toward the rider
  'door zone': 'M5 3h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M11 8.5l6 3.5 M17.5 18.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  // from above: a car and a rider side by side, no room between
  'close pass': 'M5 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M17 10v10 M15 10h4 M17 6v.01',
  // a striped barrier across the lane
  'blocked or missing lane': 'M4 8h16a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2z M9.5 8l-3 6 M17.5 8l-3 6 M5 14v6 M19 14v6',
  // two ways meeting
  'dangerous intersection': 'M3 13h13 M13 10l3 3-3 3 M11 21V8 M8 11l3-3 3 3',
  // a cone
  construction: 'M10.5 4h3l4 14.5h-11z M8.4 11.5h7.2 M4 20.5h16',
  // a warning sign
  other: 'M12 3.5l9.5 16.5h-19z M12 10v4 M12 17.25v.01',
};


/** the short names under the drawings and on the map's labels */
export const SHORT: Record<string, string> = {
  'pothole or surface defect': 'pothole',
  debris: 'debris',
  'vehicle in bike lane': 'car in bike lane',
  'door zone': 'door zone',
  'close pass': 'close pass',
  'blocked or missing lane': 'blocked lane',
  'dangerous intersection': 'intersection',
  construction: 'construction',
  other: 'other',
};

export function Picto({ tag, className }: { tag: string; className?: string }) {
  const d = PICTOS[tag] || PICTOS.other;
  return (
    <svg viewBox="0 0 24 24" className={cx('cl-m-pict', className)} aria-hidden>
      <path d={d} pathLength={1} />
    </svg>
  );
}

export interface HazardPickerProps {
  value: string | null;
  onChange: (tag: string) => void;
}

export function HazardPicker({ value, onChange }: HazardPickerProps) {
  return (
    <div className="cl-m-picker" role="radiogroup" aria-label="what was it">
      {TAGS.map((t) => (
        <button key={t} type="button" role="radio" aria-checked={value === t} title={t} className={cx('cl-m-pick', value === t && 'cl-m-pick--on')} onClick={() => onChange(t)}>
          <Picto tag={t} />
          <span className="cl-m-pick__label">{SHORT[t] || t}</span>
        </button>
      ))}
    </div>
  );
}
