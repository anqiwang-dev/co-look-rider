import type { CityEventKind } from './cityActs';

/* the marks for what the city did with a report (anqi's call, nov 30: show that the city
   looked at it, a thumbs up): line drawings in the app's own stroke, never emoji */
const D: Record<CityEventKind, string> = {
  seen: 'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Z',
  // backed by a planner: a star in the app's line (dec 13, anqi: the thumbs up looked odd)
  thumbs: 'M12 3.8l2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.7l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7L12 3.8Z',
  note: 'M4 5h16v11H10l-6 4.5V5Z',
  working: 'M12 3.5l5.5 16h-11L12 3.5Z M8.6 13.5h6.8 M4.5 19.5h15',
  fixed: 'M5 12.5l4.5 4.5L19 7.5',
  closed: 'M6 12h12',
};

export function CityGlyph({ kind, size = 16 }: { kind: CityEventKind; size?: number }) {
  return (
    <svg className={`cl-cg cl-cg--${kind}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <path d={D[kind]} />
    </svg>
  );
}
