/* the palantir version's small drawings: the status ladder as a filling circle (sent, seen,
   backed, being worked on, fixed), the four tabs, a chevron and a check. strokes in
   currentColor, so each takes the colour of the text it sits in. */

export type Rung = 'new' | 'sent' | 'seen' | 'backed' | 'working' | 'fixed' | 'closed';

export const RUNG_WORDS: Record<Rung, string> = {
  new: 'not sent yet',
  sent: 'sent',
  seen: 'seen',
  backed: 'backed',
  working: 'being worked on',
  fixed: 'fixed',
  closed: 'closed, no change',
};

const FILL: Record<Rung, number> = { new: 0, sent: 0, seen: 0.25, backed: 0.5, working: 0.75, fixed: 1, closed: 1 };

/** a status as a circle that fills a quarter per rung */
export function StatusGlyph({ rung, size = 14 }: { rung: Rung; size?: number }) {
  const f = FILL[rung];
  const r = 5.25;
  const c = 7;
  let wedge = '';
  if (f > 0 && f < 1) {
    const a = f * 2 * Math.PI;
    const x = c + r * Math.sin(a);
    const y = c - r * Math.cos(a);
    wedge = `M${c},${c} L${c},${c - r} A${r},${r} 0 ${f > 0.5 ? 1 : 0} 1 ${x.toFixed(2)},${y.toFixed(2)} Z`;
  }
  return (
    <svg className={`pl-glyph pl-glyph--${rung}`} width={size} height={size} viewBox="0 0 14 14" aria-hidden>
      {rung === 'new' ? <circle cx={c} cy={c} r={4.5} className="pl-glyph__new" /> : <circle cx={c} cy={c} r={r + 0.5} className="pl-glyph__ring" />}
      {wedge ? <path d={wedge} className="pl-glyph__fill" /> : null}
      {f === 1 ? <circle cx={c} cy={c} r={r + 0.5} className="pl-glyph__fill" /> : null}
      {rung === 'fixed' ? <path d="M4.4 7.1 6.2 8.9 9.7 5.3" className="pl-glyph__check" /> : null}
      {rung === 'closed' ? <path d="M4.6 7h4.8" className="pl-glyph__check" /> : null}
    </svg>
  );
}

/** a status glyph with its words */
export function Status({ rung, words }: { rung: Rung; words?: string }) {
  return (
    <span className="pl-status">
      <StatusGlyph rung={rung} />
      <span>{words ?? RUNG_WORDS[rung]}</span>
    </span>
  );
}

export function Chevron({ dir = 'right', size = 12 }: { dir?: 'right' | 'left' | 'down'; size?: number }) {
  const d = dir === 'right' ? 'M4.5 2.5 8 6l-3.5 3.5' : dir === 'left' ? 'M7.5 2.5 4 6l3.5 3.5' : 'M2.5 4.5 6 8l3.5-3.5';
  return (
    <svg className="pl-chev" width={size} height={size} viewBox="0 0 12 12" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export function Check() {
  return (
    <svg className="pl-check__mark" width="12" height="12" viewBox="0 0 12 12" aria-hidden>
      <path d="M2.5 6.2 5 8.6l4.6-5" />
    </svg>
  );
}

/** the four tabs' drawings, at 22 px, one stroke */
export function TabIcon({ name }: { name: string }) {
  const p = { className: 'pl-tabicon', width: 22, height: 22, viewBox: '0 0 22 22', 'aria-hidden': true } as const;
  if (name === 'rides')
    return (
      <svg {...p}>
        <circle cx="5.5" cy="14" r="3.6" />
        <circle cx="16.5" cy="14" r="3.6" />
        <path d="M5.5 14 9 8h6l1.5 6M9 8l2.6 6H5.5M8 5.6h2.6M14 6h2" />
      </svg>
    );
  if (name === 'report')
    return (
      <svg {...p}>
        <path d="M6 19V3.5M6 4h10l-2.4 3.4L16 11H6" />
      </svg>
    );
  if (name === 'map')
    return (
      <svg {...p}>
        <path d="M3 5.5 8 3.5l6 2 5-2v13l-5 2-6-2-5 2zM8 3.5v13M14 5.5v13" />
      </svg>
    );
  return (
    <svg {...p}>
      <circle cx="11" cy="7.5" r="3.6" />
      <path d="M3.8 19c.9-3.6 3.7-5.4 7.2-5.4s6.3 1.8 7.2 5.4" />
    </svg>
  );
}

/** the co-look mark of the palantir version: two rings, one lidar, one camera */
export function Mark({ size = 18 }: { size?: number }) {
  return (
    <svg className="pl-mark" width={size} height={size * 0.72} viewBox="0 0 25 18" aria-hidden>
      <circle cx="8.5" cy="9" r="6.6" />
      <circle cx="16.5" cy="9" r="6.6" />
    </svg>
  );
}
