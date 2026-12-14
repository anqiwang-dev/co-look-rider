import { cx } from '../lib/util';
import type { MyHazard } from './store';
import { checksOf, setCheck, thanksOf, toggleFollow, toggleSeen, toggleThanks, useRiderActs } from './riders';
import { reporterOf, thankersOf } from './people';
import { Face, FacePile } from './Faces';

/* the riders round a report, inside its sheet (anqi's call, nov 30). on another rider's
   report: i saw it too, follow and thanks; "still there?" sits right under the photos you
   compare (dec 13 walk). on yours, once it is with the city: what other riders have done
   with it since. riders by the name and face they chose (people.ts), never a route. the
   counts from other riders are samples on sample rows only: a report of yours that went a
   moment ago has nothing from anyone yet, and says so. */
export function RidersPanel({ h, mine }: { h: MyHazard; mine: boolean }) {
  const acts = useRiderActs();
  const seen = acts.seen.includes(h.id);
  const follow = acts.follow.includes(h.id);
  const thanked = acts.thanks.includes(h.id);
  const thanks = thanksOf(h) + (thanked ? 1 : 0);
  const sample = h.source === 'fixture';

  if (mine) {
    if (!h.sentOn) return null;
    const base = checksOf(h);
    if (!sample)
      return (
        <section className="cl-sv-panel cl-rd">
          <p className="subheading cl-sv-h2">from other riders</p>
          <p className="cl-sv-label cl-rd__say">
            nothing yet. riders who pass it can say thanks, still there or gone now, and it shows here.
          </p>
        </section>
      );
    return (
      <section className="cl-sv-panel cl-rd">
        <p className="subheading cl-sv-h2">from other riders</p>
        <p className="cl-pp__thanked">
          <FacePile riders={thankersOf(h, Math.min(6, thanksOf(h)))} max={6} size={24} />
          <span className="cl-sv-label">{thankersOf(h, 2).map((r) => r.handle).join(', ')} and others said thanks</span>
        </p>
        <div className="cl-sv-grid">
          <span className="cl-sv-stat">
            <span className="cl-sv-label">said thanks</span>
            <span className="cl-sv-stat__v cl-sv-stat__v--accent">{thanksOf(h)}</span>
          </span>
          <span className="cl-sv-stat">
            <span className="cl-sv-label">still there</span>
            <span className="cl-sv-stat__v">{base.there}</span>
          </span>
          <span className="cl-sv-stat">
            <span className="cl-sv-label">gone now</span>
            <span className="cl-sv-stat__v">{base.gone}</span>
          </span>
        </div>
        <p className="meta cl-sv-label cl-rd__fine">this week, from riders who passed it. sample counts.</p>
      </section>
    );
  }

  return (
    <section className="cl-sv-panel cl-rd">
      <div className="cl-rd__two">
        <button type="button" aria-pressed={seen} className={cx('cl-rd__btn', seen && 'cl-rd__btn--on')} onClick={() => toggleSeen(h.id)}>
          {seen ? 'you saw it too' : 'i saw it too'}
        </button>
        <button type="button" aria-pressed={follow} className={cx('cl-rd__btn', follow && 'cl-rd__btn--on')} onClick={() => toggleFollow(h.id)}>
          {follow ? 'following' : 'follow'}
        </button>
      </div>
      <p className="cl-sv-label cl-rd__say">
        {seen ? `you and ${h.confirmations} other ${h.confirmations === 1 ? 'rider' : 'riders'}. more riders, more weight with the city.` : `${h.confirmations} ${h.confirmations === 1 ? 'rider' : 'riders'} saw it.`}
        {follow ? ' you will hear when the city answers.' : ''}
      </p>

      <p className="cl-rd__thanks">
        <Face rider={reporterOf(h)} size={30} />
        <span className="cl-rd__thankstext">
          <span className="ui-strong">{reporterOf(h).hidden ? 'thank the rider who reported it' : `thank ${reporterOf(h).handle} for reporting it`}</span>
          <span className="cl-sv-label">
            {thanks} {thanks === 1 ? 'rider' : 'riders'} said thanks
          </span>
        </span>
        <button type="button" aria-pressed={thanked} className={cx('cl-st-pill', thanked && 'cl-st-pill--on')} onClick={() => toggleThanks(h.id)}>
          {thanked ? 'thanked' : 'say thanks'}
        </button>
      </p>
      {sample ? <p className="meta cl-sv-label cl-rd__fine">other riders&apos; counts are samples.</p> : null}
    </section>
  );
}

/** is it still there? after waze: riders passing keep a report true. under the photos */
export function StillThere({ h }: { h: MyHazard }) {
  const acts = useRiderActs();
  const mineCheck = acts.check[h.id];
  const base = checksOf(h);
  const there = base.there + (mineCheck === 'there' ? 1 : 0);
  const gone = base.gone + (mineCheck === 'gone' ? 1 : 0);
  return (
    <section className="cl-sv-panel cl-rd cl-rd--still">
      <div className="cl-rd__check">
        <span className="ui-strong">still there?</span>
        <span className="cl-st-pills">
          <button type="button" aria-pressed={mineCheck === 'there'} className={cx('cl-st-pill', mineCheck === 'there' && 'cl-st-pill--on')} onClick={() => setCheck(h.id, 'there')}>
            still there
          </button>
          <button type="button" aria-pressed={mineCheck === 'gone'} className={cx('cl-st-pill', mineCheck === 'gone' && 'cl-st-pill--on')} onClick={() => setCheck(h.id, 'gone')}>
            gone now
          </button>
        </span>
      </div>
      <p className="cl-sv-label cl-rd__say">
        this week: <b>{there}</b> said still there, <b>{gone}</b> said gone
        {h.source === 'fixture' ? ' · sample counts' : ''}
      </p>
    </section>
  );
}
