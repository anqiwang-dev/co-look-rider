import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import type { Ride, RideEvent } from '../data/types';
import { CAM, bearing, fuse, objectsAt, readAt, readMoment } from './reading';

const real = (id: string): Ride | null => {
  const p = `public/rides/${id}.json`;
  return fs.existsSync(p) ? (JSON.parse(fs.readFileSync(p, 'utf8')) as Ride) : null;
};

const ev = (over: Partial<RideEvent['readout']> = {}, t = 10): RideEvent =>
  ({ id: 'e', kind: 'confirm', at: '', t, x: 0, y: 0, place: '', readout: { speed: 15, closest: 0, bearing: 'ahead', jolt: 0, ...over } }) as unknown as RideEvent;

// a ride with one car track and a lidar ring, made to order
const ride = (box: [number, number, number, number, number, number][], cls = 'car', ring?: number[]): Ride =>
  ({
    id: 'x',
    events: [],
    route: [],
    rays: 120,
    tracks: { model: 'yolo11m.pt', space: 'display', tracks: [{ id: 1, cls, boxes: box }] },
    lidarGram: ring ? { dt: 1, grid: Array.from({ length: 30 }, () => ring) } : undefined,
  }) as unknown as Ride;

describe('bearing', () => {
  it('names straight ahead and sides', () => {
    expect(bearing(0)).toBe('ahead');
    expect(bearing(30)).toBe('30° right');
    expect(bearing(-41.6)).toBe('42° left');
  });
});

describe('objectsAt', () => {
  it('puts a box right of centre to the right, and ranges a tall box near', () => {
    const r = ride([[10, 1100, 700, 300, 380, 0.9]]);
    const [s] = objectsAt(r, 10);
    expect(s.angle).toBeGreaterThan(5);
    expect(s.dist).toBeGreaterThan(4);
    expect(s.dist).toBeLessThan(9);
  });
  it('ignores tracks out of the window', () => {
    expect(objectsAt(ride([[40, 600, 700, 300, 380, 0.9]]), 10)).toHaveLength(0);
  });
  it('knows the frame is portrait', () => {
    expect(CAM.W).toBeLessThan(CAM.H);
  });
});

describe('fuse', () => {
  it('lays the lidar range onto the object it lines up with', () => {
    const seen = objectsAt(ride([[10, 1100, 700, 300, 380, 0.9]]), 10);
    const out = fuse(seen, { dist: 1.1, angle: seen[0].angle + 3 });
    expect(out[0].ranged).toBe('lidar');
    expect(out[0].dist).toBe(1.1);
  });
  it('leaves it alone when the return is behind the rider', () => {
    const seen = objectsAt(ride([[10, 1100, 700, 300, 380, 0.9]]), 10);
    expect(fuse(seen, { dist: 1.1, angle: 170 })[0].ranged).toBe('camera');
  });
});

describe('readMoment', () => {
  it('a jolt reads as the surface, whatever else is around', () => {
    const r = readMoment(ride([[10, 1100, 700, 300, 380, 0.9]]), ev({ jolt: 2.2 }));
    expect(r.tag).toBe('pothole or surface defect');
    expect(r.sure).toBe('clear');
  });
  it('a car the lidar ranges under 1.5 m is a close pass', () => {
    // ray 10 of 120 is 30 degrees right; put the car's box there too
    const ring = Array.from({ length: 120 }, (_, i) => (i === 10 ? 9 : 0));
    const cx = CAM.W / 2 + Math.tan((30 * Math.PI) / 180) * (CAM.W / 2 / Math.tan(((CAM.HFOV / 2) * Math.PI) / 180));
    const r = readMoment(ride([[10, Math.min(CAM.W - 200, cx - 100), 700, 200, 380, 0.9]], 'car', ring), ev());
    expect(r.tag).toBe('close pass');
    expect(r.headline).toMatch(/passed 0\.9 m to your right/);
  });
  it('says so when nothing names a cause', () => {
    const r = readMoment(ride([]), ev());
    expect(r.tag).toBeNull();
    expect(r.sure).toBe('unsure');
  });

  it('reads any second, not only events', () => {
    const r = ride([[10, 1100, 700, 300, 380, 0.9]]);
    expect(readAt(r, 10).seen).toHaveLength(1);
    expect(readAt(r, 50).seen).toHaveLength(0);
  });

  const r1409 = real('r-2026-11-15-1409');
  it.skipIf(!r1409)('reads the real flags on ride 1409 without inventing a distance under 0.3 m', () => {
    r1409!.events
      .filter((e) => e.kind === 'confirm')
      .forEach((e) => {
        const r = readMoment(r1409!, e);
        expect(r.headline.length).toBeGreaterThan(10);
        if (r.lidar) expect(r.lidar.dist).toBeGreaterThanOrEqual(0.3);
        expect(r.seen.length).toBeGreaterThan(0);
      });
  });
});
