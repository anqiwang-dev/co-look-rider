import { useId } from 'react';
import { familyOf } from './families';
import { SHORT } from './HazardPicker';

/* where the hazard is in its photo (dec 13, anqi: "a pothole should open on a pothole, or at
   least have it colour coded on the ground", not the same frame with only cars boxed).
   the frames are the rider's camera looking ahead from the bar, so each kind has its place
   in them: the surface right ahead on the road, a vehicle standing in the lane ahead,
   the door zone along the parked cars on the right, a close pass on the left, a junction
   ahead. the place is marked in the family's ink as a halftone patch, the same dots as the
   community map, with a ring round it; the words go under the photo, never on it. on the
   stand-in frames the mark shows where such a hazard sits, and is labelled sample. */

type Shape = { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number } | { kind: 'poly'; pts: [number, number][] };

const PLACE: Record<string, Shape> = {
  // right ahead, on the road surface
  surface: { kind: 'ellipse', cx: 50, cy: 80, rx: 15, ry: 7 },
  // the lane ahead, where the vehicle stands in it
  blocked: { kind: 'ellipse', cx: 50, cy: 57, rx: 21, ry: 14 },
  // the space on the left, where the car went by
  passing: { kind: 'ellipse', cx: 15, cy: 72, rx: 12, ry: 19 },
  // along the parked cars on the right, a door's width out
  layout: { kind: 'ellipse', cx: 80, cy: 70, rx: 11, ry: 21 },
  other: { kind: 'ellipse', cx: 50, cy: 62, rx: 18, ry: 9 },
};

// the junction is the one layout hazard that sits ahead, not along the kerb
const BY_TAG: Record<string, Shape> = {
  'dangerous intersection': { kind: 'ellipse', cx: 50, cy: 56, rx: 26, ry: 8 },
};

export function placeOf(tag: string): Shape {
  return BY_TAG[tag] || PLACE[familyOf(tag)] || PLACE.other;
}

/** the mark, over a photo: put it in the photo's box (position: relative) */
export function HazardMark({ tag }: { tag: string }) {
  const id = useId().replace(/:/g, '');
  const fam = familyOf(tag);
  const sh = placeOf(tag);
  const outline =
    sh.kind === 'ellipse' ? (
      <ellipse cx={sh.cx} cy={sh.cy} rx={sh.rx} ry={sh.ry} />
    ) : (
      <polygon points={sh.pts.map((p) => p.join(',')).join(' ')} />
    );
  return (
    <svg className={`cl-hm cl-hm--${fam}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <defs>
        <pattern id={`d${id}`} width="2.4" height="2.4" patternUnits="userSpaceOnUse">
          <ellipse cx="1.2" cy="1.2" rx="0.5" ry="0.5" className="cl-hm__dot" />
        </pattern>
      </defs>
      <g className="cl-hm__fill" fill={`url(#d${id})`}>
        {outline}
      </g>
      <g className="cl-hm__ring">{outline}</g>
    </svg>
  );
}

/** the words for under the photo. the mark is drawn from the kind alone, the same place in
 *  every frame of that kind: no detector box for the hazard itself exists in the data yet,
 *  so the words say so (dec 13 walk) rather than "marked where it is" */
export const MARK_HONEST = 'marked where this kind usually sits';
export function markCaption(tag: string, sample: boolean): string {
  return `${SHORT[tag] || tag}${sample ? ', sample photo' : ''} · ${MARK_HONEST}`;
}
