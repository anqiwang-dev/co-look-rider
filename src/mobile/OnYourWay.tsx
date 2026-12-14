import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { City, Ride } from '../data/types';
import { cx } from '../lib/util';
import { SHORT } from './HazardPicker';
import { plateToLatLon } from './geo';
import { loadCrowd, type MyHazard } from './store';
import { setCheck, useRiderActs } from './riders';
import { reporterOf } from './people';
import { Face } from './Faces';

/* on your way (anqi's call, nov 30: something to do with other riders beyond the dots),
   after waze's "still there?": after a ride, the reports other riders made on the streets
   you rode, with one tap to say whether each is still there. it keeps the community map
   true without anyone opening it, and it is the moment a rider knows best. */

const NEAR_M = 20;
const SHOW = 3;

export function OnYourWay({ ride, city }: { ride: Ride; city: City }) {
  const navigate = useNavigate();
  const acts = useRiderActs();
  const [crowd, setCrowd] = useState<MyHazard[] | null>(null);
  useEffect(() => {
    let on = true;
    loadCrowd()
      .then((l) => on && setCrowd(l))
      .catch(() => on && setCrowd([]));
    return () => {
      on = false;
    };
  }, []);

  const near = useMemo(() => {
    if (!crowd || !city.geo || ride.route.length < 2) return [];
    const pts = ride.route.filter((_, i) => i % 2 === 0).map(([x, y]) => plateToLatLon(city, x, y));
    const mLon = 111320 * Math.cos((pts[0][0] * Math.PI) / 180);
    const best = new Map<string, MyHazard>();
    crowd.forEach((h) => {
      if (h.lat == null || h.lon == null || h.status === 'resolved') return;
      let d = Infinity;
      for (const [la, lo] of pts) {
        const dd = Math.hypot((h.lat - la) * 110540, (h.lon - lo) * mLon);
        if (dd < d) d = dd;
        if (d < NEAR_M) break;
      }
      if (d >= NEAR_M) return;
      // one per place and kind: the one with the most riders
      const key = `${h.place}|${h.tag}`;
      const had = best.get(key);
      if (!had || h.confirmations > had.confirmations) best.set(key, h);
    });
    return [...best.values()].sort((a, b) => b.confirmations - a.confirmations).slice(0, SHOW);
  }, [crowd, ride, city]);

  if (!near.length) return null;
  return (
    <section className="cl-sv-panel cl-oy">
      <div className="cl-sv-listhead">
        <p className="subheading cl-sv-h2">on your way</p>
        <span className="cl-sv-label">still there?</span>
      </div>
      <div className="cl-oy__list">
        {near.map((h) => {
          const c = acts.check[h.id];
          return (
            <div key={h.id} className="cl-oy__row">
              <button type="button" className="cl-oy__text" onClick={() => navigate(`/m/map?open=${h.id}&from=${encodeURIComponent('/m/rides/' + ride.id)}`)}>
                <Face rider={reporterOf(h)} size={30} />
                <span className="cl-oy__words">
                  <span className="ui-strong">{SHORT[h.tag] || h.tag}</span>
                  <span className="cl-sv-label">
                    {reporterOf(h).handle} · {h.place}
                  </span>
                </span>
              </button>
              <span className="cl-st-pills cl-oy__pills">
                <button type="button" aria-pressed={c === 'there'} className={cx('cl-st-pill', c === 'there' && 'cl-st-pill--on')} onClick={() => setCheck(h.id, 'there')}>
                  still there
                </button>
                <button type="button" aria-pressed={c === 'gone'} className={cx('cl-st-pill', c === 'gone' && 'cl-st-pill--on')} onClick={() => setCheck(h.id, 'gone')}>
                  gone
                </button>
              </span>
            </div>
          );
        })}
      </div>
      <p className="meta cl-sv-label cl-oy__fine">reported by other riders where you rode. sample reports.</p>
    </section>
  );
}
