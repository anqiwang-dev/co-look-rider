import { useEffect, useMemo, useState } from 'react';
import { cx } from '../lib/util';
import { SHORT, Picto } from './HazardPicker';
import { MEDALS, MedalArt } from './Medals';
import { meRider, reporterOf, reportsBy, ridersOf, thankersOf, useMe, type Rider } from './people';
import { thanksOf, useRiderActs } from './riders';
import { STATUS_WORDS, loadCrowd, useAllHazards, type MyHazard } from './store';

/* riders as people (anqi's call, nov 30): a face made from initials, a pile of faces, the
   list of everyone who saw a report, and a rider's own page. no photos, no routes, no home:
   a username, since when, and the reports they made public by sending them. */

export function Face({ rider, size = 28 }: { rider: Rider; size?: number }) {
  return (
    <span
      className={cx('cl-face', `cl-face--t${rider.tone}`, rider.hidden && 'cl-face--hidden', rider.you && 'cl-face--you')}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      aria-hidden
    >
      {/* a rider who keeps their name off: a plain figure on a neutral disc, not an empty
          ring that reads as a broken picture (dec 13 walk) */}
      {rider.hidden ? (
        <svg className="cl-face__anon" viewBox="0 0 24 24">
          <circle cx="12" cy="9.6" r="3.7" />
          <path d="M5.2 20c1.1-3.7 3.8-5.6 6.8-5.6s5.7 1.9 6.8 5.6" />
        </svg>
      ) : (
        rider.initials
      )}
    </span>
  );
}

/** a few faces, overlapping, as strava shows who gave kudos */
export function FacePile({ riders, max = 4, size = 24 }: { riders: Rider[]; max?: number; size?: number }) {
  return (
    <span className="cl-faces" aria-hidden>
      {riders.slice(0, max).map((r, i) => (
        <span key={r.id + i} className="cl-faces__one" style={{ zIndex: max - i }}>
          <Face rider={r} size={size} />
        </span>
      ))}
    </span>
  );
}

/** "kai.spins and 6 more" */
export function namesLine(riders: Rider[], total: number): string {
  const named = riders.filter((r) => !r.hidden);
  const first = named[0]?.handle || 'a rider';
  const rest = total - 1;
  return rest > 0 ? `${first} and ${rest} more` : first;
}

/* ---------------- everyone who saw a report ---------------- */

export function RidersSheet({ h, withYou, onClose }: { h: MyHazard; withYou?: Rider | null; onClose: () => void }) {
  const [open, setOpen] = useState<Rider | null>(null);
  const list = useMemo(() => {
    const l = ridersOf(h);
    return withYou ? [l[0], withYou, ...l.slice(1)] : l;
  }, [h, withYou]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && (open ? setOpen(null) : onClose());
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (open) return <RiderProfile rider={open} onBack={() => setOpen(null)} />;
  return (
    <div className="cl-sv-sheet cl-sv-sheet--over" role="dialog" aria-label="riders who saw it">
      <div className="cl-sv-sheet__in cl-sv">
        <p className="cl-sv-sheet__top">
          <span className="cl-sv-label">
            {SHORT[h.tag] || h.tag} · {h.place}
          </span>
          <button type="button" className="cl-sv-sheet__close" onClick={onClose}>
            close
          </button>
        </p>
        <section className="cl-sv-panel">
          <p className="subheading cl-sv-h2">
            riders who saw it <span className="cl-sv-label">{list.length}</span>
          </p>
          <div className="cl-pp__list">
            {list.map((r, i) => (
              <button key={r.id + i} type="button" className="cl-pp__row" disabled={r.hidden} onClick={() => setOpen(r)}>
                <Face rider={r} size={36} />
                <span className="cl-pp__text">
                  <span className="ui-strong">{r.you ? `${r.handle} (you)` : r.handle}</span>
                  <span className="cl-sv-label">{i === 0 ? `reported it · ${h.date}` : r.you ? 'saw it too' : 'saw it too'}</span>
                </span>
                {!r.hidden ? <span className="cl-me-go">{r.you ? '' : 'profile'}</span> : null}
              </button>
            ))}
          </div>
          {h.source === 'fixture' && !h.week ? <p className="meta cl-sv-label cl-rd__fine">sample riders, invented names.</p> : null}
        </section>
      </div>
    </div>
  );
}

/* ---------------- one rider's page ---------------- */

export function RiderProfile({ rider, onBack }: { rider: Rider; onBack: () => void }) {
  const all = useAllHazards();
  const acts = useRiderActs();
  const [crowd, setCrowd] = useState<MyHazard[]>([]);
  useEffect(() => {
    let on = true;
    loadCrowd()
      .then((l) => on && setCrowd(l))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);
  const theirs = useMemo(() => reportsBy(rider, [...all.filter((h) => h.sentOn), ...crowd]), [rider, all, crowd]);
  const thanks = theirs.reduce((a, h) => a + thanksOf(h) + (acts.thanks.includes(h.id) ? 1 : 0), 0);
  const riders = theirs.reduce((a, h) => a + h.confirmations, 0);
  const fixed = theirs.filter((h) => h.status === 'resolved').length;
  // the medals a sample rider shows: made the same way every time from their id
  const n = (rider.id.charCodeAt(rider.id.length - 1) % 3) + 1;
  const medals = MEDALS.filter((m) => ['first', 'candy', 'night'].includes(m.id)).slice(0, n);
  return (
    <div className="cl-sv-sheet cl-sv-sheet--over" role="dialog" aria-label={`${rider.handle}, a rider`}>
      <div className="cl-sv-sheet__in cl-sv">
        <p className="cl-sv-sheet__top">
          <button type="button" className="cl-sv-sheet__close" onClick={onBack}>
            back
          </button>
          <span className="cl-sv-label">a rider on co-look</span>
        </p>
        <section className="cl-sv-panel cl-pp__head">
          <Face rider={rider} size={64} />
          <span className="cl-pp__who">
            <span className="heading">{rider.handle}</span>
            <span className="cl-sv-label">
              riding with co-look since {rider.since}
              {rider.sample ? ' · sample rider' : ''}
            </span>
          </span>
        </section>
        <section className="cl-sv-panel">
          <div className="cl-sv-grid">
            <span className="cl-sv-stat">
              <span className="cl-sv-label">reports sent</span>
              <span className="cl-sv-stat__v">{theirs.length}</span>
            </span>
            <span className="cl-sv-stat">
              <span className="cl-sv-label">riders agreed</span>
              <span className="cl-sv-stat__v">{riders}</span>
            </span>
            <span className="cl-sv-stat">
              <span className="cl-sv-label">thanks</span>
              <span className="cl-sv-stat__v cl-sv-stat__v--accent">{thanks}</span>
            </span>
          </div>
          {fixed ? <p className="cl-sv-label cl-rd__say">{fixed === 1 ? 'one of their reports is fixed.' : `${fixed} of their reports are fixed.`}</p> : null}
        </section>
        <section className="cl-sv-panel">
          <p className="subheading cl-sv-h2">medals</p>
          <div className="cl-pp__medals">
            {medals.map((m) => (
              <span key={m.id} className="cl-pp__medal">
                <MedalArt medal={m} size={64} />
                <span className="cl-sv-label">{m.name}</span>
              </span>
            ))}
          </div>
        </section>
        <section className="cl-sv-panel">
          <p className="subheading cl-sv-h2">
            their reports <span className="cl-sv-label">{theirs.length}</span>
          </p>
          <div className="cl-pp__list">
            {theirs.slice(0, 12).map((h) => (
              <span key={h.id} className="cl-pp__row cl-pp__row--report">
                <span className="cl-sv-sheet__picto cl-sv-sheet__picto--theirs">
                  <Picto tag={h.tag} />
                </span>
                <span className="cl-pp__text">
                  <span className="ui-strong">{SHORT[h.tag] || h.tag}</span>
                  <span className="cl-sv-label">
                    {h.place} · {h.date}
                  </span>
                </span>
                <span className="cl-st-pill">{STATUS_WORDS[h.status] || h.status}</span>
              </span>
            ))}
          </div>
          <p className="meta cl-sv-label cl-rd__fine">reports only, as sent to the city: never a route, never where they live.</p>
        </section>
      </div>
    </div>
  );
}

/** the reporter of a report, as a line: face and name */
export function ReporterLine({ h }: { h: MyHazard }) {
  const r = reporterOf(h);
  return (
    <span className="cl-pp__by">
      <Face rider={r} size={20} />
      <span>{r.you ? 'you' : r.handle}</span>
    </span>
  );
}

/* ---------------- who thanked you ---------------- */

export function ThanksSheet({ sent, onClose }: { sent: MyHazard[]; onClose: () => void }) {
  const [open, setOpen] = useState<Rider | null>(null);
  const rows = useMemo(
    () =>
      sent
        .map((h) => ({ h, riders: thankersOf(h, thanksOf(h)) }))
        .filter((x) => x.riders.length)
        .sort((a, b) => b.riders.length - a.riders.length),
    [sent],
  );
  if (open) return <RiderProfile rider={open} onBack={() => setOpen(null)} />;
  return (
    <div className="cl-sv-sheet cl-sv-sheet--over" role="dialog" aria-label="thanks from riders">
      <div className="cl-sv-sheet__in cl-sv">
        <p className="cl-sv-sheet__top">
          <span className="cl-sv-label">thanks from riders</span>
          <button type="button" className="cl-sv-sheet__close" onClick={onClose}>
            close
          </button>
        </p>
        {rows.map(({ h, riders }) => (
          <section key={h.id} className="cl-sv-panel">
            <p className="cl-pp__for">
              <span className="ui-strong">{SHORT[h.tag] || h.tag}</span>
              <span className="cl-sv-label">
                {h.place} · {riders.length} thanks
              </span>
            </p>
            <div className="cl-pp__grid">
              {riders.slice(0, 12).map((r, i) => (
                <button key={r.id + i} type="button" className="cl-pp__chip" onClick={() => setOpen(r)}>
                  <Face rider={r} size={30} />
                  <span>{r.handle}</span>
                </button>
              ))}
              {riders.length > 12 ? <span className="cl-sv-label cl-pp__more">and {riders.length - 12} more</span> : null}
            </div>
          </section>
        ))}
        <p className="meta cl-sv-label cl-pp__fine">sample riders, invented names.</p>
      </div>
    </div>
  );
}

/** you, at the head of your rides */
export function MeFace({ size = 36 }: { size?: number }) {
  const me = useMe();
  return <Face rider={meRider(me)} size={size} />;
}
export function MeName() {
  const me = useMe();
  return <span className="ui-strong">{me.handle}</span>;
}
