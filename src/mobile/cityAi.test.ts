import { describe, expect, it } from 'vitest';
import {
  CLUSTER_RIDERS,
  MAX_PICKS,
  STALE_DAYS,
  analyse,
  bubblesOf,
  clusters,
  crossOf,
  kindN,
  metresApart,
  repeats,
  rising,
  stale,
  streetOf,
  stretchOf,
  teamOf,
  timePatterns,
  together,
  type AiReport,
} from './cityAi';
import { DESKS } from './cityRead';

// a made-up street running east from a corner in cambridgeport; x metres east, y north
const LAT = 42.3605;
const LON = -71.1085;
const M_LON = 111320 * Math.cos((LAT * Math.PI) / 180);
let n = 0;
const r = (tag: string, place: string, x: number, extra: Partial<AiReport> = {}, y = 0): AiReport => ({
  id: `t-${n++}`,
  tag,
  place,
  age: 2,
  riders: 4,
  step: 'new',
  lat: LAT + y / 110540,
  lon: LON + x / M_LON,
  ...extra,
});
const WEEK = { days: 7, words: 'this week' };
const MONTH = { days: 30, words: 'in the last 30 days' };
const ALL = { days: Infinity, words: 'since the first push' };

describe('streets and stretches', () => {
  it('reads the street and the cross street out of a place', () => {
    expect(streetOf('putnam avenue at magee street')).toBe('putnam avenue');
    expect(crossOf('putnam avenue at magee street')).toBe('magee street');
    expect(streetOf('memorial drive')).toBe('memorial drive');
    expect(crossOf('memorial drive')).toBeNull();
  });

  it('measures metres between two reports', () => {
    expect(Math.round(metresApart(r('debris', 'a', 0), r('debris', 'a', 100)))).toBe(100);
    expect(metresApart({ lat: 1 }, { lat: 1, lon: 2 })).toBe(Infinity);
  });

  it('names a stretch by the cross streets at either end, in order along the street', () => {
    const g = [r('door zone', 'putnam avenue at kinnaird street', 240), r('door zone', 'putnam avenue at magee street', 0), r('door zone', 'putnam avenue at flagg street', 120)];
    const s = stretchOf(g);
    expect(s.corners).toBe(3);
    expect(s.span).toBe(240);
    // the end it starts from depends on the street's direction; both ends are named
    expect([s.from, s.to].sort()).toEqual(['kinnaird street', 'magee street']);
    expect(s.name).toMatch(/^putnam avenue between (magee|kinnaird) street and (kinnaird|magee) street$/);
  });

  it('borrows the nearest cross street when the reports name none, and says near', () => {
    const street = [r('debris', 'memorial drive at fowler street', 60)];
    const s = stretchOf([r('debris', 'memorial drive', 0), r('debris', 'memorial drive', 30)], street);
    expect(s.name).toBe('memorial drive near fowler street');
    expect(s.corners).toBe(0);
  });
});

describe('clusters: one kind along one stretch', () => {
  it('finds potholes along one stretch under several place names, for the maintenance crews', () => {
    const list = [
      r('pothole or surface defect', 'putnam avenue at magee street', 0, { riders: 5 }),
      r('pothole or surface defect', 'putnam avenue at magee street', 20, { riders: 3 }),
      r('pothole or surface defect', 'putnam avenue at flagg street', 150, { riders: 4 }),
      r('pothole or surface defect', 'putnam avenue at kinnaird street', 300, { riders: 2 }),
      // another street, the same kind: not part of it
      r('pothole or surface defect', 'river street at blackstone street', 10, { riders: 9 }, 40),
    ];
    const c = clusters(list, WEEK);
    expect(c).toHaveLength(1);
    expect(c[0].n).toBe(4);
    expect(c[0].riders).toBe(14);
    expect(c[0].desk).toBe('surface');
    expect(c[0].act).toBe('assign');
    expect(c[0].team).toBe('maintenance crews');
    expect(c[0].say).toContain('4 potholes');
    expect(c[0].say).toContain('14 rider confirmations this week');
    expect(c[0].why).toContain('under 3 place names');
    // most riders first
    expect(c[0].ids[0]).toBe(list[0].id);
  });

  it('keeps reports far apart on one street as separate stretches, and drops thin ones', () => {
    const far = [0, 10, 20].map((x) => r('door zone', 'cambridge street at a street', x, { riders: 5 }));
    const away = [2000, 2010].map((x) => r('door zone', 'cambridge street at b street', x, { riders: 9 }));
    const c = clusters([...far, ...away], WEEK);
    expect(c).toHaveLength(1);
    expect(c[0].ids.sort()).toEqual(far.map((h) => h.id).sort());
    expect(c[0].act).toBe('planning');
  });

  it('needs riders behind it, counts only open reports, and respects the range', () => {
    const thin = [0, 10, 20].map((x) => r('debris', 'main street at x street', x, { riders: 1 }));
    expect(clusters(thin, WEEK)).toHaveLength(0);
    const old = [0, 10, 20].map((x) => r('debris', 'main street at x street', x, { riders: CLUSTER_RIDERS, age: 12 }));
    expect(clusters(old, WEEK)).toHaveLength(0);
    expect(clusters(old, MONTH)).toHaveLength(1);
    const fixed = [0, 10, 20].map((x) => r('debris', 'main street at x street', x, { riders: CLUSTER_RIDERS, step: 'fixed' }));
    expect(clusters(fixed, WEEK)).toHaveLength(0);
  });
});

describe('two kinds together', () => {
  it('reads door zones and close passes on one stretch as street design', () => {
    const list = [
      r('door zone', 'putnam avenue at magee street', 0),
      r('door zone', 'putnam avenue at flagg street', 100),
      r('close pass', 'putnam avenue at flagg street', 110),
      r('close pass', 'putnam avenue at kinnaird street', 220),
    ];
    const t = together(list, WEEK);
    expect(t).toHaveLength(1);
    expect(t[0].desk).toBe('design');
    expect(t[0].act).toBe('planning');
    expect(t[0].tags).toEqual(['door zone', 'close pass']);
    expect(t[0].why).toContain('2 door zones and 2 close passes');
    expect(t[0].say).toContain('door zones and close passes, 3 corners, 16 rider confirmations this week');
  });

  it('needs two of each', () => {
    const list = [r('door zone', 'putnam avenue at magee street', 0), r('close pass', 'putnam avenue at magee street', 10), r('close pass', 'putnam avenue at magee street', 20)];
    expect(together(list, WEEK)).toHaveLength(0);
  });
});

describe('repeats after a fix', () => {
  it('finds the same kind pushed again near a report marked fixed, after it', () => {
    const fixed = r('pothole or surface defect', 'river street at kinnaird street', 0, { step: 'fixed', age: 20 });
    const back = [r('pothole or surface defect', 'river street at kinnaird street', 30, { age: 5 }), r('pothole or surface defect', 'river street at kinnaird street', 60, { age: 1, riders: 6 })];
    const before = r('pothole or surface defect', 'river street at kinnaird street', 10, { age: 25 });
    const otherKind = r('debris', 'river street at kinnaird street', 10, { age: 3 });
    const rp = repeats([fixed, ...back, before, otherKind], MONTH);
    expect(rp).toHaveLength(1);
    expect(rp[0].fixedId).toBe(fixed.id);
    expect(rp[0].ids).toEqual([back[1].id, back[0].id]);
    expect(rp[0].why).toContain('pushed 20 days ago');
    expect(rp[0].why).toContain('2 more of the same kind within 120 m after it, the latest yesterday');
    expect(rp[0].act).toBe('back');
  });

  it('counts from the day it was marked fixed, when the dashboard dated it', () => {
    const fixed = r('debris', 'main street at x street', 0, { step: 'fixed', age: 20, fixedAge: 4 });
    const list = [fixed, r('debris', 'main street at x street', 10, { age: 6 }), r('debris', 'main street at x street', 20, { age: 2 }), r('debris', 'main street at x street', 30, { age: 1 })];
    const rp = repeats(list, MONTH);
    expect(rp[0].n).toBe(2);
    expect(rp[0].why).toContain('marked fixed (4 days ago)');
  });
});

describe('rising', () => {
  // the city's own pushes, steady over four weeks: 4 a week on another street
  const city = Array.from({ length: 16 }, (_, i) => r('debris', 'far street at y street', i * 5, { age: Math.floor(i / 4) * 7 + 6 }, 3000));
  it('finds one kind on one street rising well past the city', () => {
    const now = Array.from({ length: 6 }, (_, i) => r('vehicle in bike lane', 'western avenue at jay street', i * 40, { age: i % 7 }));
    const before = [r('vehicle in bike lane', 'western avenue at jay street', 0, { age: 10 }), r('vehicle in bike lane', 'western avenue at jay street', 0, { age: 20 })];
    const ri = rising([...city, ...now, ...before]);
    expect(ri).toHaveLength(1);
    expect(ri[0].where).toBe('western avenue');
    expect(ri[0].say).toBe('watch western avenue: 6 cars in the bike lane this week, 2 in the 3 weeks before');
    expect(ri[0].why).toContain('this kind on this street rose at least twice that');
    expect(ri[0].team).toBe('enforcement');
  });

  it('says nothing without weeks enough to compare', () => {
    const now = Array.from({ length: 6 }, (_, i) => r('vehicle in bike lane', 'western avenue at jay street', i * 40, { age: i }));
    expect(rising(now)).toHaveLength(0);
  });

  it('does not call a street rising when the whole city rose as much', () => {
    const busyCity = [...city, ...Array.from({ length: 40 }, (_, i) => r('debris', 'far street at y street', i, { age: 1 }, 3000))];
    const now = Array.from({ length: 4 }, (_, i) => r('door zone', 'putnam avenue at magee street', i * 10, { age: 1 }));
    const before = Array.from({ length: 3 }, (_, i) => r('door zone', 'putnam avenue at magee street', i * 10, { age: 8 + i * 7 }));
    expect(rising([...busyCity, ...now, ...before])).toHaveLength(0);
  });
});

describe('stale', () => {
  it('finds the reports open longest with riders behind them and nobody backing them', () => {
    const list = [
      r('pothole or surface defect', 'a street', 0, { age: 40, riders: 8 }),
      r('debris', 'b street', 500, { age: 30, riders: 7, step: 'seen' }),
      r('pothole or surface defect', 'c street', 900, { age: 50, riders: 9, step: 'backed' }),
      r('pothole or surface defect', 'd street', 900, { age: 10, riders: 20 }),
    ];
    const s = stale(list, ALL);
    expect(s).toHaveLength(1);
    expect(s[0].desk).toBe('surface');
    expect(s[0].n).toBe(2);
    expect(s[0].say).toBe('answer the oldest on the surface: 2 reports open 30 to 40 days, 15 rider confirmations');
    expect(s[0].act).toBe('seen');
    // inside the range only
    expect(stale(list, { days: STALE_DAYS, words: '' })).toHaveLength(0);
  });
});

describe('time of day', () => {
  it('only speaks where the reports carry an hour', () => {
    const untimed = Array.from({ length: 10 }, (_, i) => r('vehicle in bike lane', 'main street at x street', i * 5));
    expect(timePatterns(untimed, WEEK)).toHaveLength(0);
    const timed = untimed.map((h, i) => ({ ...h, hour: i < 8 ? 8 : 14 }));
    const t = timePatterns(timed, WEEK);
    expect(t).toHaveLength(1);
    expect(t[0].why).toBe('8 of 10 cars in the bike lane on main street were seen in the morning rush (7 to 10).');
  });
});

describe('the suggestions', () => {
  const putnam = [
    r('door zone', 'putnam avenue at magee street', 0, { riders: 9 }),
    r('door zone', 'putnam avenue at flagg street', 100, { riders: 7 }),
    r('close pass', 'putnam avenue at flagg street', 110, { riders: 8 }),
    r('close pass', 'putnam avenue at kinnaird street', 220, { riders: 6 }),
  ];
  const holes = [0, 20, 40].map((x) => r('pothole or surface defect', 'river street at blackstone street', x, { riders: 5 }, 800));
  const old = [r('vehicle in bike lane', 'a street', 0, { age: 40, riders: 8 }, 3000), r('construction', 'b street', 0, { age: 35, riders: 7 }, 3500)];

  it('takes the strongest of each kind, then the rest, never two over mostly the same reports', () => {
    const a = analyse([...putnam, ...holes, ...old], ALL);
    expect(a.picks.length).toBeLessThanOrEqual(MAX_PICKS);
    const kinds = a.picks.map((p) => p.kind);
    expect(kinds).toContain('together');
    expect(kinds).toContain('cluster');
    expect(kinds).toContain('stale');
    // the door zones on putnam are in the "together" suggestion; a cluster of them alone would repeat it
    const ids = a.picks.flatMap((p) => p.ids);
    expect(new Set(ids).size).toBe(ids.length);
    // strongest first
    expect(a.picks.map((p) => p.score)).toEqual([...a.picks.map((p) => p.score)].sort((x, y) => y - x));
    expect(a.timed).toBe(false);
    expect(a.read).toBe(9);
  });

  it('is the same every time for the same reports', () => {
    const one = analyse([...putnam, ...holes], ALL).picks.map((p) => p.key);
    const two = analyse([...holes].reverse().concat(putnam), ALL).picks.map((p) => p.key);
    expect(two).toEqual(one);
  });

  it('only names the teams the desks name, and every line has its numbers', () => {
    const named = DESKS.flatMap((d) => d.who.split(' · ')[1].split(', '));
    ['pothole or surface defect', 'debris', 'vehicle in bike lane', 'door zone', 'construction', 'other'].forEach((t) => {
      const team = teamOf(t);
      if (team) expect(named).toContain(team);
    });
    analyse([...putnam, ...holes, ...old], ALL).picks.forEach((p) => {
      expect(p.why).toMatch(/\d/);
      expect(p.say).toMatch(/\d/);
      expect(p.say).not.toMatch(/[A-Z]|!|\u2014|--/);
      expect(p.why).not.toMatch(/[A-Z]|!|\u2014|--/);
    });
  });

  it('says a kind in words, one or many', () => {
    expect(kindN('close pass', 1)).toBe('1 close pass');
    expect(kindN('close pass', 3)).toBe('3 close passes');
    expect(kindN('vehicle in bike lane', 2)).toBe('2 cars in the bike lane');
  });

  it('hands the map one bubble per suggestion, at its middle, by rank', () => {
    const list = [...putnam, ...holes, ...old];
    const a = analyse(list, ALL);
    const b = bubblesOf(a.picks, list, (id) => (id === putnam[0].id ? '/x.jpg' : undefined));
    expect(b).toHaveLength(a.picks.length);
    expect(b[0].tone).toBe('hot');
    expect(b[0].title).toBe(a.picks[0].where);
    const together = b.find((x) => x.id === a.picks.find((p) => p.kind === 'together')!.key)!;
    expect(together.photo).toBe('/x.jpg');
    expect(Math.round(metresApart(together, putnam[0]))).toBeGreaterThan(80);
  });
});
