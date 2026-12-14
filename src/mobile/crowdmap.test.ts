import { describe, expect, it } from 'vitest';
import { BADGE_D, CTL_CORNER, HOOP_N, coreR, groupKeys, groupsOf, layoutBadges, layoutBubbles, outlineOf, placeAt, scaleFor, shortPlace, stepOf, toneOf, type BubbleIn, type CrowdPoint } from './CrowdMap';

// reports along a made-up street grid, plate metres
const pt = (id: string, x: number, y: number, place?: string, fam = 'layout', riders = 2): CrowdPoint => ({ id, x, y, place, fam, riders });
const many = (n: number, x: number, y: number, place: string, fam = 'layout') => Array.from({ length: n }, (_, i) => pt(`${place}-${i}`, x + (i % 4) * 6, y + Math.floor(i / 4) * 6, place, fam));

describe('the count steps', () => {
  it('are fixed counts', () => {
    expect([1, 2, 3, 5, 6, 9, 10, 40].map(stepOf)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect(HOOP_N).toBe(10);
  });
});

describe('places', () => {
  it('keeps a corner together and splits a long street', () => {
    const k = groupKeys([pt('a', 0, 0, 'putnam avenue at magee street'), pt('b', 120, 0, 'putnam avenue at magee street'), pt('c', 0, 0, 'memorial drive'), pt('d', 900, 0, 'memorial drive')]);
    expect(k.get('a')).toBe(k.get('b'));
    expect(k.get('c')).not.toBe(k.get('d'));
  });

  it('counts a place the same as the list does, whatever the filter leaves', () => {
    const all = [...many(12, 0, 0, 'putnam avenue at magee street'), ...many(3, 400, 0, 'river street at pleasant street', 'surface')];
    const keys = groupKeys(all);
    const withKeys = all.map((p) => ({ ...p, group: keys.get(p.id) }));
    const g = groupsOf(withKeys);
    expect(g.map((x) => x.n)).toEqual([12, 3]);
    // filtering to one kind drops members, it never adds them: a step can only go down
    const surface = groupsOf(withKeys.filter((p) => p.fam === 'surface'));
    expect(surface.map((x) => [x.place, x.n])).toEqual([['river street at pleasant street', 3]]);
  });
});

describe('a tap', () => {
  const pts = [...many(12, 100, 100, 'putnam avenue at magee street'), pt('lone', 150, 100, 'magee street at pleasant street')];
  const groups = groupsOf(pts);
  const v = { x: 0, y: 0, s: 1 };

  it('on a busy place opens all of it at once', () => {
    expect(placeAt(groups, 108, 104, v)?.n).toBe(12);
  });

  it('on the hoop round a core counts as the hoop', () => {
    // dec 14: the hoop rings the busy place's one core, at its middle (109, 106)
    const g = groups.find((x) => x.n === 12)!;
    const ring = coreR(12, 1) + 4;
    expect(placeAt(groups, g.x + ring, g.y, v)?.n).toBe(12);
    expect(placeAt(groups, g.x - ring, g.y + 3, v)?.n).toBe(12);
  });

  it('on a lone report beside a hoop opens that report, as it is drawn', () => {
    expect(placeAt(groups, 150, 100, v)?.n).toBe(1);
  });

  it('on a badge opens its place, out to the badge edge', () => {
    // far out, a core is smaller than its badge: the badge's edge counts
    const far = { x: 0, y: 0, s: 0.2 };
    const g = groups.find((x) => x.n === 12)!;
    const at = (BADGE_D / 2 + 6) / far.s;
    expect(placeAt(groups, (g.x + at) * far.s, g.y * far.s, far, new Set([g.key]))?.n).toBe(12);
  });

  it('on bare ground finds nothing', () => {
    expect(placeAt(groups, 400, 400, v)).toBeNull();
  });
});

describe('the cores', () => {
  it('grow with the count, one whole disc whatever the zoom', () => {
    [0.1, 0.42, 1, 4].forEach((s) => {
      const r = [1, 3, 6, 10, 20].map((n) => coreR(n, s));
      r.slice(1).forEach((x, i) => expect(x).toBeGreaterThan(r[i]));
      expect(r[0]).toBeGreaterThanOrEqual(2.5);
    });
  });
});

describe('the phone badges', () => {
  const W = 358;
  const H = 300;
  it('go on places of 3 or more, busiest first, never touching', () => {
    const items = [
      { key: 'a', n: 15, ax: 100, ay: 100 },
      { key: 'b', n: 4, ax: 110, ay: 108 },
      { key: 'c', n: 7, ax: 200, ay: 150 },
      { key: 'd', n: 2, ax: 250, ay: 250 },
    ];
    const out = layoutBadges(items, W, H);
    expect(out.map((b) => b.key)).toEqual(['a', 'c']);
    out.forEach((p, i) => out.slice(i + 1).forEach((q) => expect(Math.abs(p.ax - q.ax) >= (p.w + q.w) / 2 || Math.abs(p.ay - q.ay) >= BADGE_D).toBe(true)));
  });

  it('keep off the zoom buttons and the edges', () => {
    const out = layoutBadges(
      [
        { key: 'ctl', n: 9, ax: W - 20, ay: 40 },
        { key: 'edge', n: 9, ax: 3, ay: 150 },
        { key: 'ok', n: 9, ax: 150, ay: 150 },
      ],
      W,
      H,
    );
    expect(out.map((b) => b.key)).toEqual(['ok']);
    expect(CTL_CORNER.w).toBeGreaterThan(0);
  });

  it('never sit over a busier place that had no room for its own', () => {
    const out = layoutBadges(
      [
        { key: 'a', n: 15, ax: 100, ay: 100, r: 18 },
        { key: 'b', n: 12, ax: 112, ay: 118, r: 18 },
        { key: 'c', n: 5, ax: 120, ay: 140, r: 8 },
      ],
      W,
      H,
    );
    expect(out.map((b) => b.key)).toEqual(['a']);
  });
});

describe('the scale line', () => {
  it('is 100 m where it fits, else a round length', () => {
    expect(scaleFor(0.42)).toEqual({ m: 100, px: 42 });
    expect(scaleFor(4).m).toBe(20);
    expect(scaleFor(0.05).m).toBe(2000);
  });
});

describe('the bubbles', () => {
  it('print a place short and take their tone from the count steps', () => {
    expect(shortPlace('putnam avenue at magee street')).toBe('putnam at magee');
    expect(shortPlace('massachusetts avenue at plympton street')).toBe('mass ave at plympton');
    expect(shortPlace('memorial drive at fowler street')).toBe('memorial at fowler');
    expect(shortPlace('putnam avenue near magee street')).toBe('putnam near magee');
    expect(shortPlace('beacon street')).toBe('beacon street');
    expect([3, 5, 6, 9, 10, 40].map(toneOf)).toEqual(['calm', 'calm', 'warm', 'warm', 'hot', 'hot']);
  });

  const W = 358;
  const H = 380;
  const bub = (id: string, ax: number, ay: number, clear = 20, w = 140, h = 42): BubbleIn => ({ id, ax, ay, w, h, clear });
  const overlap = (a: { l: number; t: number; w: number; h: number }, b: { l: number; t: number; w: number; h: number }) => !(a.l + a.w <= b.l || b.l + b.w <= a.l || a.t + a.h <= b.t || b.t + b.h <= a.t);
  const covers = (p: { l: number; t: number; w: number; h: number }, c: { ax: number; ay: number; clear: number }) =>
    Math.hypot(Math.max(p.l, Math.min(p.l + p.w, c.ax)) - c.ax, Math.max(p.t, Math.min(p.t + p.h, c.ay)) - c.ay) < c.clear;

  it('never cover a place, each other, the zoom buttons or the edges', () => {
    const items = [bub('a', 90, 120, 34), bub('b', 200, 170), bub('c', 120, 300), bub('d', 290, 300, 16)];
    const out = layoutBubbles(items, W, H);
    expect(out.length).toBeGreaterThanOrEqual(3);
    out.forEach((p, i) => {
      expect(p.l).toBeGreaterThanOrEqual(0);
      expect(p.t).toBeGreaterThanOrEqual(0);
      expect(p.l + p.w).toBeLessThanOrEqual(W);
      expect(p.t + p.h).toBeLessThanOrEqual(H);
      expect(p.l + p.w > W - CTL_CORNER.w && p.t < CTL_CORNER.h).toBe(false);
      items.forEach((c) => expect(covers(p, c)).toBe(false));
      out.slice(i + 1).forEach((q) => expect(overlap(p, q)).toBe(false));
    });
  });

  it('point their tail at their place, stopping at its edge', () => {
    const [p] = layoutBubbles([bub('a', 100, 200, 30)], W, H);
    const tip = p.tail[2];
    expect(Math.hypot(tip[0] - 100, tip[1] - 200)).toBeCloseTo(29, 0);
    // the outline runs round body and tail and closes
    const d = outlineOf(p);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    expect(d).toContain(`${tip[0].toFixed(1)} ${tip[1].toFixed(1)}`);
  });

  it('keep clear of a busy place they do not speak for', () => {
    const avoid = [{ ax: 150, ay: 200, clear: 24 }];
    const [p] = layoutBubbles([bub('a', 100, 200, 12)], W, H, avoid);
    expect(covers(p, avoid[0])).toBe(false);
  });

  it('leave a bubble out when it has nowhere clear to go', () => {
    // a low strip of map, two places close together: the first placed has the room
    const out = layoutBubbles([bub('a', 60, 55, 10), bub('b', 70, 60, 10)], 400, 110);
    expect(out.length).toBe(1);
    expect(out[0].id).toBe('a');
  });
});
