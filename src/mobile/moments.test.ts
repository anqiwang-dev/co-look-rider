import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import type { Ride, RideEvent } from '../data/types';
import { closestPass, highlightsOf, momentsOf, placesOf } from './moments';
import { mmss } from './store';
import { problemFor } from './reading';

const real = (id: string): Ride | null => {
  const p = `public/rides/${id}.json`;
  return fs.existsSync(p) ? (JSON.parse(fs.readFileSync(p, 'utf8')) as Ride) : null;
};

const ev = (id: string, kind: 'alert' | 'confirm', t: number, x: number, closest: number, speed = 15, tag: string | null = null): RideEvent =>
  ({ id, kind, t, x, y: 0, place: 'a st', tag, readout: { speed, closest, bearing: 'ahead', jolt: 0 } }) as unknown as RideEvent;

// no lidar trace and no camera: the unit's own readout is the distance, the rider's tag the kind
const ride = (events: RideEvent[]): Ride => ({ id: 'x', events, route: [], durationS: 100 }) as unknown as Ride;

describe('mmss', () => {
  it('rounds before it splits', () => {
    expect(mmss(59.6)).toBe('1:00');
    expect(mmss(119.7)).toBe('2:00');
    expect(mmss(0)).toBe('0:00');
    expect(mmss(467)).toBe('7:47');
  });
});

describe('momentsOf', () => {
  it('folds an alert in the same second as a flag into the flag', () => {
    const ms = momentsOf(ride([ev('a', 'alert', 10, 0, 1), ev('f', 'confirm', 10.4, 0, 1), ev('b', 'alert', 30, 0, 1)]));
    expect(ms.map((m) => m.e.id)).toEqual(['f', 'b']);
  });
  it('keeps the rider out of the distance and leaves stopped moments and non-cars out of the closest car', () => {
    const ms = momentsOf(ride([ev('a', 'alert', 10, 0, 0.3), ev('b', 'alert', 20, 0, 0.6, 0, 'door zone'), ev('c', 'alert', 30, 0, 0.9, 15, 'close pass'), ev('d', 'alert', 40, 0, 0.5)]));
    expect(ms[0].near).toBeNull();
    expect(ms[1].stopped).toBe(true);
    // d is closer but nothing says it was a car (a fence, a kerb): it is not the closest car
    expect(closestPass(ms)?.e.id).toBe('c');
  });
});

describe('placesOf', () => {
  it('counts places, not samples: one kind within 8 s or 25 m is one place', () => {
    const ms = momentsOf(
      ride([
        ev('a', 'alert', 10, 0, 1, 15, 'door zone'),
        ev('b', 'alert', 15, 60, 0.8, 15, 'door zone'),
        ev('c', 'alert', 40, 70, 1.2, 15, 'door zone'),
        ev('d', 'alert', 80, 400, 1.1, 15, 'door zone'),
        ev('e', 'alert', 85, 900, 1, 15, 'close pass'),
      ]),
    );
    const places = placesOf(ms, 'door zone');
    expect(places.map((p) => p.members.length)).toEqual([3, 1]);
    // the closest moment stands for the place
    expect(places[0].lead.e.id).toBe('b');
    expect(highlightsOf(ms)).toEqual([
      { kind: 'door zone', n: 2 },
      { kind: 'close pass', n: 1 },
    ]);
  });
});

describe('problemFor', () => {
  it('only puts you in a door’s reach inside the door zone width', () => {
    expect(problemFor({ tag: 'door zone', lidar: { dist: 1.2, angle: 70 } })).toMatch(/would reach you/);
    expect(problemFor({ tag: 'door zone', lidar: { dist: 2.1, angle: 70 } })).not.toMatch(/would reach you/);
    expect(problemFor({ tag: 'door zone', lidar: { dist: 2.1, angle: 70 } })).toMatch(/near parked cars/);
  });
});

const r1413 = real('r-2026-11-15-1413');
describe.skipIf(!r1413)('ride 1413', () => {
  it('the closest pass is a moment you were moving for, at the distance its row prints', () => {
    const ms = momentsOf(r1413!);
    const c = closestPass(ms)!;
    expect(c.stopped).toBe(false);
    expect(c.near).toBe(c.read.lidar?.dist);
    expect(c.read.headline).toContain(`${c.near!.toFixed(1)} m`);
  });
});
