import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { City, RideFile } from './types';
import { parseRide, projectToPlate, rideFitsPlate, type RecordedScan } from './parseRide';

const city: City = JSON.parse(readFileSync(new URL('../../public/plates/backbay.json', import.meta.url), 'utf8'));

/* a synthetic ride east along the back bay plate: 80 fixes at 1 hz, 5 m/s, heading east */
function syntheticFile(): RideFile {
  const track = [];
  for (let i = 0; i < 80; i++) {
    track.push({ t: i, lat: 42.3505, lon: -71.098 + (i / 79) * 0.013, speed: 5, heading: 90 });
  }
  return {
    id: 'r-test-ride',
    unit: 'colook-01',
    startedAt: '2026-11-09T07:42:00-05:00',
    track,
    events: [{ id: 'b1', kind: 'confirm', t: 45, jolt: 0.4 }],
  };
}

/* background returns at 8 m all round; a close frontal return between t 30 and 33 */
function syntheticScans(): RecordedScan[] {
  const scans: RecordedScan[] = [];
  for (let s = 0; s < 80; s++) {
    const p: number[][] = [];
    for (let a = 0; a < 360; a += 6) p.push([a, 8000, 15]);
    if (s >= 30 && s <= 33) p.push([2, 900, 15]);
    scans.push({ t: s, p });
  }
  return scans;
}

describe('parseRide', () => {
  const ride = parseRide(syntheticFile(), syntheticScans(), city);

  it('projects the track into the plate', () => {
    expect(rideFitsPlate(syntheticFile(), city)).toBe(true);
    for (const [x, y] of ride.route) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(city.view[2]);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(city.view[3]);
    }
  });

  it('carries time, speed and distance through', () => {
    expect(ride.durationS).toBe(79);
    expect(ride.speed[10]).toBeCloseTo(18, 1);
    expect(ride.distanceKm).toBeGreaterThan(0.9);
    expect(ride.distanceKm).toBeLessThan(1.3);
    expect(ride.date).toBe('nov 9, 2026');
    expect(ride.start).toBe('07:42');
  });

  it('derives a debounced proximity alert from the scans', () => {
    const alerts = ride.events.filter((e) => e.kind === 'alert' && e.t >= 29 && e.t <= 34);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].readout.closest).toBeCloseTo(0.9, 1);
    expect(['ahead', '2° right']).toContain(alerts[0].readout.bearing);
    expect(alerts[0].place.length).toBeGreaterThan(0);
  });

  it('keeps the recorded confirmation', () => {
    const confirm = ride.events.find((e) => e.kind === 'confirm');
    expect(confirm).toBeTruthy();
    expect(confirm!.t).toBe(45);
    expect(confirm!.id).toBe('b1');
  });

  it('downsamples scans for the map layer and the events', () => {
    expect(ride.scans).toHaveLength(101);
    for (const s of ride.scans) expect(s).toHaveLength(120);
    for (const e of ride.events) expect(e.scan).toHaveLength(120);
    expect(ride.rays).toBe(120);
    expect(ride.gridAngle).toBe(0);
  });

  it('refuses a ride outside the plate', () => {
    const off = syntheticFile();
    off.track[0] = { t: 0, lat: 42.2, lon: -71.2, speed: 5, heading: 90 };
    expect(rideFitsPlate(off, city)).toBe(false);
  });

  it('round trips a projected point', () => {
    const [x, y] = projectToPlate(city, city.geo!.north, city.geo!.west);
    expect(x).toBeCloseTo(0, 4);
    expect(y).toBeCloseTo(0, 4);
  });
});
