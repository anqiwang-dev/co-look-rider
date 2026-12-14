/* the reading: what the unit's own data says happened at one moment (anqi's call: tapping
   a frame should say what the problem was, not just show the picture).

   three sources, all recorded on the bike:
   - the camera's detector. every ride is run through yolo11m with bytetrack at import
     (scripts/perceive.py), so each car, truck, person and bicycle is a track of boxes in
     display space. a box gives a direction (where it sits across the frame) and a rough
     range (how tall it is against how tall that kind of thing is).
   - the lidar. a ring of 120 rays, once a second, with the rays that always see the rider
     left out (lidar.ts). it gives a true range and a bearing.
   - the motion sensor and the gps: a jolt in g, and the speed.

   the reading puts them together with plain rules and says how sure it is. it is a guess
   to check against the frame, never a verdict, and the screen says so. */

import type { Ride, RideEvent } from '../data/types';
import { selfRays } from './lidar';

/* the camera: sony imx500 at full field of view (2028 x 1520, 4.74 mm lens, 6.29 x 4.71 mm
   active area: 67 x 53 degrees), mounted turned a quarter so the footage is portrait. the
   detector's boxes are in that portrait display space, 1520 wide. */
export const CAM = { W: 1520, H: 2028, HFOV: 52.9 };
const FOCAL = CAM.W / 2 / Math.tan(((CAM.HFOV / 2) * Math.PI) / 180);

// how tall each kind of thing usually is, metres, for the range from a box
const TALL: Record<string, number> = { car: 1.5, truck: 3.0, bus: 3.1, motorcycle: 1.2, bicycle: 1.1, person: 1.7, dog: 0.6, 'traffic light': 0.9 };
const VEHICLE = new Set(['car', 'truck', 'bus', 'motorcycle']);
/** what counts as an obstacle on a street: things that move or stand in your way. signs and
 *  lights are the street's furniture, not obstacles */
export const OBSTACLE = new Set(['car', 'truck', 'bus', 'motorcycle', 'bicycle', 'person', 'dog']);
/** one frame's worth of the detector, seconds either side: what the frame on screen shows */
export const FRAME_WIN = 0.35;
/** how far out a frame's boxes are drawn and counted, metres */
export const FRAME_RANGE = 20;

export interface Seen {
  id: string;
  cls: string;
  /** degrees off straight ahead, positive to the right */
  angle: number;
  /** metres; from the lidar when a return lines up with it, else from the box */
  dist: number;
  ranged: 'lidar' | 'camera';
  /** how long it stayed in view, seconds */
  secs: number;
  /** its box grew over the moment: it was getting nearer */
  closing: boolean;
  conf: number;
}

export interface Reading {
  headline: string;
  /** the hazard tag the report form should start on, if the reading names one */
  tag: string | null;
  sure: 'clear' | 'likely' | 'unsure';
  /** one line per sensor: `value` in a sentence, `big` and `small` for a card */
  evidence: { label: string; value: string; big: string; small: string }[];
  /** what the detector found around the moment, nearest first */
  seen: Seen[];
  lidar: { dist: number; angle: number } | null;
}

/** under this the rider is stopped or walking the bike: a car beside you then is traffic
 *  you are standing in, not a pass (dec 13 walk: a 0.7 m "pass" at 0 km/h) */
export const STOPPED_KMH = 5;
/** the door zone's width, metres: the distance the unit reads as a close pass or the door
 *  zone (RideCharts draws the same line). past it a rider is near parked cars, not in a
 *  door's reach */
export const DOOR_REACH = 1.5;
/** what the reading says when the sensors point at nothing in particular */
export const NO_CAUSE = 'the sensors do not name a cause here';

export const bearing = (a: number) => (Math.abs(a) <= 4 ? 'ahead' : `${Math.round(Math.abs(a))}° ${a > 0 ? 'right' : 'left'}`);
const side = (a: number) => (Math.abs(a) <= 12 ? 'ahead of you' : a > 0 ? 'to your right' : 'to your left');
const onSide = (a: number) => (a > 0 ? 'on your right' : 'on your left');
const m1 = (d: number) => `${d < 10 ? d.toFixed(1) : Math.round(d)} m`;

/** the nearest lidar return around t, not the rider: metres and degrees (+ right) */
export function nearestLidar(ride: Ride, t: number): { dist: number; angle: number } | null {
  const g = ride.lidarGram;
  if (!g) return null;
  const self = selfRays(g.grid);
  const rays = g.grid[0]?.length || ride.rays || 120;
  let best: { dist: number; angle: number } | null = null;
  for (let k = Math.floor((t - 1) / g.dt); k <= Math.floor((t + 1) / g.dt); k++) {
    (g.grid[k] || []).forEach((dm, i) => {
      if (dm <= 3 || self[i]) return;
      const d = dm / 10;
      let a = (i * 360) / rays;
      if (a > 180) a -= 360;
      // under 0.6 m and behind the rider is the bike, a bag, a leg: selfRays catches the
      // rays that always read it, this catches the ones that only sometimes do
      if (d < 0.6 && Math.abs(a) > 120) return;
      if (!best || d < best.dist) best = { dist: d, angle: a };
    });
  }
  return best;
}

/** everything the detector held in view within `win` seconds of t, nearest first */
export function objectsAt(ride: Ride, t: number, win = 1): Seen[] {
  const tracks = ride.tracks?.tracks || [];
  const out: Seen[] = [];
  tracks.forEach((tr) => {
    const near = tr.boxes.filter((b) => Math.abs(b[0] - t) <= win);
    if (!near.length) return;
    const b = near.reduce((p, q) => (Math.abs(q[0] - t) < Math.abs(p[0] - t) ? q : p));
    const [, x, , w, h, conf] = b;
    const cx = x + w / 2;
    const angle = (Math.atan((cx - CAM.W / 2) / FOCAL) * 180) / Math.PI;
    const dist = Math.max(1.2, Math.min(40, ((TALL[tr.cls] || 1.5) * FOCAL) / Math.max(12, h)));
    const first = near[0];
    const last = near[near.length - 1];
    out.push({
      id: `t${tr.id}`,
      cls: tr.cls,
      angle,
      dist,
      ranged: 'camera',
      secs: Math.max(0, tr.boxes[tr.boxes.length - 1][0] - tr.boxes[0][0]),
      closing: near.length > 2 && last[4] > first[4] * 1.12,
      conf,
    });
  });
  return out.sort((a, b) => a.dist - b.dist);
}

/** the camera's objects with the lidar's range laid onto the one it lines up with */
export function fuse(seen: Seen[], lidar: { dist: number; angle: number } | null): Seen[] {
  if (!lidar) return seen;
  // the lidar sees all round; the camera only ahead. a return within the camera's view and
  // within 14 degrees of an object's direction is taken to be that object
  const inView = Math.abs(lidar.angle) <= CAM.HFOV / 2 + 6;
  // (dec 14: and only when the camera's own range is in the same ballpark: a car the camera
  // puts 10 m off is not the thing the lidar hit at 0.8 m, the kerb or a post is)
  const match = inView ? seen.filter((s) => Math.abs(s.angle - lidar.angle) <= 14 && s.dist <= lidar.dist * 4 + 3).sort((a, b) => a.dist - b.dist)[0] : undefined;
  if (!match) return seen;
  return seen.map((s) => (s === match ? { ...s, dist: lidar.dist, ranged: 'lidar' as const } : s)).sort((a, b) => a.dist - b.dist);
}

/** the ride's speed at time t, km/h, from the gps track; null outside it */
function speedAt(ride: Ride, t: number): number | null {
  const T = (ride as unknown as { t?: number[] }).t;
  const V = (ride as unknown as { speed?: number[] }).speed;
  if (!T || !V || !T.length || t < T[0]) return null;
  let i = 0;
  while (i < T.length - 1 && T[i + 1] <= t) i++;
  return V[i] ?? null;
}

const count = (seen: Seen[]) => {
  const n: Record<string, number> = {};
  seen.forEach((s) => (n[s.cls] = (n[s.cls] || 0) + 1));
  return Object.entries(n)
    .sort((a, b) => b[1] - a[1])
    .map(([c, k]) => (k === 1 ? `1 ${c}` : `${k} ${c === 'person' ? 'people' : c === 'bus' ? 'buses' : c + 's'}`))
    .join(', ');
};

/** the hardest knock the motion sensor felt within half a second of t, in g over
 *  gravity; the event's own readout when the ride has no trace */
export function joltAt(ride: Ride, t: number, fallback = 0): number {
  const tr = (ride as unknown as { imuTrace?: { t: number[]; g: number[] } }).imuTrace;
  if (!tr?.t?.length) return fallback;
  let m = 0;
  tr.t.forEach((x, i) => {
    if (Math.abs(x - t) <= 0.5) m = Math.max(m, tr.g[i] || 0);
  });
  return m;
}

/** the reading at any second of the ride, not only at an event: what the reel scrubs */
export function readAt(ride: Ride, t: number): Reading {
  const speed = speedAt(ride, t) ?? 0;
  const e = { id: `t${t.toFixed(1)}`, kind: 'alert', t, x: 0, y: 0, place: '', readout: { speed, closest: 0, bearing: 'ahead', jolt: joltAt(ride, t) } } as unknown as RideEvent;
  return readMoment(ride, e);
}

export function readMoment(ride: Ride, e: RideEvent): Reading {
  const lidar = nearestLidar(ride, e.t);
  const seen = fuse(objectsAt(ride, e.t), lidar);
  // the unit's own alert threshold is 1.4 g: below it a rough street, not one knock
  const jolt = joltAt(ride, e.t, e.readout.jolt || 0);
  const speed = e.readout.speed || 0;
  const vehicles = seen.filter((s) => VEHICLE.has(s.cls));
  const people = seen.filter((s) => s.cls === 'person');
  const near = seen[0];
  const framed = fuse(objectsAt(ride, e.t, FRAME_WIN), lidar).filter((x) => OBSTACLE.has(x.cls) && x.dist <= FRAME_RANGE);

  let headline = NO_CAUSE;
  let tag: string | null = null;
  let sure: Reading['sure'] = 'unsure';

  // a passing vehicle the lidar ranged close: the clearest thing the unit can say
  const closeBy = vehicles.find((v) => v.ranged === 'lidar' && v.dist < DOOR_REACH);
  const inFrame = framed.filter((x) => VEHICLE.has(x.cls));
  // the lidar is close on the side where the camera saw a vehicle, even if the two do not
  // line up exactly (a vehicle beside the rider is past the camera's edge)
  const besideBy = !closeBy && lidar && lidar.dist < 1.2 && Math.abs(lidar.angle) > CAM.HFOV / 2 ? inFrame.find((v) => Math.sign(v.angle) === Math.sign(lidar.angle) && v.dist <= Math.max(2.5, lidar.dist * 3) && Math.abs(v.angle) >= 15) : undefined;
  // stopped or walking pace, a car that close is traffic you stand in, not a pass
  const moving = speed >= STOPPED_KMH;
  const passer = moving ? closeBy : undefined;
  const besideClose = moving ? besideBy : undefined;
  const stoppedBy = moving ? undefined : closeBy || besideBy;
  const ahead = vehicles.find((v) => Math.abs(v.angle) <= 12 && v.dist < 7);
  const before = speedAt(ride, e.t - 3);
  const slowed = before !== null && speed < 8 && before > speed + 5;
  // parked cars on the right: the one beside you is past the camera's edge but the lidar
  // has it; the camera has the ones further along
  // (dec 14: only cars the camera puts within 8 m on that side count. a car 15 m up the street
  // with a fence at the rider's elbow was read as a door zone, and the photo showed a fence)
  // the cars that make it a door zone must be in the photo itself, so what the line says is
  // what the rider sees (dec 14: a corner the cars were already past read as a door zone)
  const doorZone = speed >= 2 && lidar && lidar.angle > 25 && lidar.angle < 130 && lidar.dist < 2.2 && inFrame.some((v) => v.angle > 8 && v.dist <= 8);
  const parkedRight = speed >= 2 ? inFrame.find((v) => v.angle > 12 && v.dist < 4 && !v.closing) : undefined;
  const person = people.find((p) => p.dist < 5);

  // the first and last seconds of a ride are getting on and off the bike, often on the
  // pavement, sometimes with the rider's own arm in the frame (dec 14 photo check): slow
  // moments there are said as that and not counted
  const dur = (ride as unknown as { durationS?: number }).durationS;
  const edge = speed < 5 && (e.t < 15 || (!!dur && e.t > dur - 35));

  if (edge) {
    headline = e.t < 15 ? 'setting off: not counted' : 'stopping at the end of the ride: not counted';
  } else if (jolt >= 1.4) {
    headline = `a hard bump from the road surface (${jolt.toFixed(1)} g)`;
    tag = 'pothole or surface defect';
    sure = jolt >= 2 ? 'clear' : 'likely';
  } else if (passer) {
    // beside you it passed; straight ahead it was in your way
    headline = Math.abs(passer.angle) <= 12 ? `a ${passer.cls} came within ${m1(passer.dist)}, right in front of you` : `a ${passer.cls} passed ${m1(passer.dist)} ${side(passer.angle)}`;
    tag = 'close pass';
    sure = passer.dist < 1 ? 'clear' : 'likely';
  } else if (doorZone && lidar) {
    headline = `${speed < 1 ? 'stopped' : 'riding'} ${m1(lidar.dist)} from cars parked on your right`;
    tag = 'door zone';
    sure = 'likely';
  } else if (besideClose && lidar) {
    // the return is past the camera's edge; the vehicle the camera saw on that side is the
    // likeliest thing it was. a car growing in the frame is one you are riding up to, so a
    // parked one; only one on the traffic side that is not is a pass (dec 14 photo check:
    // parked cars on the right were being called passes)
    if (lidar.angle < 0 && !besideClose.closing && speed >= 8 && lidar.dist < 1) {
      headline = `a ${besideClose.cls} close ${onSide(lidar.angle)}, ${m1(lidar.dist)}`;
      tag = 'close pass';
    } else {
      headline = `riding ${m1(lidar.dist)} from a parked ${besideClose.cls} ${onSide(lidar.angle)}`;
      tag = 'door zone';
    }
    sure = 'likely';
  } else if (stoppedBy && lidar) {
    const d = closeBy ? closeBy.dist : lidar.dist;
    const a = closeBy ? closeBy.angle : lidar.angle;
    headline = `${speed < 1 ? 'stopped' : 'nearly stopped'}, with a ${stoppedBy.cls} ${m1(d)} ${side(a)}`;
  } else if (ahead && slowed) {
    headline = `a ${ahead.cls} ${m1(ahead.dist)} ahead of you, and you had slowed from ${Math.round(before!)} to ${Math.round(speed)} km/h`;
    tag = 'vehicle in bike lane';
    sure = 'likely';
  } else if (parkedRight) {
    headline = `${speed < 1 ? 'stopped' : 'riding'} ${m1(parkedRight.dist)} past a parked ${parkedRight.cls} on your right`;
    tag = 'door zone';
    sure = 'unsure';
  } else if (lidar && moving && lidar.dist < 1.2 && Math.abs(lidar.angle) > 20) {
    // close, but no vehicle the camera saw near that side: a fence, a pole, the curb, a
    // parked bike. said as what it is, and not counted as a pass (dec 14 photo check)
    const sideCar = vehicles.find((v) => Math.sign(v.angle) === Math.sign(lidar.angle) && v.dist <= 8);
    headline = sideCar
      ? `something close ${onSide(lidar.angle)}, ${m1(lidar.dist)}, with a ${sideCar.cls} ${m1(sideCar.dist)} along that side`
      : `something close ${onSide(lidar.angle)}, ${m1(lidar.dist)}. the camera boxed no vehicle there: a kerb, a fence, a pole or a parked car`;
  } else if (person) {
    // what the camera ranged, said as the camera's: the lidar's nearest can be something else
    headline = `the camera saw a person ${m1(person.dist)} ${side(person.angle)}`;
    tag = 'other';
    sure = 'unsure';
  } else if (near) {
    headline = `the nearest thing the camera saw was a ${near.cls}, ${m1(near.dist)} ${side(near.angle)}`;
  }

  const road = jolt >= 1.4 ? `${jolt.toFixed(1)} g` : jolt >= 0.5 ? 'rough' : 'smooth';
  const evidence = [
    // the camera line counts what the frame itself shows (the boxes drawn on it), not the
    // two seconds the reading looks across, where a row of parked cars adds up fast
    {
      label: 'camera',
      value: framed.length ? `${count(framed)} in this frame; nearest a ${framed[0].cls}, ${m1(framed[0].dist)} ${bearing(framed[0].angle)}` : 'nothing in the way in this frame',
      big: framed.length ? count(framed) : 'nothing',
      small: framed.length ? `nearest ${m1(framed[0].dist)}, ${bearing(framed[0].angle)}` : 'in the way in this frame',
    },
    {
      label: 'lidar',
      value: lidar ? `nearest return ${m1(lidar.dist)}, ${bearing(lidar.angle)}` : 'nothing within range',
      big: lidar ? m1(lidar.dist) : 'nothing',
      small: lidar ? `nearest, ${bearing(lidar.angle)}` : 'within range',
    },
    {
      label: 'road',
      value: jolt >= 1.4 ? `a hard bump (${jolt.toFixed(1)} g)` : road,
      big: road,
      small: jolt >= 1.4 ? 'a hard bump' : 'from the motion sensor',
    },
    { label: 'speed', value: `${Math.round(speed)} km/h`, big: `${Math.round(speed)} km/h`, small: 'this second' },
  ];

  return { headline, tag, sure, evidence, seen, lidar };
}

/** what the problem is, in a line, for each kind the reading names: what a rider and a
 *  planner should take from the frame. plain words, no figures the unit did not measure */
export const PROBLEM: Record<string, string> = {
  'door zone': 'cars are parked right beside the line you ride. a door opening here would reach you before you could stop.',
  // a door zone reading past the door's width: near parked cars, not in a door's reach
  'near parked cars': `you rode near parked cars here, a little wider than the ${DOOR_REACH} m the unit counts as a door's reach.`,
  'close pass': 'a vehicle passed closer than 1.5 m, the distance the unit warns at. there was no room left if either of you moved.',
  'vehicle in bike lane': 'a vehicle stood in your way and you had to slow down. riders here get pushed out into traffic.',
  'pothole or surface defect': 'the road knocked the bike hard here. a hole or broken patch like this can throw a rider off.',
  'dangerous intersection': 'turning and crossing traffic meet the bike line here, with little to keep them apart.',
  debris: 'something is lying in the lane that riders have to swerve around.',
  'blocked or missing lane': 'the bike lane is blocked or stops here, so riders have to merge with traffic.',
  construction: 'work on the street takes the space riders use, often without a marked way round.',
  other: 'the unit cannot name a cause here. look at the frame and decide whether it is worth reporting.',
};

/** the line under a reading: what the problem is. a door zone reading only says a door
 *  would reach you when the lidar put the cars inside the door's width */
export function problemFor(r: Pick<Reading, 'tag' | 'lidar'>): string {
  if (r.tag === 'door zone' && r.lidar && r.lidar.dist > DOOR_REACH) return PROBLEM['near parked cars'];
  return PROBLEM[r.tag || 'other'] || PROBLEM.other;
}
