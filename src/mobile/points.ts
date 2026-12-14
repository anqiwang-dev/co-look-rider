/* points (dec 14, anqi: "after a report, a progress bar that leads to my medals: how many
   points, and the medal it leads to"). shared by the report tab (the bar after a push) and
   the me tab (the medal wall): one rule, so both say the same number.

   a report sent to the city is the act that counts most; the city acting on it counts
   again; a ride counts a little. sample rows count only as the sample (callers label it). */

export interface PointCounts {
  /** your reports pushed or emailed to the city */
  sent: number;
  /** of those, the ones the city has acted on (being worked on or fixed) */
  acted: number;
  /** rides off the unit */
  rides: number;
}

export const PER = { sent: 10, acted: 15, rides: 2 } as const;

export const pointsOf = (c: PointCounts) => c.sent * PER.sent + c.acted * PER.acted + c.rides * PER.rides;

/** the point steps, each with the medal it gives; twenty in all */
export const STEPS: { at: number; medal: string }[] = [
  { at: 10, medal: 'first report' },
  { at: 30, medal: 'three reports' },
  { at: 60, medal: 'heard' },
  { at: 100, medal: 'regular' },
  { at: 150, medal: 'ten reports' },
  { at: 210, medal: 'acted on' },
  { at: 280, medal: 'street keeper' },
  { at: 360, medal: 'twenty-five' },
  { at: 450, medal: 'block captain' },
  { at: 550, medal: 'fifty' },
  { at: 660, medal: 'corridor' },
  { at: 780, medal: 'neighbourhood' },
  { at: 910, medal: 'seventy-five' },
  { at: 1050, medal: 'hundred' },
  { at: 1200, medal: 'district' },
  { at: 1400, medal: 'city voice' },
  { at: 1650, medal: 'two hundred' },
  { at: 1950, medal: 'planner’s friend' },
  { at: 2300, medal: 'river to river' },
  { at: 2700, medal: 'cambridge' },
];

/** how many steps are earned, and the next one with how far along it you are (0..1) */
export function progressOf(points: number) {
  const earned = STEPS.filter((s) => points >= s.at).length;
  const next = STEPS[earned] || null;
  const from = earned ? STEPS[earned - 1].at : 0;
  const frac = next ? Math.max(0, Math.min(1, (points - from) / (next.at - from))) : 1;
  return { earned, total: STEPS.length, next, frac, toGo: next ? next.at - points : 0 };
}
