import rough from 'roughjs';

/* the kinds as small line drawings in anqi's hand (dec 14, late: "not yellow and blue dots;
   little bubbles with your photo, or a tiny line drawing", after her blue sketches of riders
   from behind). each kind is drawn once from a few plain shapes, then roughened the same way
   every time (a fixed seed), so a door zone always looks like the same quick sketch. the
   drawings live on a 48 by 48 square and take their colour from the page (--pl-sketch). */

type Shape =
  | ['line', number, number, number, number]
  | ['lines', [number, number][]]
  | ['poly', [number, number][], boolean?]
  | ['circle', number, number, number, boolean?]
  | ['ellipse', number, number, number, number, boolean?]
  | ['rect', number, number, number, number]
  | ['path', string];

const bike = (x: number, y: number, r = 7): Shape[] => [
  ['circle', x, y, r],
  ['circle', x + r * 1.75, y, r],
  ['lines', [[x, y], [x + r * 0.75, y - r * 1.05], [x + r * 1.4, y - r * 1.05], [x + r * 1.75, y]]],
  ['lines', [[x + r * 0.75, y - r * 1.05], [x + r * 0.95, y]]],
  ['line', x + r * 0.5, y - r * 1.35, x + r * 1.0, y - r * 1.35],
  ['lines', [[x + r * 1.4, y - r * 1.05], [x + r * 1.5, y - r * 1.5], [x + r * 1.75, y - r * 1.55]]],
];

const carTop = (x: number, y: number, w: number, h: number): Shape[] => [
  ['path', `M${x + 3} ${y} L${x + w - 3} ${y} Q${x + w} ${y} ${x + w} ${y + 3} L${x + w} ${y + h - 3} Q${x + w} ${y + h} ${x + w - 3} ${y + h} L${x + 3} ${y + h} Q${x} ${y + h} ${x} ${y + h - 3} L${x} ${y + 3} Q${x} ${y} ${x + 3} ${y} Z`],
  ['line', x + 2, y + h * 0.26, x + w - 2, y + h * 0.26],
  ['line', x + 2, y + h * 0.78, x + w - 2, y + h * 0.78],
];

const carSide = (x: number, y: number, w: number): Shape[] => {
  const h = w * 0.42;
  return [
    ['path', `M${x} ${y} L${x} ${y - h * 0.5} Q${x + w * 0.04} ${y - h * 0.62} ${x + w * 0.2} ${y - h * 0.66} L${x + w * 0.32} ${y - h} L${x + w * 0.7} ${y - h} L${x + w * 0.84} ${y - h * 0.62} Q${x + w} ${y - h * 0.58} ${x + w} ${y - h * 0.4} L${x + w} ${y} Z`],
    ['circle', x + w * 0.24, y, w * 0.13],
    ['circle', x + w * 0.76, y, w * 0.13],
  ];
};

const DRAWINGS: Record<string, Shape[]> = {
  // a parked car from above, its door swung open into the lane
  'door zone': [
    ...carTop(9, 4, 15, 40),
    ['poly', [[24, 16], [37, 23], [35.5, 26.5], [24, 21]]],
    ['path', 'M40 12 Q45 19 42 28'],
  ],
  // the bike lane's edges and a car standing in it
  'vehicle in bike lane': [
    ['line', 6, 3, 6, 45],
    ['line', 42, 3, 42, 12],
    ['line', 42, 19, 42, 29],
    ['line', 42, 36, 42, 45],
    ...carTop(14, 9, 20, 30),
  ],
  // a rider, and a car passing close
  'close pass': [
    ...bike(6, 40, 5),
    ...carSide(22, 37, 24),
    ['line', 24, 16, 34, 16],
    ['line', 29, 11, 42, 11],
  ],
  // the road running away, a hole in it
  'pothole or surface defect': [
    ['line', 7, 45, 17, 4],
    ['line', 41, 45, 31, 4],
    ['ellipse', 24, 30, 18, 9, true],
    ['lines', [[15, 30], [11, 26]]],
    ['lines', [[33, 31], [37, 36]]],
  ],
  // leaves and a stone on the road's edge
  debris: [
    ['line', 4, 40, 44, 40],
    ['path', 'M7 34 Q14 24 23 32 Q14 39 7 34 Z'],
    ['line', 9, 34, 21, 32],
    ['path', 'M24 35 Q30 28 37 33 Q30 38 24 35 Z'],
    ['circle', 40, 33, 4],
  ],
  // a cone standing in the lane
  'blocked or missing lane': [
    ['line', 6, 3, 6, 45],
    ['line', 42, 3, 42, 14],
    ['line', 42, 21, 42, 31],
    ['line', 42, 38, 42, 45],
    ['poly', [[24, 6], [16, 37], [32, 37]]],
    ['line', 19.5, 25, 28.5, 25],
    ['line', 13, 38, 35, 38],
  ],
  // two streets crossing, the zebra across one
  'dangerous intersection': [
    ['lines', [[3, 15], [15, 15], [15, 3]]],
    ['lines', [[33, 3], [33, 15], [45, 15]]],
    ['lines', [[3, 33], [15, 33], [15, 45]]],
    ['lines', [[33, 45], [33, 33], [45, 33]]],
    ['line', 19, 36, 19, 43],
    ['line', 24, 36, 24, 43],
    ['line', 29, 36, 29, 43],
  ],
  // a striped barrier on two legs
  construction: [
    ['rect', 5, 15, 38, 11],
    ['line', 12, 26, 18, 15],
    ['line', 22, 26, 28, 15],
    ['line', 32, 26, 38, 15],
    ['line', 10, 26, 8, 42],
    ['line', 38, 26, 40, 42],
    ['circle', 24, 9, 4],
  ],
  // anything else: a speech bubble with a mark in it
  other: [
    ['path', 'M10 7 L38 7 Q42 7 42 11 L42 28 Q42 32 38 32 L22 32 L14 40 L15 32 L10 32 Q6 32 6 28 L6 11 Q6 7 10 7 Z'],
    ['line', 24, 12, 24, 22],
    ['circle', 24, 27, 1.6],
  ],
};

export interface SketchPath {
  d: string;
  /** its line's weight; hachure (a hole, a wheel) is lighter than the outline */
  w: number;
}

const cache = new Map<string, SketchPath[]>();

/** the kind's drawing as svg paths on a 48 square */
export function sketchOf(tag: string): SketchPath[] {
  const key = DRAWINGS[tag] ? tag : 'other';
  const hit = cache.get(key);
  if (hit) return hit;
  const g = rough.generator();
  const opts = { roughness: 0.75, bowing: 1.1, strokeWidth: 2.1, seed: 7 + key.length * 13, stroke: 'currentColor', disableMultiStroke: true, preserveVertices: true };
  const filled = { ...opts, fill: 'currentColor', fillStyle: 'hachure', hachureGap: 3.4, hachureAngle: -35, fillWeight: 1.3 };
  const out: SketchPath[] = [];
  DRAWINGS[key].forEach((s, i) => {
    const o = { ...opts, seed: opts.seed + i };
    const f = { ...filled, seed: opts.seed + i };
    let dr;
    switch (s[0]) {
      case 'line':
        dr = g.line(s[1], s[2], s[3], s[4], o);
        break;
      case 'lines':
        dr = g.linearPath(s[1], o);
        break;
      case 'poly':
        dr = g.polygon(s[1], s[2] ? f : o);
        break;
      case 'circle':
        dr = g.circle(s[1], s[2], s[3] * 2, s[4] ? f : o);
        break;
      case 'ellipse':
        dr = g.ellipse(s[1], s[2], s[3], s[4], s[5] ? f : o);
        break;
      case 'rect':
        dr = g.rectangle(s[1], s[2], s[3], s[4], o);
        break;
      default:
        dr = g.path(s[1], o);
    }
    g.toPaths(dr).forEach((p) => out.push({ d: p.d, w: p.strokeWidth }));
  });
  cache.set(key, out);
  return out;
}
