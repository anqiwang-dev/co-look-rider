/* the city's side, read once for the palantir version's desk (queue, place, lineage) and for
   the phone's "how the city sees it": every report pushed to the dashboard (this phone's and
   the sample crowd's), with what the city did laid over each, placed on the big plate,
   cambridge only, and co-look's grouping (cityAi.ts) over the last 30 days. the same reading
   as the old dashboard (CityDash.tsx), without its tabs. */

import { useEffect, useMemo, useState } from 'react';
import type { City } from '../data/types';
import { useAllHazards, loadCrowd, loadPlate, today, type MyHazard } from '../mobile/store';
import { cityAct, useCityActs, useDeskActs, withCity, type CityAct, type WithCity } from '../mobile/cityActs';
import { ageOf, inCambridge } from '../mobile/cityRead';
import { hazardOn, latLonToPlate, plateToLatLon } from '../mobile/geo';
import { analyse, type AiReport, type Analysis, type Finding, type Step } from '../mobile/cityAi';
import type { Rung } from './glyphs';

export interface CityRow extends WithCity {
  at: [number, number] | null;
  lat?: number;
  lon?: number;
  /** days since it was pushed */
  age: number;
  opened: boolean;
}

export const pushedOn = (h: MyHazard) => h.sentOn || h.date;

/** where a report stands, in the ladder both ends share */
export function rungOf(h: WithCity): Rung {
  if (!h.sentOn) return 'new';
  if (h.status === 'closed without action') return 'closed';
  if (h.status === 'resolved') return 'fixed';
  if (h.status === 'in progress') return 'working';
  if (h.thumbsOn) return 'backed';
  if (h.seenOn || h.status === 'acknowledged') return 'seen';
  return 'sent';
}

const STEP_OF: Record<Rung, Step> = { new: 'new', sent: 'new', seen: 'seen', backed: 'backed', working: 'working', fixed: 'fixed', closed: 'closed' };

/** the window the grouping reads, and what "new" means on the queue */
export const DAYS = 30;
export const NEW_DAYS = 7;

let AREA: City | null = null;
let CROWD: MyHazard[] | null = null;

export interface CityData {
  ready: boolean;
  area: City | null;
  rows: CityRow[];
  byId: Map<string, CityRow>;
  ai: Analysis | null;
  /** places sent to planning: the finding's key, and the day */
  planning: Map<string, string>;
}

export function useCity(): CityData {
  const all = useAllHazards();
  const acts = useCityActs();
  const desk = useDeskActs();
  const [area, setArea] = useState<City | null>(AREA);
  const [crowd, setCrowd] = useState<MyHazard[] | null>(CROWD);
  useEffect(() => {
    let on = true;
    if (!AREA)
      loadPlate('area')
        .then((c) => {
          AREA = c;
          if (on) setArea(c);
        })
        .catch(() => undefined);
    if (!CROWD)
      loadCrowd()
        .then((l) => {
          CROWD = l;
          if (on) setCrowd(l);
        })
        .catch(() => on && setCrowd([]));
    return () => {
      on = false;
    };
  }, []);

  const rows = useMemo<CityRow[]>(() => {
    if (!area) return [];
    const raw: WithCity[] = [...(all as WithCity[]).filter((h) => h.sentOn && h.channel === 'dashboard'), ...(crowd || []).map((h) => withCity(h, acts))];
    return raw
      .map((h) => {
        const at = h.lat != null && h.lon != null ? latLonToPlate(area, h.lat, h.lon) : hazardOn(area, h);
        const ll = h.lat != null && h.lon != null ? [h.lat, h.lon] : at ? plateToLatLon(area, at[0], at[1]) : null;
        return { ...h, at, lat: ll ? ll[0] : undefined, lon: ll ? ll[1] : undefined, age: ageOf(pushedOn(h)), opened: !!desk[h.id]?.opened };
      })
      .filter((h) => h.lat != null && h.lon != null && inCambridge(h.lat, h.lon));
  }, [all, crowd, acts, desk, area]);

  const byId = useMemo(() => new Map(rows.map((h) => [h.id, h])), [rows]);

  // the grouping holds still while the planner works (a decision must not reshuffle the
  // queue under the pointer): worked out again when new pushes come in, not on every act
  const pushes = rows.length;
  const ai = useMemo<Analysis | null>(() => {
    if (!area || !crowd) return null;
    const list: AiReport[] = rows.map((h) => ({
      id: h.id,
      tag: h.tag,
      place: h.place,
      age: h.age,
      riders: h.confirmations,
      step: STEP_OF[rungOf(h)],
      lat: h.lat,
      lon: h.lon,
      fixedAge: h.status === 'resolved' && h.statusOn ? ageOf(h.statusOn) : undefined,
    }));
    return analyse(list, { days: DAYS, words: 'in the last 30 days' }, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area, !!crowd, pushes]);

  const planning = useMemo(() => {
    const m = new Map<string, string>();
    Object.entries(desk).forEach(([k, v]) => v.planning && k.startsWith('place:') && m.set(k.slice(6), v.planning));
    return m;
  }, [desk]);

  return { ready: !!(area && crowd && ai), area, rows, byId, ai, planning };
}

/** a place's reports, as they stand now */
export const rowsOf = (f: Finding, byId: Map<string, CityRow>) => f.ids.map((id) => byId.get(id)).filter((h): h is CityRow => !!h);

/** where the place stands: sent to planning is being worked on; else the furthest any of
 *  its reports has gone */
export function placeRung(f: Finding, byId: Map<string, CityRow>, planning: Map<string, string>): Rung {
  if (planning.has(f.key)) return 'working';
  const order: Rung[] = ['sent', 'seen', 'backed', 'working', 'fixed'];
  return rowsOf(f, byId).reduce<Rung>((b, h) => {
    const r = rungOf(h);
    return order.indexOf(r) > order.indexOf(b) ? r : b;
  }, 'sent');
}

/** reports pushed in each of the last n days, oldest first */
export function byDay(hs: CityRow[], n = 7): number[] {
  const out = Array.from({ length: n }, () => 0);
  hs.forEach((h) => {
    if (h.age < n) out[n - 1 - h.age] += 1;
  });
  return out;
}

export const riders = (hs: MyHazard[]) => hs.reduce((a, h) => a + h.confirmations, 0);
export const isToday = (d?: string) => !!d && d === today();

/** the city acts on a report, keeping what it had already done: a sample's made-up side
 *  (seen the day after, backed two days on) becomes the city's own, so a reply or a status
 *  never undoes a backing */
export function actOn(h: WithCity, patch: Partial<CityAct>) {
  cityAct(h.id, { seen: h.seenOn, thumbs: h.thumbsOn, ...patch });
}
