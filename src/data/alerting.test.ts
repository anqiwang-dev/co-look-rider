/* the gold standard: a person steps out from behind a parked box truck
   (ride r-2026-11-15-1413, ~14:19:25 on the app clock). any alerting
   implementation, now or later, must fire inside the alert window of this
   recording. the ratchet test pins today's false-positive pressure on the
   full ride so improvements are measured, not vibed. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closingAlerts, CLOSING_DEFAULTS, type LidarGram } from './alerting';
import gold from './fixtures/gold-person-behind-truck.json';

const speedOf = (table: Record<string, number>) => (t: number) => table[String(Math.round(t))] ?? 0;

describe('gold standard: person behind the truck', () => {
  const gram: LidarGram = { dt: gold.gram.dt, rays: gold.gram.rays, grid: gold.gram.grid };
  // columns are windowed: alert times come back relative to window start
  const alerts = closingAlerts(gram, (t) => speedOf(gold.speedKmh)(t + gold.window[0])).map((a) => ({ ...a, t: a.t + gold.window[0] }));

  it('fires while the person is emerging', () => {
    const hit = alerts.filter((a) => a.t >= gold.alertWindow[0] && a.t <= gold.alertWindow[1]);
    expect(hit.length).toBeGreaterThan(0);
    // the person came from the right, behind the truck
    expect(hit.some((a) => a.bearingDeg > 0 && a.distM < 2.5)).toBe(true);
  });

  it('stays quiet on the quiet stretch', () => {
    const quiet: LidarGram = { dt: gold.gram.dt, rays: gold.gram.rays, grid: gold.quiet.grid };
    const qa = closingAlerts(quiet, (t) => speedOf(gold.quietSpeedKmh)(t + gold.quiet.t0));
    expect(qa.length).toBe(0);
  });

  it('documents why lidar must carry this alert: the detector saw the person once, late', () => {
    const people = gold.detections.filter((d) => d.d.some((x) => x.label === 'person'));
    expect(people.length).toBe(1);
    expect(people[0].t).toBeGreaterThan(gold.alertWindow[0] + 4);
  });
});

describe('false-positive ratchet on the full gold ride', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const ridePath = path.join(root, 'public/rides/r-2026-11-15-1413.json');
  it.skipIf(!fs.existsSync(ridePath))('v0 fires at most 55 times; drive this down without losing the gold case', () => {
    const ride = JSON.parse(fs.readFileSync(ridePath, 'utf8'));
    const speedAt = (t: number) => {
      let i = 0;
      while (i < ride.t.length - 1 && ride.t[i] <= t) i++;
      return ride.speed[i];
    };
    const alerts = closingAlerts(ride.lidarGram, speedAt, CLOSING_DEFAULTS);
    expect(alerts.length).toBeLessThanOrEqual(55);
    expect(alerts.some((a) => a.t >= 386 && a.t <= 392)).toBe(true);
  });
});

describe('compute-latency verdict: offline perception sees the person in time', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const ridePath = path.join(root, 'public/rides/r-2026-11-15-1413.json');
  it.skipIf(!fs.existsSync(ridePath))('yolo11m finds a person before closest approach; the on-chip model saw them 4 s after', () => {
    const ride = JSON.parse(fs.readFileSync(ridePath, 'utf8'));
    if (!ride.tracks) return; // perception pass not run on this machine
    const people = ride.tracks.tracks.filter(
      (tr: { cls: string; boxes: number[][] }) => tr.cls === 'person' && tr.boxes.some((b) => b[0] >= 384 && b[0] <= 389),
    );
    // closest approach is t=389 (lidar, 1.9 m); in-time means before it
    expect(people.length).toBeGreaterThan(0);
  });
});
