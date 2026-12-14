import type { ReactNode } from 'react';

/* the medals' drawings, dec 14 round 3 (anqi: "make the medals more creative, not all this
   blue; each one a little different, not even a circle: a bike's silhouette, or something
   else"). each medal is its own enamel pin: its own shape and its own colours, cut out with
   a dark outline, hung from the wall's rod by a short ribbon in its colours. the shapes come
   from riding and from the street: a wrapped sweet for the first report (anqi's candy), a
   bell, a speech bubble, a wheel, a bike, a spanner, a street sign, a chainring, a shield, a
   nut, a painted bike lane, a row of houses, a road sign, a star, a map pin, a megaphone, a
   helmet, a heart, a bridge over the river, a laurel; and for the days, a pennant, a tree,
   a firework, the moon and the sun. the medals are the one place colours outside the six
   stops are allowed (anqi's call, nov 29), each marked for the brand check. */

const C = {
  coral: '#ff7a6b', // brand-ok: medal enamel
  coralDeep: '#9b2f26', // brand-ok: medal outline
  mint: '#7fe0c0', // brand-ok: medal enamel
  mintDeep: '#1f7a5c', // brand-ok: medal outline
  lemon: '#ffe14d', // brand-ok: medal enamel
  lemonDeep: '#8a6a00', // brand-ok: medal outline
  sky: '#7cc4ff', // brand-ok: medal enamel
  skyDeep: '#1f5f9e', // brand-ok: medal outline
  lilac: '#b9a6ff', // brand-ok: medal enamel
  lilacDeep: '#4b3a9a', // brand-ok: medal outline
  tangerine: '#ff9f43', // brand-ok: medal enamel
  tangerineDeep: '#97520a', // brand-ok: medal outline
  forest: '#2f8f5b', // brand-ok: medal enamel
  forestDeep: '#174a2f', // brand-ok: medal outline
  lane: '#3aa76d', // brand-ok: bike lane paint
  gold: '#f2c14e', // brand-ok: medal enamel
  goldDeep: '#8f6414', // brand-ok: medal outline
  rose: '#ff8fb1', // brand-ok: medal enamel
  roseDeep: '#a31f55', // brand-ok: medal outline
  teal: '#2bb3b1', // brand-ok: medal enamel
  tealDeep: '#11605f', // brand-ok: medal outline
  steel: '#d3d8e4', // brand-ok: medal metal
  steelDeep: '#5d6680', // brand-ok: medal outline
  terracotta: '#e0754f', // brand-ok: medal enamel
  sign: '#ffd23f', // brand-ok: road sign yellow
  signInk: '#2a2a2a', // brand-ok: road sign black
  magenta: '#e0459b', // brand-ok: medal enamel
  red: '#d9343f', // brand-ok: medal enamel
  white: '#ffffff', // brand-ok: medal enamel
};
const INK = 'var(--stop-0)';
const INDIGO = 'var(--stop-40)';

/** what each medal is drawn as: its two ribbon colours and its shape */
interface Pin {
  ribbon: [string, string];
  draw: () => ReactNode;
}

const ol = (stroke: string, w = 3.5) => ({ stroke, strokeWidth: w, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const });
const label = (t: string, x: number, y: number, size: number, fill: string) => (
  <text x={x} y={y} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: size, fill }}>
    {t}
  </text>
);
/** a bike in thick strokes, its outline first, then its colour, about 64 wide at s 1 */
const bike = (x: number, y: number, s: number, fill: string, edge: string, w = 7) => {
  const d = ['M-14 0 a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0', 'M38 0 a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0', 'M0 0 L18 -24 L44 -24 L52 0', 'M18 -24 L28 0 L44 -24', 'M28 0 L14 -32', 'M8 -32 h12', 'M44 -24 L40 -36 h8'];
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} style={{ fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' }}>
      {d.map((p, i) => (
        <path key={'e' + i} d={p} style={{ stroke: edge, strokeWidth: w + 5 }} />
      ))}
      {d.map((p, i) => (
        <path key={'f' + i} d={p} style={{ stroke: fill, strokeWidth: w }} />
      ))}
    </g>
  );
};
/** points round a centre, alternating two radii: stars, gears, bursts */
const ring = (cx: number, cy: number, n: number, r1: number, r2: number, turn = -90) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = ((turn + (i * 180) / n) * Math.PI) / 180;
    const r = i % 2 ? r2 : r1;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
const gear = (cx: number, cy: number, teeth: number, r: number, h: number) =>
  Array.from({ length: teeth * 4 }, (_, i) => {
    const step = (Math.PI * 2) / (teeth * 4);
    const a = i * step - Math.PI / 2;
    const rr = i % 4 === 1 || i % 4 === 2 ? r + h : r;
    return `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
const shine = (d: string) => <path d={d} style={{ fill: 'none', stroke: C.white, strokeWidth: 3, strokeLinecap: 'round' }} />;

const PINS: Record<string, Pin> = {
  /* ---- the twenty point medals ---- */
  'step-10': {
    // first report: anqi's candy, as a wrapped sweet
    ribbon: [C.rose, C.mint],
    draw: () => (
      <g>
        <polygon points="6,36 36,52 36,68 6,84 14,60" style={{ fill: C.lemon, ...ol(C.roseDeep) }} />
        <polygon points="114,36 84,52 84,68 114,84 106,60" style={{ fill: C.lemon, ...ol(C.roseDeep) }} />
        <defs>
          <clipPath id="md-candy">
            <ellipse cx={60} cy={60} rx={30} ry={25} />
          </clipPath>
        </defs>
        <ellipse cx={60} cy={60} rx={30} ry={25} style={{ fill: C.rose }} />
        <g clipPath="url(#md-candy)">
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} x={22 + i * 18} y={20} width={8} height={80} transform="rotate(30 60 60)" style={{ fill: C.mint }} />
          ))}
        </g>
        <ellipse cx={60} cy={60} rx={30} ry={25} style={{ fill: 'none', ...ol(C.roseDeep) }} />
        {shine('M42 48 q6 -8 16 -9')}
      </g>
    ),
  },
  'step-30': {
    // three reports: a bell, rung three times
    ribbon: [C.lemon, C.sky],
    draw: () => (
      <g>
        <circle cx={60} cy={16} r={7} style={{ fill: C.lemon, ...ol(C.lemonDeep) }} />
        <path d="M60 22 C36 22 28 42 28 62 V76 L18 88 H102 L92 76 V62 C92 42 84 22 60 22 Z" style={{ fill: C.lemon, ...ol(C.lemonDeep) }} />
        <circle cx={60} cy={96} r={8} style={{ fill: C.tangerine, ...ol(C.lemonDeep) }} />
        <path d="M30 84 H90" style={{ fill: 'none', ...ol(C.lemonDeep, 2.5) }} />
        {shine('M42 40 q4 -8 12 -10')}
        <path d="M8 30 q-4 10 0 20 M112 30 q4 10 0 20" style={{ fill: 'none', ...ol(C.lemonDeep, 3) }} />
      </g>
    ),
  },
  'step-60': {
    // heard: a speech bubble
    ribbon: [C.lilac, C.coral],
    draw: () => (
      <g>
        <path d="M24 22 H96 a14 14 0 0 1 14 14 V70 a14 14 0 0 1 -14 14 H50 L28 104 L32 84 H24 a14 14 0 0 1 -14 -14 V36 a14 14 0 0 1 14 -14 Z" style={{ fill: C.lilac, ...ol(C.lilacDeep) }} />
        {[40, 60, 80].map((x) => (
          <circle key={x} cx={x} cy={53} r={7} style={{ fill: C.white, ...ol(C.lilacDeep, 2.5) }} />
        ))}
      </g>
    ),
  },
  'step-100': {
    // regular: a wheel
    ribbon: [C.sky, INDIGO],
    draw: () => (
      <g>
        <circle cx={60} cy={60} r={48} style={{ fill: C.sky, ...ol(C.skyDeep) }} />
        <circle cx={60} cy={60} r={40} style={{ fill: C.white, ...ol(C.skyDeep, 2.5) }} />
        {Array.from({ length: 16 }, (_, i) => {
          const a = (i * Math.PI) / 8;
          return <line key={i} x1={60} y1={60} x2={60 + 39 * Math.cos(a)} y2={60 + 39 * Math.sin(a)} style={{ stroke: C.skyDeep, strokeWidth: 1.6 }} />;
        })}
        <circle cx={60} cy={60} r={8} style={{ fill: C.sky, ...ol(C.skyDeep, 2.5) }} />
      </g>
    ),
  },
  'step-150': {
    // ten reports: a bike, cut out
    ribbon: [C.mint, C.lemon],
    draw: () => bike(34, 76, 1, C.mint, C.mintDeep, 8),
  },
  'step-210': {
    // acted on: a spanner
    ribbon: [C.tangerine, C.steel],
    draw: () => (
      <g transform="rotate(-40 60 60)">
        <defs>
          <mask id="md-spanner">
            <rect x={0} y={0} width={120} height={120} style={{ fill: C.white }} />
            <rect x={52} y={2} width={16} height={22} rx={3} style={{ fill: '#000000' }} /> {/* brand-ok: a mask, not a colour */}
          </mask>
        </defs>
        <g mask="url(#md-spanner)">
          <circle cx={60} cy={24} r={20} style={{ fill: C.tangerine, ...ol(C.tangerineDeep) }} />
          <rect x={51} y={36} width={18} height={72} rx={9} style={{ fill: C.tangerine, ...ol(C.tangerineDeep) }} />
          <rect x={53} y={34} width={14} height={8} style={{ fill: C.tangerine }} />
        </g>
        <circle cx={60} cy={96} r={4} style={{ fill: C.white, ...ol(C.tangerineDeep, 2) }} />
      </g>
    ),
  },
  'step-280': {
    // street keeper: a street sign on its post
    ribbon: [C.forest, C.white],
    draw: () => (
      <g>
        <rect x={55} y={58} width={10} height={58} rx={3} style={{ fill: C.steel, ...ol(C.steelDeep, 3) }} />
        <rect x={6} y={22} width={108} height={44} rx={7} style={{ fill: C.forest, ...ol(C.forestDeep) }} />
        <rect x={12} y={28} width={96} height={32} rx={4} style={{ fill: 'none', stroke: C.white, strokeWidth: 2 }} />
        {label('keeper', 60, 51, 18, C.white)}
      </g>
    ),
  },
  'step-360': {
    // twenty-five: a chainring
    ribbon: [C.steel, C.coral],
    draw: () => (
      <g>
        <polygon points={gear(60, 60, 18, 44, 7)} style={{ fill: C.steel, ...ol(C.steelDeep, 3) }} />
        <circle cx={60} cy={60} r={30} style={{ fill: C.coral, ...ol(C.steelDeep, 3) }} />
        {label('25', 60, 69, 26, C.white)}
      </g>
    ),
  },
  'step-450': {
    // block captain: a shield
    ribbon: [INK, C.gold],
    draw: () => (
      <g>
        <path d="M60 8 L106 24 V58 C106 86 86 104 60 114 C34 104 14 86 14 58 V24 Z" style={{ fill: 'var(--stop-20)', ...ol(C.gold, 5) }} />
        <path d="M34 50 L60 66 L86 50 M34 70 L60 86 L86 70" style={{ fill: 'none', ...ol(C.gold, 7) }} />
        {shine('M26 34 l14 -5')}
      </g>
    ),
  },
  'step-550': {
    // fifty: a nut
    ribbon: [C.steelDeep, C.lemon],
    draw: () => (
      <g>
        <polygon points={ring(60, 60, 3, 52, 52, -90)} style={{ fill: C.steel, ...ol(C.steelDeep) }} />
        <circle cx={60} cy={60} r={30} style={{ fill: C.lemon, ...ol(C.steelDeep, 3) }} />
        {label('50', 60, 69, 26, C.steelDeep)}
      </g>
    ),
  },
  'step-660': {
    // corridor: the painted bike lane
    ribbon: [C.lane, C.white],
    draw: () => (
      <g>
        <rect x={14} y={6} width={92} height={108} rx={16} style={{ fill: C.lane, ...ol(C.forestDeep) }} />
        <path d="M22 6 V114 M98 6 V114" style={{ stroke: C.white, strokeWidth: 3, strokeDasharray: '10 8' }} />
        {bike(34, 58, 0.72, C.white, C.lane, 6)}
        <path d="M60 74 V100 M48 86 L60 74 L72 86" style={{ fill: 'none', stroke: C.white, strokeWidth: 6, strokeLinecap: 'round', strokeLinejoin: 'round' }} />
      </g>
    ),
  },
  'step-780': {
    // neighbourhood: a row of houses
    ribbon: [C.terracotta, C.sky],
    draw: () => (
      <g>
        <path d="M6 112 V58 L28 38 L50 58 V112 Z" style={{ fill: C.sky, ...ol(C.skyDeep) }} />
        <path d="M70 112 V50 L92 30 L114 50 V112 Z" style={{ fill: C.lemon, ...ol(C.lemonDeep) }} />
        <path d="M34 112 V42 L60 16 L86 42 V112 Z" style={{ fill: C.terracotta, ...ol(C.coralDeep) }} />
        <rect x={52} y={84} width={16} height={28} rx={2} style={{ fill: C.white, ...ol(C.coralDeep, 2.5) }} />
        <rect x={50} y={52} width={20} height={16} rx={2} style={{ fill: C.white, ...ol(C.coralDeep, 2.5) }} />
      </g>
    ),
  },
  'step-910': {
    // seventy-five: a road sign
    ribbon: [C.sign, C.signInk],
    draw: () => (
      <g>
        <polygon points="60,4 116,60 60,116 4,60" style={{ fill: C.sign, ...ol(C.signInk, 4) }} />
        <polygon points="60,14 106,60 60,106 14,60" style={{ fill: 'none', stroke: C.signInk, strokeWidth: 2.5 }} />
        {label('75', 60, 70, 30, C.signInk)}
      </g>
    ),
  },
  'step-1050': {
    // hundred: a star
    ribbon: [C.gold, C.coral],
    draw: () => (
      <g>
        <polygon points={ring(60, 62, 5, 56, 26)} style={{ fill: C.gold, ...ol(C.goldDeep, 4) }} />
        {label('100', 60, 70, 20, C.goldDeep)}
      </g>
    ),
  },
  'step-1200': {
    // district: a map pin
    ribbon: [C.lilac, C.mint],
    draw: () => (
      <g>
        <path d="M60 116 C60 116 20 72 20 46 A40 40 0 0 1 100 46 C100 72 60 116 60 116 Z" style={{ fill: '#8f7cf7', ...ol(C.lilacDeep) }} /> {/* brand-ok: medal enamel */}
        <circle cx={60} cy={46} r={18} style={{ fill: C.white, ...ol(C.lilacDeep, 3) }} />
        <circle cx={60} cy={46} r={7} style={{ fill: C.mint }} />
      </g>
    ),
  },
  'step-1400': {
    // city voice: a megaphone
    ribbon: [C.coral, C.lemon],
    draw: () => (
      <g>
        <path d="M18 46 L76 20 V100 L18 74 Z" style={{ fill: C.coral, ...ol(C.coralDeep) }} />
        <rect x={8} y={44} width={16} height={32} rx={4} style={{ fill: C.lemon, ...ol(C.coralDeep) }} />
        <path d="M30 76 L38 104 H52 L46 82" style={{ fill: C.lemon, ...ol(C.coralDeep, 3) }} />
        <path d="M88 44 q8 16 0 32 M100 34 q14 26 0 52" style={{ fill: 'none', ...ol(C.coralDeep, 4) }} />
      </g>
    ),
  },
  'step-1650': {
    // two hundred: a helmet
    ribbon: [C.sky, C.tangerine],
    draw: () => (
      <g>
        <path d="M10 82 C10 46 34 24 64 24 C94 24 112 48 112 76 L100 82 Z" style={{ fill: C.tangerine, ...ol(C.tangerineDeep) }} />
        <path d="M40 34 q10 -4 18 -4 l-4 18 h-18 Z M66 30 q14 2 22 10 l-10 14 h-14 Z" style={{ fill: C.white, ...ol(C.tangerineDeep, 2.5) }} />
        <path d="M6 84 H104 L98 96 H16 Z" style={{ fill: C.sky, ...ol(C.tangerineDeep, 3) }} />
        {label('200', 66, 74, 18, C.white)}
      </g>
    ),
  },
  'step-1950': {
    // the planner's friend: a heart
    ribbon: [C.rose, INDIGO],
    draw: () => (
      <g>
        <path d="M60 108 C30 88 8 68 8 44 A24 24 0 0 1 60 32 A24 24 0 0 1 112 44 C112 68 90 88 60 108 Z" style={{ fill: C.rose, ...ol(C.roseDeep) }} />
        <path d="M40 58 L54 72 L82 44" style={{ fill: 'none', stroke: C.white, strokeWidth: 8, strokeLinecap: 'round', strokeLinejoin: 'round' }} />
      </g>
    ),
  },
  'step-2300': {
    // river to river: a bridge over the water
    ribbon: [C.teal, C.sky],
    draw: () => (
      <g>
        <path d="M4 50 H116 V64 H104 A44 30 0 0 0 16 64 H4 Z" style={{ fill: C.teal, ...ol(C.tealDeep) }} />
        <path d="M24 64 V76 M96 64 V76" style={{ stroke: C.tealDeep, strokeWidth: 4 }} />
        <path d="M6 88 q10 -8 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 M6 104 q10 -8 20 0 t20 0 t20 0 t20 0 t20 0 t20 0" style={{ fill: 'none', ...ol(C.skyDeep, 5) }} />
        <path d="M30 50 V30 M60 50 V24 M90 50 V30 M14 40 Q60 6 106 40" style={{ fill: 'none', ...ol(C.tealDeep, 3.5) }} />
      </g>
    ),
  },
  'step-2700': {
    // cambridge: a laurel round the city's letter
    ribbon: [C.gold, C.forest],
    draw: () => (
      <g>
        <circle cx={60} cy={60} r={36} style={{ fill: C.gold, ...ol(C.goldDeep) }} />
        {Array.from({ length: 9 }, (_, i) => {
          const a = 120 + i * 15;
          const b = 60 - i * 15;
          const at = (deg: number) => [60 + 48 * Math.cos((deg * Math.PI) / 180), 60 + 48 * Math.sin((deg * Math.PI) / 180)];
          const [x1, y1] = at(a);
          const [x2, y2] = at(b);
          return (
            <g key={i}>
              <ellipse cx={x1} cy={y1} rx={9} ry={4.5} transform={`rotate(${a + 60} ${x1} ${y1})`} style={{ fill: C.forest, ...ol(C.forestDeep, 2) }} />
              <ellipse cx={x2} cy={y2} rx={9} ry={4.5} transform={`rotate(${b - 60} ${x2} ${y2})`} style={{ fill: C.forest, ...ol(C.forestDeep, 2) }} />
            </g>
          );
        })}
        {label('c', 60, 74, 40, C.goldDeep)}
      </g>
    ),
  },

  /* ---- the days ---- */
  first: {
    // first ride: a pennant on its pole
    ribbon: [INDIGO, C.sky],
    draw: () => (
      <g>
        <rect x={16} y={6} width={8} height={110} rx={4} style={{ fill: C.steel, ...ol(C.steelDeep, 3) }} />
        <path d="M24 12 L112 40 L24 68 Z" style={{ fill: INDIGO, ...ol(INK) }} />
        {label('1st', 56, 48, 20, C.white)}
      </g>
    ),
  },
  christmas: {
    // winter lights: a tree with its lights
    ribbon: [C.red, C.forest],
    draw: () => (
      <g>
        <polygon points="60,6 96,52 80,52 108,92 12,92 40,52 24,52" style={{ fill: C.forest, ...ol(C.forestDeep) }} />
        <rect x={52} y={92} width={16} height={18} style={{ fill: C.terracotta, ...ol(C.coralDeep, 3) }} />
        <polygon points={ring(60, 8, 5, 11, 5)} style={{ fill: C.gold, ...ol(C.goldDeep, 2) }} />
        {[
          [48, 44, C.red],
          [70, 60, C.lemon],
          [44, 76, C.lemon],
          [78, 82, C.red],
          [60, 30, C.red],
        ].map(([x, y, c], i) => (
          <circle key={i} cx={x as number} cy={y as number} r={5} style={{ fill: c as string, ...ol(C.forestDeep, 1.5) }} />
        ))}
      </g>
    ),
  },
  newyear: {
    // new year ride: a firework
    ribbon: [C.magenta, C.gold],
    draw: () => (
      <g>
        <polygon points={ring(60, 60, 12, 56, 22)} style={{ fill: C.gold, ...ol(C.goldDeep, 3) }} />
        <polygon points={ring(60, 60, 12, 34, 14, -75)} style={{ fill: C.magenta, ...ol(C.roseDeep, 2) }} />
        <circle cx={60} cy={60} r={9} style={{ fill: C.white, ...ol(C.roseDeep, 2) }} />
      </g>
    ),
  },
  night: {
    // night rider: the moon and two stars
    ribbon: [INK, C.lemon],
    draw: () => (
      <g>
        <path d="M74 10 A50 50 0 1 0 110 84 A40 40 0 1 1 74 10 Z" style={{ fill: C.lemon, ...ol(C.lemonDeep) }} />
        <polygon points={ring(92, 30, 4, 10, 3.5)} style={{ fill: C.lemon, ...ol(C.lemonDeep, 2) }} />
        <polygon points={ring(104, 56, 4, 6, 2.2)} style={{ fill: C.lemon, ...ol(C.lemonDeep, 1.5) }} />
      </g>
    ),
  },
  work: {
    // bike to work day: the sun coming up
    ribbon: [C.tangerine, C.lemon],
    draw: () => (
      <g>
        <polygon points={ring(60, 60, 12, 56, 36)} style={{ fill: C.tangerine, ...ol(C.tangerineDeep, 3) }} />
        <circle cx={60} cy={60} r={32} style={{ fill: C.lemon, ...ol(C.tangerineDeep) }} />
        {bike(42, 72, 0.55, C.tangerineDeep, C.lemon, 6)}
      </g>
    ),
  },
  candy: {
    ribbon: [C.rose, C.mint],
    draw: () => PINS['step-10'].draw(),
  },
};

/** one medal drawn: its ribbon, then its pin (viewBox 0 0 120 150, the pin in the lower 120) */
export function PinArt({ id, size = 96 }: { id: string; size?: number }) {
  const p = PINS[id] || PINS['step-100'];
  return (
    <svg viewBox="0 0 120 150" width={size} height={(size * 150) / 120} aria-hidden className="cl-md-art">
      <polygon points="40,0 56,0 62,38 48,40" style={{ fill: p.ribbon[0] }} />
      <polygon points="80,0 64,0 58,38 72,40" style={{ fill: p.ribbon[1] }} />
      <g transform="translate(0 30)">{p.draw()}</g>
    </svg>
  );
}
