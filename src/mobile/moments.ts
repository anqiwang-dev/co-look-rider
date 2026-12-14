/* a ride's moments, read once, for every screen that counts or lists them (dec 13 walk,
   against strava's highlights): one distance per moment, the same in the figure, the rows,
   the map and the sensor details; moments under walking pace kept out of the passes; an
   alert in the same second as your flag folded into the flag; and places counted, not
   samples (the unit notes a moment every few seconds, so one row of parked cars is a dozen
   moments and one place). */

import type { Ride, RideEvent } from '../data/types';
import { NO_CAUSE, STOPPED_KMH, joltAt, readMoment, type Reading } from './reading';
import { familyOf } from './families';

/** moments of one kind this close in time, or on the ground, are one place */
export const SAME_S = 8;
export const SAME_M = 25;
/** the band of the unit's own readout that is the rider, the bike or the bag (RideDetail,
 *  nearestAround): a stored readout this close is not a distance to anything else */
const SELF_M = 0.4;

export interface Moment {
  e: RideEvent;
  read: Reading;
  /** metres to the nearest thing that was not you: the lidar's nearest return, as the
   *  reading names it, or on a ride without the lidar trace the unit's own readout */
  near: number | null;
  /** under walking pace: not a pass, whatever came close */
  stopped: boolean;
  flag: boolean;
  /** the kind it counts as: your own tag, else the reading's; null for none or other */
  kind: string | null;
  /** the reading names no cause */
  blank: boolean;
  /** the hardest knock the motion sensor felt around it, g */
  jolt: number;
}

export interface Place {
  kind: string;
  /** 1, 2, 3 in ride order: the number on the map and on the row */
  n: number;
  /** the moment that stands for the place: your flag, else the closest */
  lead: Moment;
  members: Moment[];
}

const cache = new WeakMap<Ride, Moment[]>();

/** the one distance for a moment */
export function nearOf(ride: Ride, e: RideEvent, read?: Reading): number | null {
  if (ride.lidarGram) return (read || readMoment(ride, e)).lidar?.dist ?? null;
  const c = e.readout?.closest;
  return typeof c === 'number' && c > SELF_M ? c : null;
}

/** every moment of a ride, in ride order, read once */
export function momentsOf(ride: Ride): Moment[] {
  const had = cache.get(ride);
  if (had) return had;
  const flags = ride.events.filter((e) => e.kind === 'confirm');
  const out = [...ride.events]
    // an alert in the same second as your flag is the same moment: the flag keeps it
    .filter((e) => e.kind === 'confirm' || !flags.some((f) => Math.abs(f.t - e.t) < 1))
    .sort((a, b) => a.t - b.t)
    .map((e) => {
      const read = readMoment(ride, e);
      const stopped = (e.readout?.speed ?? 0) < STOPPED_KMH;
      const own = e.tag && e.tag !== 'other' ? e.tag : null;
      const read1 = read.tag && read.tag !== 'other' ? read.tag : null;
      return { e, read, near: nearOf(ride, e, read), stopped, flag: e.kind === 'confirm', kind: own || read1, blank: read.headline === NO_CAUSE, jolt: joltAt(ride, e.t, e.readout?.jolt || 0) };
    });
  cache.set(ride, out);
  return out;
}

/** the kinds that are about a car: a pass, or a parked one's door */
export const CAR_KINDS = new Set(['close pass', 'door zone']);

/** the closest car you were moving past: what "closest car" means. only moments the unit
 *  read as a car count (dec 14: a fence at 0.5 m had become the ride's "closest pass") */
export function closestPass(ms: Moment[]): Moment | null {
  return ms.reduce<Moment | null>((b, m) => (m.near !== null && !m.stopped && !!m.kind && CAR_KINDS.has(m.kind) && (!b || m.near < (b.near as number)) ? m : b), null);
}

/** one kind's moments as places: a moment within SAME_S seconds or SAME_M metres of the
 *  last one of the same kind joins its place. your flag stands for its place, else the
 *  hardest knock for the road's kinds, else the closest moment */
export function placesOf(ms: Moment[], kind: string): Place[] {
  const groups: Moment[][] = [];
  ms.filter((m) => m.kind === kind).forEach((m) => {
    const g = groups[groups.length - 1];
    const last = g?.[g.length - 1];
    if (last && (m.e.t - last.e.t <= SAME_S || Math.hypot(m.e.x - last.e.x, m.e.y - last.e.y) <= SAME_M)) g.push(m);
    else groups.push([m]);
  });
  // the road's kinds are told by the knock, the rest by how close things came
  const surface = familyOf(kind) === 'surface';
  return groups.map((members, i) => {
    const flag = members.find((m) => m.flag);
    const lead =
      flag ||
      (surface
        ? members.reduce((b, m) => (m.jolt > b.jolt ? m : b), members[0])
        : members.reduce((b, m) => (m.near !== null && (b.near === null || m.near < b.near) ? m : b), members[0]));
    return { kind, n: i + 1, lead, members };
  });
}

/** the kinds a ride's moments name, each with its number of places, most first */
export function highlightsOf(ms: Moment[]): { kind: string; n: number }[] {
  const kinds = [...new Set(ms.map((m) => m.kind).filter((k): k is string => !!k))];
  return kinds.map((kind) => ({ kind, n: placesOf(ms, kind).length })).sort((a, b) => b.n - a.n || a.kind.localeCompare(b.kind));
}
