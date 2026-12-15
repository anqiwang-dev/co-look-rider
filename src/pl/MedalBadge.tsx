import { useId, type ReactNode } from 'react';

/* the medals, dec 15 (anqi: "我觉得那个奖牌其实还是就是真正的那个奖牌形状，然后上面有那个小车要好点。
   现在有点儿太乱七八糟了 ... 可以有一些不一样吧，但是它的整体大概的那个形状和大小应该还是比较一致").
   back to real medals: every one a round disc of the same size, the co-look bike raised in
   cream at its middle. they differ in what a medal can differ in and stay one family: the
   metal of the rim (gold, silver, rose gold, bronze) and how it is struck (plain, beaded,
   scalloped, milled), the enamel's colour, a pattern in the enamel (candy stripes, rays,
   snow, confetti, a skyline, the river, the streets), and for the counting ones their
   number under the bike. a medal not yet earned is the same disc pressed in pale lilac.
   the die-cut medals of dec 14 are kept in m/retired. the medals are the one place
   colours outside the six stops are allowed (anqi's call, nov 29), each marked. */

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


/* ---------------- the disc, on a 120 square ---------------- */

const CX = 60;
const CY = 62;
const R = 51; // the rim's middle
const RE = 44; // the enamel

const f = (n: number) => n.toFixed(1);
const ring = (n: number, r1: number, r2: number) =>
  'M' +
  Array.from({ length: n * 2 }, (_, i) => {
    const a = (i * Math.PI) / n - Math.PI / 2;
    const r = i % 2 ? r2 : r1;
    return `${f(CX + r * Math.cos(a))} ${f(CY + r * Math.sin(a))}`;
  }).join('L') +
  'Z';
/** a scalloped edge: bumps round the disc */
const scallop = (n: number, r: number, bump: number) => {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a0 = (i * 2 * Math.PI) / n - Math.PI / 2;
    const a1 = ((i + 1) * 2 * Math.PI) / n - Math.PI / 2;
    const am = (a0 + a1) / 2;
    const p0 = [CX + r * Math.cos(a0), CY + r * Math.sin(a0)];
    const pm = [CX + (r + bump * 2) * Math.cos(am), CY + (r + bump * 2) * Math.sin(am)];
    const p1 = [CX + r * Math.cos(a1), CY + r * Math.sin(a1)];
    d += (i ? '' : `M${f(p0[0])} ${f(p0[1])}`) + `Q${f(pm[0])} ${f(pm[1])} ${f(p1[0])} ${f(p1[1])}`;
  }
  return d + 'Z';
};
const disc = (r: number) => `M${CX - r} ${CY}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

type Rim = 'plain' | 'beads' | 'scallop' | 'milled';
/** the outline of a medal, whatever its rim: all the same size */
const OUTLINE: Record<Rim, string> = {
  plain: disc(R + 4),
  beads: disc(R + 4),
  scallop: scallop(24, R + 1.5, 1.6),
  milled: ring(40, R + 5, R + 2.6),
};

/* ---------------- what is on the enamel ---------------- */

const stroke = (d: string, w = 4) => <path d={d} style={{ fill: 'none', strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round' }} />;
/** the co-look bike, raised in cream: wheels 12 across at 1, the frame between */
const bike = (cy: number, s = 0.78, w = 4.6) => {
  const x = CX - 23 * s;
  return (
    <g transform={`translate(${f(x)} ${f(cy + 6 * s)}) scale(${s})`}>
      {stroke('M-12 0a12 12 0 1 0 24 0a12 12 0 1 0 -24 0', w / s)}
      {stroke('M34 0a12 12 0 1 0 24 0a12 12 0 1 0 -24 0', w / s)}
      {stroke('M0 0L16 -20H38L46 0M16 -20L24 0L38 -20M24 0L12 -28M6 -28H18M38 -20L35 -30H42', w / s)}
      {/* the unit on the bar */}
      <rect x={37} y={-36} width={9} height={6} rx={1.5} />
    </g>
  );
};
const num = (t: string, y = 93, size = 16.5) => (
  <text x={CX} y={y} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontWeight: 800, fontSize: size, letterSpacing: '-0.02em' }}>
    {t}
  </text>
);

type Pattern = 'none' | 'stripes' | 'rays' | 'snow' | 'confetti' | 'skyline' | 'river' | 'streets' | 'lane' | 'stars' | 'spokes' | 'laurel' | 'chevrons' | 'waves' | 'heart' | 'plane' | 'check';

/** a pattern in the enamel, in the enamel's own light or dark, under the bike */
function pattern(p: Pattern, light: string, dark: string): ReactNode {
  const L = { fill: light, stroke: light };
  const D = { fill: dark, stroke: dark };
  switch (p) {
    case 'stripes':
      return <g style={{ ...L, opacity: 0.55 }}>{[-60, -36, -12, 12, 36, 60].map((x) => <path key={x} d={`M${CX + x - 40} ${CY + 50}L${CX + x + 10} ${CY - 50}H${CX + x + 22}L${CX + x - 28} ${CY + 50}Z`} style={{ stroke: 'none' }} />)}</g>; // brand-ok: candy stripes in the enamel's light
    case 'rays':
      return <g style={{ ...L, opacity: 0.4 }}>{Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8; const b = a + Math.PI / 16; return <path key={i} d={`M${CX} ${CY}L${f(CX + 60 * Math.cos(a))} ${f(CY + 60 * Math.sin(a))}L${f(CX + 60 * Math.cos(b))} ${f(CY + 60 * Math.sin(b))}Z`} style={{ stroke: 'none' }} />; })}</g>; // brand-ok: rays in the enamel's light
    case 'snow':
      return <g style={{ ...L, strokeWidth: 1.6, strokeLinecap: 'round' }}>{[[34, 36, 5], [84, 32, 4], [92, 54, 3], [30, 58, 3.4], [62, 28, 3]].map(([x, y, r], i) => <path key={i} d={`M${x - r} ${y}H${x + r}M${x} ${y - r}V${y + r}M${x - r * 0.7} ${y - r * 0.7}L${x + r * 0.7} ${y + r * 0.7}M${x - r * 0.7} ${y + r * 0.7}L${x + r * 0.7} ${y - r * 0.7}`} style={{ fill: 'none' }} />)}</g>;
    case 'confetti':
      return <g>{[[32, 34, 0], [50, 26, 1], [78, 30, 0], [90, 46, 1], [28, 52, 1], [86, 82, 0], [34, 86, 0], [64, 30, 0]].map(([x, y, k], i) => <rect key={i} x={x} y={y} width={5} height={2.6} rx={1} transform={`rotate(${i * 37} ${x} ${y})`} style={k ? L : { fill: CREAM }} />)}</g>;
    case 'skyline':
      return <g style={{ ...D, opacity: 0.55, stroke: 'none' }}>{/* brand-ok: a skyline in the enamel's dark */}<path d="M16 106V84H26V74H36V88H44V68H54V82H64V72H72V60H82V80H92V70H104V106Z" /></g>;
    case 'river':
      return <g style={{ ...L, fill: 'none', strokeWidth: 3, strokeLinecap: 'round', opacity: 0.7 }}>{/* brand-ok: the river in the enamel's light */}{stroke('M18 96Q30 90 42 96T66 96T90 96T114 96', 3)}{stroke('M24 104Q36 98 48 104T72 104T96 104', 3)}</g>;
    case 'streets':
      return <g style={{ ...L, fill: 'none', strokeWidth: 2, opacity: 0.5 }}>{/* brand-ok: the streets in the enamel's light */}<path d="M14 40L106 28M14 70L106 58M14 96L106 86M36 14L44 110M70 14L76 110" /></g>;
    case 'lane':
      return <g style={{ ...L, fill: 'none', strokeWidth: 3, opacity: 0.6 }}>{/* brand-ok: lane lines in the enamel's light */}<path d="M36 16V108M84 16V108" strokeDasharray="9 7" /></g>;
    case 'stars':
      return <g style={{ fill: CREAM, stroke: CREAM, opacity: 0.85 }}>{/* brand-ok: night lights on the enamel */}{[[34, 38, 3], [84, 34, 2.4], [90, 60, 1.8], [28, 62, 1.8], [62, 26, 2]].map(([x, y, r], i) => <path key={i} d={`M${x} ${y - r * 2}L${x + r * 0.5} ${y - r * 0.5}L${x + r * 2} ${y}L${x + r * 0.5} ${y + r * 0.5}L${x} ${y + r * 2}L${x - r * 0.5} ${y + r * 0.5}L${x - r * 2} ${y}L${x - r * 0.5} ${y - r * 0.5}Z`} style={{ stroke: 'none' }} />)}<path d="M86 22A14 14 0 1 0 100 40A11 11 0 1 1 86 22Z" style={{ stroke: 'none' }} /></g>;
    case 'spokes':
      return <g style={{ ...L, fill: 'none', strokeWidth: 1.6, opacity: 0.45 }}>{/* brand-ok: a wheel's spokes in the enamel's light */}<circle cx={CX} cy={CY} r={38} /><path d="M60 24V100M22 62H98M33 35L87 89M87 35L33 89" /></g>;
    case 'laurel':
      return <g style={{ ...L, opacity: 0.75 }}>{/* brand-ok: the laurel in the enamel's light */}{[0, 1, 2, 3, 4, 5].map((i) => { const l = ((128 + i * 17) * Math.PI) / 180; const r = ((52 - i * 17) * Math.PI) / 180; const at = (a: number) => [CX + 36 * Math.cos(a), CY + 36 * Math.sin(a)]; const [lx, ly] = at(l); const [rx, ry] = at(r); return <g key={i} style={{ stroke: 'none' }}><ellipse cx={lx} cy={ly} rx={2.8} ry={6} transform={`rotate(${128 + i * 17 + 20} ${lx} ${ly})`} /><ellipse cx={rx} cy={ry} rx={2.8} ry={6} transform={`rotate(${52 - i * 17 - 20} ${rx} ${ry})`} /></g>; })}</g>;
    case 'chevrons':
      return <g style={{ ...L, fill: 'none', strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.55 }}>{/* brand-ok: chevrons in the enamel's light */}<path d="M42 30L60 40L78 30M42 92L60 102L78 92" /></g>;
    case 'waves':
      return <g style={{ fill: 'none', stroke: CREAM, strokeWidth: 3, strokeLinecap: 'round' }}><path d="M84 28Q90 34 84 40M92 22Q102 34 92 46" /></g>;
    case 'heart':
      return <path d="M60 40Q52 32 47 34Q42 37 45 43Q49 49 60 56Q71 49 75 43Q78 37 73 34Q68 32 60 40Z" transform="translate(0 -14) scale(1) " style={{ fill: CREAM }} />;
    case 'plane':
      return <path d="M76 26L98 18L92 40L86 34L82 40L81 33Z" style={{ fill: CREAM }} />;
    case 'check':
      return <g style={{ fill: 'none', stroke: CREAM, strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="M80 32L86 38L98 24" /></g>;
    default:
      return null;
  }
}

interface Design {
  metal: keyof typeof METAL;
  enamel: keyof typeof ENAMEL;
  rim: Rim;
  pattern: Pattern;
  /** the number under the bike, for the counting ones */
  n?: string;
}

export const DESIGNS: Record<string, Design> = {
  'step-10': { metal: 'silver', enamel: 'rose', rim: 'plain', pattern: 'stripes' }, // first report: anqi's candy medal
  'step-30': { metal: 'gold', enamel: 'sun', rim: 'beads', pattern: 'none', n: '3' },
  'step-60': { metal: 'silver', enamel: 'lilac', rim: 'plain', pattern: 'waves' }, // heard
  'step-100': { metal: 'silver', enamel: 'sky', rim: 'plain', pattern: 'spokes' }, // regular
  'step-150': { metal: 'gold', enamel: 'mint', rim: 'beads', pattern: 'none', n: '10' },
  'step-210': { metal: 'silver', enamel: 'tangerine', rim: 'scallop', pattern: 'check' }, // acted on
  'step-280': { metal: 'silver', enamel: 'sun', rim: 'plain', pattern: 'lane' }, // street keeper
  'step-360': { metal: 'rose', enamel: 'rose', rim: 'milled', pattern: 'none', n: '25' },
  'step-450': { metal: 'gold', enamel: 'indigo', rim: 'scallop', pattern: 'chevrons' }, // block captain
  'step-550': { metal: 'silver', enamel: 'teal', rim: 'milled', pattern: 'none', n: '50' },
  'step-660': { metal: 'silver', enamel: 'lane', rim: 'plain', pattern: 'lane' }, // corridor
  'step-780': { metal: 'bronze', enamel: 'terracotta', rim: 'plain', pattern: 'skyline' }, // neighbourhood
  'step-910': { metal: 'silver', enamel: 'coral', rim: 'beads', pattern: 'none', n: '75' },
  'step-1050': { metal: 'gold', enamel: 'sun', rim: 'scallop', pattern: 'rays', n: '100' },
  'step-1200': { metal: 'rose', enamel: 'lilac', rim: 'plain', pattern: 'streets' }, // district
  'step-1400': { metal: 'gold', enamel: 'rose', rim: 'beads', pattern: 'heart' }, // city voice
  'step-1650': { metal: 'silver', enamel: 'tangerine', rim: 'milled', pattern: 'none', n: '200' },
  'step-1950': { metal: 'gold', enamel: 'sky', rim: 'plain', pattern: 'streets' }, // planner's friend
  'step-2300': { metal: 'silver', enamel: 'azure', rim: 'plain', pattern: 'river' }, // river to river
  'step-2700': { metal: 'gold', enamel: 'indigo', rim: 'scallop', pattern: 'laurel' }, // cambridge
  // the days
  first: { metal: 'gold', enamel: 'indigo', rim: 'plain', pattern: 'none', n: '1st' },
  candy: { metal: 'silver', enamel: 'rose', rim: 'plain', pattern: 'stripes' },
  christmas: { metal: 'gold', enamel: 'forest', rim: 'beads', pattern: 'snow' },
  newyear: { metal: 'gold', enamel: 'magenta', rim: 'beads', pattern: 'confetti' },
  night: { metal: 'silver', enamel: 'night', rim: 'plain', pattern: 'stars' },
  work: { metal: 'gold', enamel: 'tangerine', rim: 'plain', pattern: 'skyline' },
};

const designOf = (id: string) => DESIGNS[id] || DESIGNS['step-100'];

/** one medal, drawn on a 120 square */
export function MedalBadge({ id, size = 96, locked = false, flat = false }: { id: string; size?: number; locked?: boolean; flat?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const d = designOf(id);
  const metal = METAL[locked ? 'locked' : d.metal];
  const enamel = ENAMEL[locked ? 'locked' : d.enamel];
  const out = OUTLINE[d.rim];
  const ink = locked ? LOCKED_INK : CREAM;
  const by = d.n ? 56 : 62;
  return (
    <svg viewBox="0 0 120 124" width={size} height={(size * 124) / 120} aria-hidden className="pl-medal">
      <defs>
        <linearGradient id={`m${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={metal[0]} />
          <stop offset="0.45" stopColor={metal[1]} />
          <stop offset="1" stopColor={metal[2]} />
        </linearGradient>
        <linearGradient id={`e${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={enamel[0]} />
          <stop offset="1" stopColor={enamel[1]} />
        </linearGradient>
        <clipPath id={`c${uid}`}>
          <path d={disc(RE)} />
        </clipPath>
      </defs>
      {!locked && !flat ? <path d={out} transform="translate(0 3)" className="pl-medal__shadow" /> : null}
      {/* the metal, its rim struck its own way */}
      <path d={out} fill={`url(#m${uid})`} />
      <path d={out} fill="none" stroke={metal[2]} strokeOpacity={0.5} strokeWidth={1} /> {/* brand-ok: the edge of the metal */}
      {d.rim === 'beads' ? (
        <g fill={metal[0]}>
          {Array.from({ length: 28 }, (_, i) => {
            const a = (i * 2 * Math.PI) / 28;
            return <circle key={i} cx={f(CX + (R - 0.5) * Math.cos(a))} cy={f(CY + (R - 0.5) * Math.sin(a))} r={1.5} />;
          })}
        </g>
      ) : null}
      {/* the enamel, sunk in the metal */}
      <path d={disc(RE + 1.4)} fill={metal[2]} opacity={0.55} /> {/* brand-ok: the step down into the enamel */}
      <path d={disc(RE)} fill={`url(#e${uid})`} />
      <g clipPath={`url(#c${uid})`}>
        {locked ? null : pattern(d.pattern, enamel[0], enamel[1])}
        {/* the bike, raised: its edge in the enamel's dark, then cream */}
        {!locked ? (
          <g transform="translate(1 1.4)" style={{ fill: enamel[1], stroke: enamel[1], opacity: 0.8 }}> {/* brand-ok: the depth of a raised motif */}
            {bike(by)}
            {d.n ? num(d.n) : null}
          </g>
        ) : null}
        <g style={{ fill: ink, stroke: ink }}>
          {bike(by)}
          {d.n ? <g style={{ stroke: 'none' }}>{num(d.n)}</g> : null}
        </g>
        {/* a glint across the top */}
        {!locked ? <ellipse cx={40} cy={26} rx={60} ry={22} transform="rotate(-24 40 26)" fill={CREAM} opacity={0.18} /> : null}
      </g>
    </svg>
  );
}

/* ---------------- hung and turned (dec 15) ----------------
   each medal hangs on two wide straps, one in its enamel, one in its metal, and turns when
   dragged: a back in plain metal with its name struck in, and an edge between. */

/** the colours of a medal, for its ribbon and back */
export function medalColours(id: string, locked = false) {
  const d = designOf(id);
  return { metal: METAL[locked ? 'locked' : d.metal], enamel: ENAMEL[locked ? 'locked' : d.enamel], rim: d.rim };
}

/** a slice of the medal's edge */
export function MedalEdge({ id, size, locked = false }: { id: string; size: number; locked?: boolean }) {
  const { metal, rim } = medalColours(id, locked);
  return (
    <svg viewBox="0 0 120 124" width={size} height={(size * 124) / 120} aria-hidden className="pl-medal">
      <path d={OUTLINE[rim]} fill={metal[2]} />
    </svg>
  );
}

/** the back: the same disc in plain metal, the name struck in */
export function MedalBack({ id, size, locked = false, lines }: { id: string; size: number; locked?: boolean; lines: string[] }) {
  const uid = useId().replace(/:/g, '');
  const { metal, rim } = medalColours(id, locked);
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
      <path d={OUTLINE[rim]} fill={`url(#b${uid})`} stroke={metal[2]} strokeWidth={1} />
      <circle cx={CX} cy={CY} r={RE} fill="none" stroke={ink} strokeOpacity={0.45} strokeWidth={1} /> {/* brand-ok: a line struck round the back */}
      <g style={{ fill: ink, fontFamily: 'var(--font-sans)' }}>
        {lines.slice(0, 3).map((t, i) => (
          <text key={i} x={CX} y={CY + 4 + (i - (Math.min(lines.length, 3) - 1) / 2) * 15} textAnchor="middle" style={{ fontSize: i === 0 ? 12 : 9.5, fontWeight: i === 0 ? 700 : 400 }}>
            {t}
          </text>
        ))}
      </g>
    </svg>
  );
}

/** where the straps end behind the medal: its top, the same for every one */
export const hangTop = (_id: string) => CY - R - 3;

/** the ribbon (anqi's picture of the old medals): two wide straps, one in the enamel, one
 *  in the metal, coming down in a v and tucked behind the medal's top */
export function MedalRibbon({ id, locked = false, w }: { id: string; locked?: boolean; w: number }) {
  const { metal, enamel } = medalColours(id, locked);
  const W = 40;
  const H = 40;
  const strap = (xTop: number, xBot: number) => `M${xTop - 6.5} 0H${xTop + 6.5}L${xBot + 6.5} ${H}H${xBot - 6.5}Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={w} height={(w * H) / W} aria-hidden className="pl-ribbon">
      <path d={strap(10, 23)} fill={enamel[1]} />
      <path d={strap(30, 17)} fill={metal[1]} />
      <path d={strap(30, 17)} fill="none" stroke={metal[2]} strokeOpacity={0.35} strokeWidth={0.8} /> {/* brand-ok: the edge of a ribbon */}
    </svg>
  );
}
