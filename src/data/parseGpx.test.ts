import { describe, expect, it } from 'vitest';
import { gpxToTrack, mergeTracks, parseGpx } from './parseGpx';
import type { TrackFix } from './types';

const GPX = `<?xml version="1.0"?>
<gpx version="1.1" creator="phone">
 <trk><name>walk</name><trkseg>
  <trkpt lat="42.3516" lon="-71.0990"><ele>5</ele><time>2026-11-09T13:05:00Z</time></trkpt>
  <trkpt lat="42.3516" lon="-71.0984"><ele>5</ele><time>2026-11-09T13:05:10Z</time></trkpt>
  <trkpt lat="42.3516" lon="-71.0978"><ele>5</ele><time>2026-11-09T13:05:20Z</time></trkpt>
 </trkseg></trk>
</gpx>`;

describe('parseGpx', () => {
  it('reads points with timestamps', () => {
    const pts = parseGpx(GPX);
    expect(pts).toHaveLength(3);
    expect(pts[0].lat).toBeCloseTo(42.3516, 4);
    expect(pts[2].time - pts[0].time).toBe(20000);
  });

  it('converts to the contract track with derived speed and heading', () => {
    // ride started at 13:05:00z, so the first point is t = 0
    const track = gpxToTrack(parseGpx(GPX), '2026-11-09T08:05:00-05:00');
    expect(track).toHaveLength(3);
    expect(track[0].t).toBe(0);
    expect(track[1].t).toBe(10);
    // about 49 m east over 10 s, so about 4.9 m/s heading east
    expect(track[1].speed).toBeGreaterThan(4);
    expect(track[1].speed).toBeLessThan(6);
    expect(track[1].heading).toBeGreaterThan(80);
    expect(track[1].heading).toBeLessThan(100);
  });

  it('drops points from before the ride started', () => {
    const track = gpxToTrack(parseGpx(GPX), '2026-11-09T08:05:15-05:00');
    expect(track).toHaveLength(1);
  });
});

describe('mergeTracks', () => {
  const unitFix = (t: number): TrackFix => ({ t, lat: 42.35, lon: -71.09, speed: 5, heading: 90 });
  const phoneFix = (t: number): TrackFix => ({ t, lat: 42.351, lon: -71.091, speed: 4, heading: 85 });

  it('uses the phone track when the unit barely fixed', () => {
    const merged = mergeTracks([unitFix(0)], [phoneFix(0), phoneFix(1), phoneFix(2)]);
    expect(merged).toHaveLength(3);
    expect(merged[0].lat).toBe(42.351);
  });

  it('fills unit gaps and uncovered ends from the phone', () => {
    const unit = [0, 1, 2, 3, 4, 5, 6, 7, 20, 21].map(unitFix); // a 13 s hole
    const phone = [8, 10, 12, 14, 16, 18, 25, 30].map(phoneFix);
    const merged = mergeTracks(unit, phone);
    const times = merged.map((f) => f.t);
    expect(times).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20, 21, 25, 30]);
    expect(merged.find((f) => f.t === 10)!.lat).toBe(42.351); // a phone fix
    expect(merged.find((f) => f.t === 20)!.lat).toBe(42.35); // a unit fix
  });
});
