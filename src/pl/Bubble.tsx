import type { CSSProperties } from 'react';
import { cx } from '../lib/util';
import { Picto } from '../mobile/HazardPicker';
import { familyOf } from '../mobile/families';

/* a place on a map as a small bubble, the way waze, snap map and apple's photo map show
   them (dec 14, late, anqi: "not yellow and blue dots; little bubbles, with your photo on
   them, or a tiny line drawing"). a round head on a short tail whose tip is the spot; in
   the head a rider's photo from there (blurred when it is someone else's), else the kind
   drawn in her blue hand; a count on its shoulder when it holds more than one; a ring of
   indigo while it is still yours to send. */

/* a kind without a photo (dec 14, late, anqi: "the line drawings feel out of place"): the
   app's own clean glyph, white on the accent, as apple maps and waze mark a place */
export function Sketch({ tag, className }: { tag: string; className?: string }) {
  return (
    <span className={cx('pl-glyphdot', `pl-fam--${familyOf(tag)}`, className)} aria-hidden>
      <Picto tag={tag} />
    </span>
  );
}

export interface BubbleProps {
  /** the spot, in the map's pixels: the tail's tip */
  x: number;
  y: number;
  photo?: string;
  tag?: string;
  n?: number;
  /** 'new': not sent yet; 'many': several places gathered */
  state?: 'new' | 'sent' | 'place' | 'many';
  size?: number;
  on?: boolean;
  label: string;
  onClick: () => void;
  delay?: number;
}

export function Bubble({ x, y, photo, tag = 'other', n = 1, state = 'place', size = 42, on = false, label, onClick, delay = 0 }: BubbleProps) {
  return (
    <button
      type="button"
      className={cx('pl-bub', `pl-bub--${state}`, `pl-fam--${familyOf(tag)}`, on && 'pl-bub--on', !photo && 'pl-bub--drawn')}
      style={{ left: x, top: y, '--d': `${size}px`, animationDelay: `${delay}ms` } as CSSProperties}
      onClick={onClick}
      aria-label={label}
    >
      <span className="pl-bub__head">{photo ? <img src={photo} alt="" draggable={false} /> : <Sketch tag={tag} />}</span>
      <span className="pl-bub__tail" aria-hidden />
      {n > 1 ? <span className="pl-bub__n">{n}</span> : null}
      {state === 'new' ? <span className="pl-bub__new" aria-hidden /> : null}
    </button>
  );
}
