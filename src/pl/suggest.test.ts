import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import type { Ride } from '../data/types';
import { suggestionsOf, sureLine } from './suggest';

const real = (id: string): Ride | null => {
  const p = `public/rides/${id}.json`;
  return fs.existsSync(p) ? (JSON.parse(fs.readFileSync(p, 'utf8')) as Ride) : null;
};

describe('suggestionsOf, on the real nov 15 rides', () => {
  const r1409 = real('r-2026-11-15-1409');
  const r1413 = real('r-2026-11-15-1413');

  it('puts the rider’s own flag first, as high', () => {
    if (!r1409) return;
    const s = suggestionsOf(r1409, null);
    expect(s.length).toBeGreaterThan(0);
    expect(s[0].m.flag).toBe(true);
    expect(s[0].sure).toBe('high');
  });

  it('never suggests getting on or off the bike, or a moment with no named cause', () => {
    [r1409, r1413].forEach((r) => {
      if (!r) return;
      suggestionsOf(r, null, 50).forEach((x) => {
        expect(x.m.read.headline).not.toMatch(/not counted/);
        expect(x.m.blank).toBe(false);
      });
    });
  });

  it('calls nothing on the loop ride a close pass (the photo check found parked cars)', () => {
    if (!r1413) return;
    expect(suggestionsOf(r1413, null, 50).some((x) => x.kind === 'close pass')).toBe(false);
  });

  it('says one place once, at most five, each with a frame or a flag', () => {
    [r1409, r1413].forEach((r) => {
      if (!r) return;
      const s = suggestionsOf(r, null);
      expect(s.length).toBeLessThanOrEqual(5);
      expect(new Set(s.map((x) => `${x.kind}|${x.place}`)).size).toBe(s.length);
      s.forEach((x) => expect(!!x.still || x.m.flag).toBe(true));
    });
  });

  it('counts the confidence the way the screen says it', () => {
    expect(sureLine([{ sure: 'high' }, { sure: 'medium' }, { sure: 'medium' }] as never)).toBe('1 high, 2 medium');
  });
});
