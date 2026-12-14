import { cx } from '../lib/util';

/* the co-look line mark: the bike, the handlebar unit and a few lidar returns ahead of
   it, the same drawing the opening animates. used whole in the opening and small at the
   top of the phone app (anqi's call: the mark in place of the set name there). */

// in drawing order; each stroke picks up near where the last one ended
export const STROKES = [
  'M26 118 a36 36 0 1 0 72 0 a36 36 0 1 0 -72 0', // rear wheel
  'M62 118 L110 66 L184 62 L189 80 L124 118 L62 118', // seat stay, top tube, head tube, down tube, chain stay
  'M124 118 L110 66 L106 54', // seat tube and post
  'M94 54 L116 54', // saddle
  'M189 80 L200 118', // fork
  'M236 118 a36 36 0 1 0 -72 0 a36 36 0 1 0 72 0', // front wheel
  'M184 62 L182 52 L172 50', // stem, bar back to the grip
];
// the unit: forward from the stem along the mount, the box, the lidar puck on top, the camera lens in its face
export const UNIT = 'M182 52 L190 52 L190 41 L208 41 L208 52 L190 52 M192 41 L192 38 L206 38 L206 41 M201.6 46.5 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0';
export const UNIT_BOX = { x: 190, y: 41, w: 18, h: 11 };

// sparse returns ahead of the unit, three waves
export const RETURNS: [number, number, number][] = [];
for (let w = 0; w < 3; w++) {
  const r = 24 + w * 11;
  for (let k = 0; k < 6; k++) {
    const a = ((-38 + k * 15 + w * 4) * Math.PI) / 180;
    RETURNS.push([200 + r * Math.cos(a), 46 + r * Math.sin(a), w]);
  }
}

export interface BikeMarkProps {
  /** rendered width in px; the height follows */
  width?: number;
  /** a palette stop variable for the bike, e.g. var(--stop-60); defaults to ink */
  color?: string;
  /** not yet unlocked: drawn as a dashed outline in the muted tone */
  locked?: boolean;
  className?: string;
}

/** the still mark at small sizes: hairlines that keep their weight, the unit filled,
 *  one wave of returns drawn a touch larger so it survives the scale */
export function BikeMark({ width = 64, color, locked, className }: BikeMarkProps) {
  return (
    <svg className={cx('cl-mark', locked && 'cl-mark--locked', className)} viewBox="20 26 238 132" width={width} height={(width * 132) / 238} style={color && !locked ? { color } : undefined} aria-hidden>
      {STROKES.map((d, i) => (
        <path key={i} d={d} className="cl-mark__line" />
      ))}
      <rect x={UNIT_BOX.x} y={UNIT_BOX.y} width={UNIT_BOX.w} height={UNIT_BOX.h} className="cl-mark__unit" />
      <path d={UNIT} className="cl-mark__line" />
      {RETURNS.filter(([, , w]) => w !== 1).map(([x, y], i) => (
        <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r={3.2} className="cl-mark__dot" />
      ))}
    </svg>
  );
}
