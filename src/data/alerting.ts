/* closing-object alerting over the lidargram. this is the reference
   implementation the unit's live alerting will mirror; it is benchmarked
   against the gold-standard moment in alerting.test.ts (a person stepping
   out from behind a parked truck, ride r-2026-11-15-1413 at t ~387).

   v0 is deliberately naive: nearest forward return under `nearM` that came
   from at least `fromM` within `lookback` seconds while the bike is moving.
   it catches the gold moment and also fires on passed parked cars; the
   false-positive count on the full gold ride is pinned by the test as a
   ratchet. improving precision without losing the gold case is the game. */

export interface LidarGram {
  dt: number;
  rays: number;
  grid: number[][];
}

export interface ClosingAlert {
  /** seconds since the gram's first column times dt */
  t: number;
  distM: number;
  fromM: number;
  bearingDeg: number;
}

export interface ClosingOpts {
  /** half-angle of the forward sector, degrees */
  sectorDeg: number;
  /** fire when the nearest forward return is at or inside this, metres */
  nearM: number;
  /** only if it was at least this far within the lookback, metres */
  fromM: number;
  /** seconds of history consulted */
  lookback: number;
  /** ignore when the bike is slower than this, km/h */
  minSpeedKmh: number;
}

export const CLOSING_DEFAULTS: ClosingOpts = { sectorDeg: 36, nearM: 2.5, fromM: 4.5, lookback: 3, minSpeedKmh: 5 };

function forwardMin(col: number[], rays: number, sectorDeg: number): { dm: number; bearingDeg: number } | null {
  const step = 360 / rays;
  const n = Math.floor(sectorDeg / step);
  let best: { dm: number; bearingDeg: number } | null = null;
  for (let k = -n; k <= n; k++) {
    const r = (k + rays) % rays;
    const dm = col[r];
    if (dm && (!best || dm < best.dm)) best = { dm, bearingDeg: k * step };
  }
  return best;
}

/** speedAt maps a column's time (seconds) to km/h; pass () => Infinity to ignore speed */
export function closingAlerts(gram: LidarGram, speedAt: (t: number) => number, opts: ClosingOpts = CLOSING_DEFAULTS): ClosingAlert[] {
  const out: ClosingAlert[] = [];
  const { grid, rays, dt } = gram;
  const look = Math.round(opts.lookback / dt);
  for (let i = look; i < grid.length; i++) {
    const cur = forwardMin(grid[i], rays, opts.sectorDeg);
    if (!cur || cur.dm > opts.nearM * 10) continue;
    let fromDm = 0;
    for (let k = i - look; k < i; k++) {
      const p = forwardMin(grid[k], rays, opts.sectorDeg);
      if (p && p.dm > fromDm) fromDm = p.dm;
    }
    if (fromDm < opts.fromM * 10) continue;
    if (speedAt(i * dt) < opts.minSpeedKmh) continue;
    out.push({ t: i * dt, distM: cur.dm / 10, fromM: fromDm / 10, bearingDeg: cur.bearingDeg });
  }
  return out;
}
