import { useId, type ReactNode } from 'react';

/* the medals, dec 14 late (anqi: "make the medals more creative, not all this blue; each a
   little different, not even round: a bike's silhouette, or something else"). after apple's
   activity awards and strava's trophies: each medal is die-cut to its own silhouette (a
   speech bubble, a bell, a bike, a spanner, a road sign, a chainring, a shield, a nut, a
   lane, a row of houses, a map pin, a heart, a bridge, a laurel, the moon, the sun ...),
   rimmed in its own metal (gold, silver, rose gold, bronze), filled with its own enamel, a
   raised motif in cream on top and a glint of light across it. a medal not yet earned is
   the same silhouette pressed in pale lilac, no metal, no enamel. the medals are the one
   place colours outside the six stops are allowed (anqi's call, nov 29), each marked. */

const METAL: Record<string, [string, string, string]> = {
  gold: ['#fff1b8', '#e7b53c', '#a8740f'], // brand-ok: medal metal
  silver: ['#ffffff', '#c9cfdc', '#7d869c'], // brand-ok: medal metal
  rose: ['#ffe3da', '#e9a08d', '#a85a4a'], // brand-ok: medal metal
  bronze: ['#ffd9b0', '#c98a4b', '#7d4a1d'], // brand-ok: medal metal
  locked: ['#eef0f8', '#dfe2f0', '#c9cde3'], // brand-ok: a medal not yet earned
};

const ENAMEL: Record<string, [string, string]> = {
  coral: ['#ff9b8a', '#e5523f'], // brand-ok: medal enamel
  sun: ['#ffe27a', '#f5b400'], // brand-ok: medal enamel
  lilac: ['#c9b8ff', '#7d5cf0'], // brand-ok: medal enamel
  sky: ['#9bd6ff', '#2f8fe0'], // brand-ok: medal enamel
  mint: ['#9ff0d2', '#1fb987'], // brand-ok: medal enamel
  tangerine: ['#ffc27a', '#f07a12'], // brand-ok: medal enamel
  rose: ['#ffb3cb', '#e0457a'], // brand-ok: medal enamel
  indigo: ['#7f8be0', '#373377'], // brand-ok: medal enamel
  teal: ['#8be4e0', '#139c98'], // brand-ok: medal enamel
  lane: ['#7fdc9f', '#1f9a52'], // brand-ok: bike lane green
  terracotta: ['#ffad8a', '#c9542c'], // brand-ok: medal enamel
  night: ['#5a5fb8', '#1d1d44'], // brand-ok: medal enamel
  forest: ['#7fd49a', '#1d7a45'], // brand-ok: medal enamel
  magenta: ['#ff9fd8', '#c8238a'], // brand-ok: medal enamel
  azure: ['#a6e3ff', '#1d78c9'], // brand-ok: medal enamel
  locked: ['#f3f4fb', '#e4e7f3'], // brand-ok: a medal not yet earned
};

const CREAM = '#fffaf0'; // brand-ok: a medal's raised motif
const LOCKED_INK = '#c4c8df'; // brand-ok: a locked medal's motif

/* ---------------- silhouettes, on a 120 square, about 100 across ---------------- */

const f = (n: number) => n.toFixed(1);
const poly = (pts: [number, number][]) => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const ngon = (n: number, r: number, rot = -90, cx = 60, cy = 60) => poly(Array.from({ length: n }, (_, i) => [cx + r * Math.cos(((rot + (i * 360) / n) * Math.PI) / 180), cy + r * Math.sin(((rot + (i * 360) / n) * Math.PI) / 180)] as [number, number]));
const star = (n: number, r1: number, r2: number, rot = -90, cx = 60, cy = 60) =>
  poly(Array.from({ length: n * 2 }, (_, i) => {
    const a = ((rot + (i * 180) / n) * Math.PI) / 180;
    const r = i % 2 ? r2 : r1;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as [number, number];
  }));
const circle = (r: number, cx = 60, cy = 60) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const rrect = (x: number, y: number, w: number, h: number, r: number) => `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;

const SHAPE = {
  bubble: 'M24 14H96Q110 14 110 28V70Q110 84 96 84H56L34 104L38 84H24Q10 84 10 70V28Q10 14 24 14Z',
  bell: 'M60 8Q66 8 66 14V17Q90 22 92 52L94 78Q96 86 106 92V98H14V92Q24 86 26 78L28 52Q30 22 54 17V14Q54 8 60 8ZM48 102H72Q70 114 60 114Q50 114 48 102Z',
  megaphone: 'M14 46Q14 40 20 40H40L92 14Q102 10 102 22V98Q102 110 92 106L40 80H36L42 104Q43 110 37 110H30Q26 110 25 106L18 80Q14 80 14 74Z',
  shield: 'M60 8L104 22V56Q104 92 60 114Q16 92 16 56V22Z',
  diamond: 'M60 6Q64 6 67 9L111 53Q114 56 114 60Q114 64 111 67L67 111Q64 114 60 114Q56 114 53 111L9 67Q6 64 6 60Q6 56 9 53L53 9Q56 6 60 6Z',
  lane: rrect(28, 6, 64, 108, 14),
  houses: 'M8 112V58L30 36L52 58V48L74 26L96 48V40H104V56L112 64V112Z',
  pin: 'M60 6Q98 6 98 44Q98 72 60 114Q22 72 22 44Q22 6 60 6Z',
  heart: 'M60 108Q12 74 10 44Q10 16 36 14Q52 14 60 30Q68 14 84 14Q110 16 110 44Q108 74 60 108Z',
  cone: 'M60 6Q66 6 68 12L100 98H108Q112 98 112 104V110Q112 114 108 114H12Q8 114 8 110V104Q8 98 12 98H20L52 12Q54 6 60 6Z',
  bridge: 'M6 54Q6 46 14 46H106Q114 46 114 54V104Q114 110 108 110H92Q86 110 86 104Q86 74 60 74Q34 74 34 104Q34 110 28 110H12Q6 110 6 104Z',
  pennant: 'M18 8Q24 8 24 14V18L108 46Q112 48 108 50L24 80V108Q24 114 18 114Q12 114 12 108V14Q12 8 18 8Z',
  tree: 'M60 4L86 38H76L100 68H88L112 100H68V116H52V100H8L32 68H20L44 38H34Z',
  moon: 'M78 8Q46 14 42 52Q40 90 76 108Q72 112 60 112Q14 110 10 60Q12 10 60 8Q70 8 78 8Z',
  octagon: ngon(8, 54, -67.5),
  hexagon: ngon(6, 54, -90),
  pentagon: 'M60 6L112 44Q114 46 113 49L94 108Q93 112 89 112H31Q27 112 26 108L7 49Q6 46 8 44Z',
  gear: star(16, 56, 47, -90),
  burst: star(12, 57, 40, -90),
  sun: star(14, 58, 44, -90),
  star: star(5, 58, 27, -90),
  wheel: circle(54),
  laurel: circle(54),
};

type ShapeName = keyof typeof SHAPE | 'bike';

/** the one medal cut to a line, not a shape: a bike, drawn as its own frame and wheels */
const BIKE = 'M10 78a22 22 0 1 0 44 0a22 22 0 1 0 -44 0M66 78a22 22 0 1 0 44 0a22 22 0 1 0 -44 0M32 78L50 46H80L88 78M50 46L60 78L80 46M60 78L45 32M37 32H55M80 46L76 31H88';

/* ---------------- motifs: raised in cream on the enamel ---------------- */

const num = (t: string, size = 34, y = 72) => (
  <text x={60} y={y} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontWeight: 800, fontSize: size, letterSpacing: '-0.04em' }}>
    {t}
  </text>
);
const stroke = (d: string, w = 7) => <path d={d} style={{ fill: 'none', strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round' }} />;
const bikeMotif = (x: number, y: number, s: number, w = 6) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {stroke('M-12 0a12 12 0 1 0 24 0a12 12 0 1 0 -24 0', w / s)}
    {stroke('M34 0a12 12 0 1 0 24 0a12 12 0 1 0 -24 0', w / s)}
    {stroke('M0 0L16 -20H38L46 0M16 -20L24 0L38 -20M24 0L12 -28M6 -28H18M38 -20L35 -30H42', w / s)}
  </g>
);

interface Design {
  shape: ShapeName;
  metal: keyof typeof METAL;
  enamel: keyof typeof ENAMEL;
  motif: () => ReactNode;
}

export const DESIGNS: Record<string, Design> = {
  // first report: a speech bubble with a paper plane, the first word to the city
  'step-10': { shape: 'bubble', metal: 'gold', enamel: 'coral', motif: () => <path d="M30 52L88 30L74 72L58 60L52 74L50 56Z" /> },
  // three reports: a bell
  'step-30': { shape: 'bell', metal: 'gold', enamel: 'sun', motif: () => num('3', 38, 80) },
  // heard: a megaphone, the city heard you
  'step-60': { shape: 'megaphone', metal: 'silver', enamel: 'lilac', motif: () => <g>{stroke('M56 46Q64 60 56 74', 6)}{stroke('M68 38Q82 60 68 82', 6)}</g> },
  // regular: a wheel and its spokes
  'step-100': {
    shape: 'wheel',
    metal: 'silver',
    enamel: 'sky',
    motif: () => (
      <g>
        {stroke('M60 14V106M14 60H106M27 27L93 93M93 27L27 93', 3.5)}
        <circle cx={60} cy={60} r={11} />
      </g>
    ),
  },
  // ten reports: a bike
  'step-150': { shape: 'bike', metal: 'gold', enamel: 'mint', motif: () => null },
  // acted on: a spanner on a pentagon
  'step-210': { shape: 'pentagon', metal: 'silver', enamel: 'tangerine', motif: () => <path d="M78 24Q92 22 98 34L86 44L90 52L98 50Q100 64 88 70Q80 74 72 70L42 100Q36 106 30 100Q24 94 30 88L60 58Q56 50 60 42Q66 26 78 24Z" /> },
  // street keeper: the yellow road sign with a bike on it
  'step-280': { shape: 'diamond', metal: 'silver', enamel: 'sun', motif: () => bikeMotif(36, 70, 0.82, 6) },
  // twenty-five: a chainring
  'step-360': { shape: 'gear', metal: 'rose', enamel: 'rose', motif: () => num('25', 36) },
  // block captain: a shield with chevrons
  'step-450': { shape: 'shield', metal: 'gold', enamel: 'indigo', motif: () => <g>{stroke('M38 46L60 60L82 46', 9)}{stroke('M38 66L60 80L82 66', 9)}</g> },
  // fifty: a nut
  'step-550': { shape: 'hexagon', metal: 'silver', enamel: 'teal', motif: () => num('50', 34) },
  // corridor: a painted bike lane with its arrow
  'step-660': {
    shape: 'lane',
    metal: 'silver',
    enamel: 'lane',
    motif: () => (
      <g>
        {bikeMotif(38, 58, 0.72, 5.5)}
        {stroke('M60 96V72M50 82L60 72L70 82', 6)}
      </g>
    ),
  },
  // neighbourhood: a row of houses
  'step-780': { shape: 'houses', metal: 'bronze', enamel: 'terracotta', motif: () => <g><rect x={22} y={74} width={14} height={20} rx={2} /><rect x={66} y={64} width={14} height={30} rx={2} /><rect x={86} y={80} width={14} height={14} rx={2} /></g> },
  // seventy-five: an octagon
  'step-910': { shape: 'octagon', metal: 'silver', enamel: 'coral', motif: () => num('75', 36) },
  // hundred: a burst of gold
  'step-1050': { shape: 'burst', metal: 'gold', enamel: 'sun', motif: () => num('100', 28, 70) },
  // district: a map pin
  'step-1200': { shape: 'pin', metal: 'rose', enamel: 'lilac', motif: () => <g><circle cx={60} cy={44} r={14} />{stroke('M36 76Q60 66 84 76', 5)}</g> },
  // city voice: a heart with a voice
  'step-1400': { shape: 'heart', metal: 'gold', enamel: 'rose', motif: () => <g>{stroke('M46 50Q52 60 46 70', 5.5)}{stroke('M60 44Q70 60 60 76', 5.5)}{stroke('M74 50Q80 60 74 70', 5.5)}</g> },
  // two hundred: a cone
  'step-1650': { shape: 'cone', metal: 'silver', enamel: 'tangerine', motif: () => <g>{stroke('M44 52H76', 8)}{stroke('M36 76H84', 8)}</g> },
  // planner's friend: a pentagon with a pencil and a ruler
  'step-1950': { shape: 'octagon', metal: 'gold', enamel: 'sky', motif: () => <g>{stroke('M32 84L84 32', 9)}{stroke('M30 86L26 94L34 90', 4)}{stroke('M44 96H96M52 96V90M62 96V88M72 96V90M82 96V88', 3.5)}</g> },
  // river to river: a bridge over water
  'step-2300': { shape: 'bridge', metal: 'silver', enamel: 'azure', motif: () => <g>{stroke('M18 60H102', 4)}{stroke('M40 96Q48 90 56 96T72 96T88 96', 4)}</g> },
  // cambridge: the laurel
  'step-2700': {
    shape: 'laurel',
    metal: 'gold',
    enamel: 'indigo',
    motif: () => (
      <g>
        {num('C', 38, 74)}
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const l = ((118 + i * 19) * Math.PI) / 180;
          const r = ((62 - i * 19) * Math.PI) / 180;
          const at = (a: number) => [60 + 40 * Math.cos(a), 62 + 40 * Math.sin(a)];
          const [lx, ly] = at(l);
          const [rx, ry] = at(r);
          return (
            <g key={i}>
              <ellipse cx={lx} cy={ly} rx={3.6} ry={7.5} transform={`rotate(${118 + i * 19 + 20} ${lx} ${ly})`} />
              <ellipse cx={rx} cy={ry} rx={3.6} ry={7.5} transform={`rotate(${62 - i * 19 - 20} ${rx} ${ry})`} />
            </g>
          );
        })}
      </g>
    ),
  },
  // the days
  first: { shape: 'pennant', metal: 'gold', enamel: 'indigo', motif: () => num('1st', 22, 56) },
  christmas: { shape: 'tree', metal: 'gold', enamel: 'forest', motif: () => <g><circle cx={52} cy={46} r={4} /><circle cx={68} cy={62} r={4} /><circle cx={46} cy={78} r={4} /><circle cx={76} cy={88} r={4} /><circle cx={60} cy={92} r={4} /></g> },
  newyear: { shape: 'burst', metal: 'gold', enamel: 'magenta', motif: () => num('1.1', 24, 68) },
  night: { shape: 'moon', metal: 'silver', enamel: 'night', motif: () => <g><path d={star(4, 9, 3, -90, 32, 52)} /><path d={star(4, 6, 2, -90, 28, 76)} /><circle cx={50} cy={92} r={3} /></g> },
  work: { shape: 'sun', metal: 'gold', enamel: 'tangerine', motif: () => bikeMotif(36, 72, 0.82, 6) },
};
DESIGNS.candy = DESIGNS['step-10'];

/** one medal, drawn on a 120 square */
export function MedalBadge({ id, size = 96, locked = false, flat = false }: { id: string; size?: number; locked?: boolean; flat?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const d = DESIGNS[id] || DESIGNS['step-100'];
  const path = d.shape === 'bike' ? '' : SHAPE[d.shape];
  const metal = METAL[locked ? 'locked' : d.metal];
  const enamel = ENAMEL[locked ? 'locked' : d.enamel];
  return (
    <svg viewBox="0 0 120 124" width={size} height={(size * 124) / 120} aria-hidden className="pl-medal">
      <defs>
        <linearGradient id={`m${uid}`} {...(d.shape === 'bike' ? { gradientUnits: 'userSpaceOnUse', x1: 0, y1: 20, x2: 120, y2: 104 } : { x1: 0, y1: 0, x2: 1, y2: 1 })}>
          <stop offset="0" stopColor={metal[0]} />
          <stop offset="0.45" stopColor={metal[1]} />
          <stop offset="1" stopColor={metal[2]} />
        </linearGradient>
        <linearGradient id={`e${uid}`} {...(d.shape === 'bike' ? { gradientUnits: 'userSpaceOnUse', x1: 0, y1: 20, x2: 0, y2: 104 } : { x1: 0, y1: 0, x2: 0, y2: 1 })}>
          <stop offset="0" stopColor={enamel[0]} />
          <stop offset="1" stopColor={enamel[1]} />
        </linearGradient>
        <clipPath id={`c${uid}`}>
          <path d={path} />
        </clipPath>
      </defs>
      {d.shape === 'bike' ? (
        <g style={{ fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' }}>
          {!locked && !flat ? <path d={BIKE} transform="translate(0 4)" className="pl-medal__shadow pl-medal__shadow--line" strokeWidth={21} /> : null}
          <path d={BIKE} stroke={`url(#m${uid})`} strokeWidth={21} />
          <path d={BIKE} stroke={`url(#e${uid})`} strokeWidth={12} />
          <path d={BIKE} stroke={CREAM} strokeOpacity={locked ? 0 : 0.35} strokeWidth={3} transform="translate(-1.5 -1.5)" /> {/* brand-ok: anqi dec 14, the glint on the bike medal */}
        </g>
      ) : null}
      {/* its shadow on the page */}
      {!locked && !flat && path ? <path d={path} transform="translate(0 4)" className="pl-medal__shadow" /> : null}
      {/* the metal rim and the enamel */}
      {path ? (
        <>
          <path d={path} fill={`url(#e${uid})`} stroke={`url(#m${uid})`} strokeWidth={8} strokeLinejoin="round" />
          <path d={path} fill="none" stroke={metal[2]} strokeOpacity={locked ? 0.5 : 0.55} strokeWidth={1.2} strokeLinejoin="round" /> {/* brand-ok: anqi dec 14, the edge of the metal rim */}
        </>
      ) : null}
      {/* the motif, raised: its edge in the enamel's dark, then cream */}
      <g clipPath={path ? `url(#c${uid})` : undefined}>
        {!locked ? (
          <g transform="translate(1.4 1.8)" style={{ fill: enamel[1], stroke: enamel[1], opacity: 0.7 }}> {/* brand-ok: anqi dec 14, the light and depth of an enamel medal */}
            {d.motif()}
          </g>
        ) : null}
        <g style={{ fill: locked ? LOCKED_INK : CREAM, stroke: locked ? LOCKED_INK : CREAM }}>{d.motif()}</g>
        {/* a glint of light across the top */}
        {!locked && path ? <ellipse cx={34} cy={18} rx={70} ry={26} transform="rotate(-24 34 18)" fill={CREAM} opacity={0.22} /> : null}
      </g>
    </svg>
  );
}

/* ---------------- hung and turned (dec 15, anqi: "奖牌我还是想有两根棍子挂在上面那种，或者就是整个可以rotate") ----------------
   the medals hang again from the wall's two wooden rods, each on a short ribbon of two straps
   in its own colours, and each can be turned: dragged round, or spun with a tap in the big
   view. a turned medal has a back, the silhouette in plain metal with its name struck into
   it, and an edge between the two, so it reads as a thing with thickness, not a card. */

/** the colours of a medal, for its ribbon and back */
export function medalColours(id: string, locked = false) {
  const d = DESIGNS[id] || DESIGNS['step-100'];
  return { metal: METAL[locked ? 'locked' : d.metal], enamel: ENAMEL[locked ? 'locked' : d.enamel], shape: d.shape };
}

/** a slice of the medal's edge: its silhouette in the metal's dark */
export function MedalEdge({ id, size, locked = false }: { id: string; size: number; locked?: boolean }) {
  const { metal, shape } = medalColours(id, locked);
  return (
    <svg viewBox="0 0 120 124" width={size} height={(size * 124) / 120} aria-hidden className="pl-medal">
      {shape === 'bike' ? <path d={BIKE} fill="none" stroke={metal[2]} strokeWidth={20} strokeLinecap="round" strokeLinejoin="round" /> : <path d={SHAPE[shape]} fill={metal[2]} stroke={metal[2]} strokeWidth={7} strokeLinejoin="round" />}
    </svg>
  );
}

/** the back: the silhouette, mirrored, in plain metal, the name struck in */
export function MedalBack({ id, size, locked = false, lines }: { id: string; size: number; locked?: boolean; lines: string[] }) {
  const uid = useId().replace(/:/g, '');
  const { metal, shape } = medalColours(id, locked);
  const ink = locked ? LOCKED_INK : metal[2];
  return (
    <svg viewBox="0 0 120 124" width={size} height={(size * 124) / 120} aria-hidden className="pl-medal">
      <defs>
        <linearGradient id={`b${uid}`} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={metal[0]} />
          <stop offset="0.5" stopColor={metal[1]} />
          <stop offset="1" stopColor={metal[2]} />
        </linearGradient>
      </defs>
      <g transform="translate(120 0) scale(-1 1)">
        {shape === 'bike' ? (
          <path d={BIKE} fill="none" stroke={`url(#b${uid})`} strokeWidth={21} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d={SHAPE[shape]} fill={`url(#b${uid})`} stroke={metal[2]} strokeWidth={8} strokeLinejoin="round" />
        )}
      </g>
      {shape === 'bike' ? null : (
        <g style={{ fill: ink, fontFamily: 'var(--font-sans)', fontWeight: 700 }}>
          {lines.slice(0, 3).map((t, i) => (
            <text key={i} x={60} y={62 + (i - (Math.min(lines.length, 3) - 1) / 2) * 15} textAnchor="middle" style={{ fontSize: i === 0 ? 12 : 9.5, fontWeight: i === 0 ? 700 : 400 }}>
              {t}
            </text>
          ))}
        </g>
      )}
    </svg>
  );
}

/** how far down the medal's outline is at its middle, on the 120 square: the straps end
 *  behind it there, whatever the shape */
const TOP: Record<ShapeName, number> = {
  bubble: 14, bell: 9, megaphone: 30, shield: 9, diamond: 7, lane: 7, houses: 40, pin: 7, heart: 30, cone: 8, bridge: 47,
  pennant: 30, tree: 6, moon: 9, octagon: 7, hexagon: 7, pentagon: 7, gear: 5, burst: 4, sun: 3, star: 3, wheel: 7, laurel: 7, bike: 46,
};
export const hangTop = (id: string) => TOP[(DESIGNS[id] || DESIGNS['step-100']).shape] ?? 8;

/** the ribbon (dec 15, anqi's picture of the old medals): two wide straps, one in the
 *  enamel, one in the metal, coming down in a v and tucked behind the medal's top */
export function MedalRibbon({ id, locked = false, w }: { id: string; locked?: boolean; w: number }) {
  const { metal, enamel } = medalColours(id, locked);
  const W = 40;
  const H = 40;
  // a strap: its top edge level, slanting in to the middle, running on behind the medal
  const strap = (xTop: number, xBot: number) => `M${xTop - 6.5} 0H${xTop + 6.5}L${xBot + 6.5} ${H}H${xBot - 6.5}Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={w} height={(w * H) / W} aria-hidden className="pl-ribbon">
      <path d={strap(10, 23)} fill={locked ? enamel[1] : enamel[1]} />
      <path d={strap(30, 17)} fill={locked ? metal[1] : metal[1]} />
      {/* a crease where the straps turn, a little darker */}
      <path d={strap(30, 17)} fill="none" stroke={metal[2]} strokeOpacity={0.35} strokeWidth={0.8} /> {/* brand-ok: the edge of a ribbon */}
    </svg>
  );
}
