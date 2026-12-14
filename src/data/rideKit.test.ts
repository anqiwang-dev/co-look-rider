import { describe, expect, it } from 'vitest';
import { rideKit } from './rideKit';
import { sampleRide } from './fixtures';

const k = rideKit(sampleRide);
const R = sampleRide.route;
const T = sampleRide.t;

describe('posAt', () => {
  it('returns the first route point at t = 0', () => {
    const p = k.posAt(0);
    expect(p.x).toBeCloseTo(R[0][0], 6);
    expect(p.y).toBeCloseTo(R[0][1], 6);
    expect(p.d).toBeCloseTo(0, 6);
  });

  it('returns the last route point at t = dur', () => {
    const p = k.posAt(k.dur);
    expect(p.x).toBeCloseTo(R[R.length - 1][0], 6);
    expect(p.y).toBeCloseTo(R[R.length - 1][1], 6);
    expect(p.d).toBeCloseTo(k.total, 6);
  });

  it('interpolates on the bracketing segment mid ride', () => {
    const t = k.dur / 2;
    const p = k.posAt(t);
    const i = p.i;
    expect(T[i - 1]).toBeLessThanOrEqual(t);
    expect(T[i]).toBeGreaterThanOrEqual(t);
    const a = R[i - 1];
    const b = R[i];
    expect(p.x).toBeGreaterThanOrEqual(Math.min(a[0], b[0]) - 1e-6);
    expect(p.x).toBeLessThanOrEqual(Math.max(a[0], b[0]) + 1e-6);
    expect(p.y).toBeGreaterThanOrEqual(Math.min(a[1], b[1]) - 1e-6);
    expect(p.y).toBeLessThanOrEqual(Math.max(a[1], b[1]) + 1e-6);
    const cross = (b[0] - a[0]) * (p.y - a[1]) - (b[1] - a[1]) * (p.x - a[0]);
    expect(cross).toBeCloseTo(0, 6);
  });

  it('distance along the route grows with time', () => {
    const quarter = k.posAt(k.dur / 4).d;
    const half = k.posAt(k.dur / 2).d;
    const threeQ = k.posAt((3 * k.dur) / 4).d;
    expect(quarter).toBeGreaterThan(0);
    expect(half).toBeGreaterThan(quarter);
    expect(threeQ).toBeGreaterThan(half);
    expect(k.total).toBeGreaterThan(threeQ);
  });

  it('clamps outside the ride', () => {
    expect(k.posAt(-10)).toEqual(k.posAt(0));
    expect(k.posAt(k.dur + 100)).toEqual(k.posAt(k.dur));
  });
});

describe('clock', () => {
  it('starts at the ride start time', () => {
    expect(k.clock(0)).toBe('07:42:00');
  });

  it('adds seconds since start', () => {
    expect(k.clock(73)).toBe('07:43:13');
  });

  it('drops seconds when asked', () => {
    expect(k.clock(0, false)).toBe('07:42');
  });
});

describe('scanAt', () => {
  it('returns a full scan of rays', () => {
    expect(k.scanAt(k.dur / 2)).toHaveLength(sampleRide.rays);
  });

  it('maps the ends of the ride to the first and last scans', () => {
    expect(k.scanAt(0)).toBe(sampleRide.scans[0]);
    expect(k.scanAt(k.dur)).toBe(sampleRide.scans[sampleRide.scans.length - 1]);
  });
});

describe('nearest', () => {
  it('finds an exact route point at distance zero', () => {
    const [x, y] = R[100];
    expect(k.nearest(x, y)).toEqual({ i: 100, d: 0 });
  });
});

describe('headingGrid', () => {
  it('yields a finite heading', () => {
    expect(Number.isFinite(k.headingGrid(0))).toBe(true);
    expect(Number.isFinite(k.headingGrid(k.dur / 2))).toBe(true);
  });
});

describe('event jumping', () => {
  it('keeps events sorted by time', () => {
    for (let i = 1; i < k.events.length; i++) expect(k.events[i].t).toBeGreaterThanOrEqual(k.events[i - 1].t);
  });

  it('steps forward through every event in order', () => {
    const seen: string[] = [];
    let t = -1;
    for (let e = k.nextEvent(t); e; e = k.nextEvent(t)) {
      seen.push(e.id);
      t = e.t;
    }
    expect(seen).toEqual(k.events.map((e) => e.id));
  });

  it('steps backward through every event in order', () => {
    const seen: string[] = [];
    let t = k.dur + 1;
    for (let e = k.prevEvent(t); e; e = k.prevEvent(t)) {
      seen.push(e.id);
      t = e.t;
    }
    expect(seen).toEqual(
      k.events
        .map((e) => e.id)
        .slice()
        .reverse(),
    );
  });

  it('lands on the sorted neighbours from a time between events', () => {
    const mid = (k.events[0].t + k.events[1].t) / 2;
    expect(k.nextEvent(mid)?.id).toBe(k.events[1].id);
    expect(k.prevEvent(mid)?.id).toBe(k.events[0].id);
  });

  it('returns null past the ends', () => {
    expect(k.nextEvent(k.events[k.events.length - 1].t)).toBeNull();
    expect(k.prevEvent(k.events[0].t)).toBeNull();
  });

  it('memoizes the kit per ride', () => {
    expect(rideKit(sampleRide)).toBe(k);
  });
});
