import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { TAGS } from '../data/tags';
import { TextInput } from '../components/TextInput';
import { TextLink } from '../components/TextLink';
import { EmptyLine } from '../components/EmptyLine';
import { cx } from '../lib/util';
import {
  confirmLetter,
  dateValue,
  isMine,
  letterHazards,
  othersPhotos,
  patchHazard,
  photoOf,
  removeHazard,
  shared,
  sharedPhotoOf,
  sendHazards,
  sendTitle,
  shrinkPhoto,
  unsend,
  today,
  useAllHazards,
  useRideIndex,
  useSends,
  type MyHazard,
  type Send,
} from './store';
import { useSize } from '../lib/useSize';
import { Picto, SHORT } from './HazardPicker';
import { AREAS, HazardMap } from './FlatMap';
import { MapCredit } from './PanMap';
import { HazardMark, MARK_HONEST } from './HazardMark';
import { RidersPanel, StillThere } from './RidersPanel';
import { Face, FacePile, RidersSheet, namesLine } from './Faces';
import { meRider, ridersOf, useMe } from './people';
import { cityEvents, dayAfter, type CityEvent, type CityEventKind, type WithCity } from './cityActs';
import { CityGlyph } from './CityGlyph';
import { ago } from './cityRead';
import { useRiderActs } from './riders';
import { PER, STEPS, pointsOf, progressOf } from './points';
import './fix-report.css';

/* the report tab, simpler (dec 14, anqi: "report should be able to push to the city
   dashboard in one tap. no choosing below; the choosing makes it complex. report should be
   a very easy thing"). top to bottom: your counts and your points, the map of everything
   you reported (sent in the blue, new in fluorescent yellow), one filled button that sends
   every new report to the city's dashboard, what the city did (the purple panel), and your
   last three sends. choosing which, the email and adding one by hand are text links under
   the button; a send can be undone, from the city too. the sample week's new rows go with
   the rest and the button says so: the dashboard marks each one sample. */

/** who reads a pushed report: the name the city's dashboard (/city) gives itself */
export const CITY_OFFICE = AREAS[0].city;
/** the same, as one short line (dec 14): who gets it, and where they read it */
export const OFFICE_LINE = `${CITY_OFFICE.replace(' · ', ', ')}, on its co-look dashboard`;

/** acted on: being worked on or fixed (the shared words, dec 13) */
export const ACTED = ['in progress', 'resolved'];

/* ---------------- one track, the same words everywhere (dec 13) ---------------- */

/** where a report is: new, in a letter, then sent · seen · backed · being worked on · fixed */
export type Step = 'new' | 'in a letter' | 'sent' | 'seen' | 'backed' | 'being worked on' | 'fixed' | 'closed, no change';

const PAST_SENT = ['acknowledged', 'in progress', 'resolved', 'closed without action'];
const wasSeen = (h: WithCity) => !!h.sentOn && (!!h.seenOn || PAST_SENT.includes(h.status));
const wasBacked = (h: WithCity) => !!h.sentOn && !!h.thumbsOn;
const isSample = (h: MyHazard) => h.source === 'fixture';

export function stepOf(h: MyHazard): Step {
  const c = h as WithCity;
  if (!h.sentOn) return h.letterOn ? 'in a letter' : 'new';
  if (h.status === 'resolved') return 'fixed';
  if (h.status === 'closed without action') return 'closed, no change';
  if (h.status === 'in progress') return 'being worked on';
  if (wasBacked(c)) return 'backed';
  if (wasSeen(c)) return 'seen';
  return 'sent';
}

/** the step as a row's badge: an emailed report says how it went */
export function stepWord(h: MyHazard): string {
  const s = stepOf(h);
  return s === 'sent' && h.channel === 'email' ? 'sent by email' : s;
}

/** /m/report?show=…: "your sends" filtered to one step (the me tab links here) */
const SHOW: Record<string, { name: string; test: (h: WithCity) => boolean }> = {
  sent: { name: 'sent', test: (h) => !!h.sentOn },
  seen: { name: 'seen', test: wasSeen },
  backed: { name: 'backed', test: wasBacked },
  acted: { name: 'being worked on or fixed', test: (h) => !!h.sentOn && ACTED.includes(h.status) },
};

/** what the city did, in the shared words */
const EVENT_WORD: Record<CityEventKind, string> = {
  seen: 'seen by a planner',
  thumbs: 'a planner backed it',
  working: 'being worked on',
  fixed: 'fixed',
  closed: 'closed, no change',
  note: 'the city wrote back',
};

/** two answers side by side, each a bold text link a thumb can hit */
function Answers({ children }: { children: ReactNode }) {
  return <p className="cl-rp-answers">{children}</p>;
}

/* ---------------- points (points.ts: the me tab's medal wall counts the same) ---------------- */

interface Points extends ReturnType<typeof progressOf> {
  points: number;
  /** how many of them come from the sample week's rows */
  sample: number;
}

/** your points by the shared rule: your reports with the city (sent, by push or by a letter
 *  you said went), the ones it acted on, and your rides off the unit. null until the rides
 *  are counted, so the number never jumps */
function usePoints(sent: MyHazard[]): Points | null {
  const index = useRideIndex();
  if (!index) return null;
  const rides = index.filter((e) => !e.fixture).length;
  const acted = sent.filter((h) => ACTED.includes(h.status));
  const points = pointsOf({ sent: sent.length, acted: acted.length, rides });
  const sample = sent.filter(isSample).length * PER.sent + acted.filter(isSample).length * PER.acted;
  return { points, sample, ...progressOf(points) };
}

/** the bar toward the next medal. after a push it says what the push earned; in the header,
 *  one compact line */
function PointsBar({ p, plus, compact, onMedals }: { p: Points; plus?: number; compact?: boolean; onMedals: () => void }) {
  const before = plus ? progressOf(p.points - plus) : null;
  const won = before && before.earned < p.earned ? STEPS[p.earned - 1].medal : null;
  const toward = p.next
    ? compact
      ? `${p.toGo} to the next medal: ${p.next.medal}`
      : `${p.points} of ${p.next.at} to the next medal: ${p.next.medal}`
    : `all ${p.total} medals`;
  return (
    <div className={cx('cl-rp-pts', compact && 'cl-rp-pts--compact')}>
      <span
        className="cl-rp-pts__bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(p.frac * 100)}
        aria-label={p.next ? `toward ${p.next.medal}` : 'every medal earned'}
      >
        <span className="cl-rp-pts__fill" style={{ width: `${(p.frac * 100).toFixed(1)}%` }} />
      </span>
      {/* compact, the link sits at the end of the bar, so the words keep one line */}
      {compact ? (
        <TextLink className="cl-rp-pts__go" onClick={onMedals}>
          see your medals
        </TextLink>
      ) : null}
      <p className="cl-rp-pts__line">
        {plus ? (
          <>
            <b className="cl-rp-pts__plus">+{plus} points</b> ·{' '}
          </>
        ) : (
          <>
            <b>{p.points}</b> points{p.sample ? `, ${p.sample} from samples` : ''} ·{' '}
          </>
        )}
        {won ? (
          <>
            new medal: <b>{won}</b> ·{' '}
          </>
        ) : null}
        {toward}
      </p>
      {compact ? null : (
        <p className="cl-rp-pts__more">
          <TextLink className="cl-rp-pts__go" onClick={onMedals}>
            see your medals
          </TextLink>
          {p.sample ? <span className="cl-sv-label"> {p.sample} of these points are from samples.</span> : null}
        </p>
      )}
    </div>
  );
}

/* ---------------- the report tab ---------------- */

export function ReportMap() {
  const navigate = useNavigate();
  const [q] = useSearchParams();
  const all = useAllHazards();
  const sends = useSends();
  const [openId, setOpenId] = useState<string | null>(null);
  const [sendId, setSendId] = useState<string | null>(null);
  // choosing which is folded away: the one tap sends every new report (dec 14)
  const [choosing, setChoosing] = useState(false);
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [allSends, setAllSends] = useState(false);
  const [allEvents, setAllEvents] = useState(false);
  const done = useRef<HTMLElement | null>(null);

  const mine = all.filter(isMine);
  const toSend = mine.filter((h) => !h.sentOn && !h.letterOn);
  const inLetter = mine.filter((h) => !h.sentOn && h.letterOn);
  const sent = mine.filter((h) => h.sentOn) as WithCity[];
  const savedId = q.get('saved');
  const saved = savedId ? mine.find((h) => h.id === savedId) : null;
  // the push just made, for its line, its points and its undo
  const sentSend = q.get('sent') ? sends.find((x) => x.id === q.get('sent') && !x.sample) || null : null;
  const undone = Number(q.get('undone')) || 0;
  const show = SHOW[q.get('show') || ''] || null;
  const pts = usePoints(sent);

  const open = all.find((h) => h.id === openId) || null;
  const openSend = sends.find((x) => x.id === sendId) || null;
  const mineSent = useMemo(() => sent.map((h) => h.id), [sent]);
  // what the city did with them (anqi's call, nov 30), one row per report (dec 13 walk)
  const events = useMemo(() => cityEvents(sent), [sent]);
  const byReport = useMemo(() => {
    const m = new Map<string, CityEvent[]>();
    events.forEach((e) => m.set(e.h.id, [...(m.get(e.h.id) || []), e]));
    return [...m.values()].map((list) => {
      const steps = list.filter((e) => e.kind !== 'note');
      return { h: list[0].h, top: steps[0] || list[0], steps, note: list.find((e) => e.kind === 'note') };
    });
  }, [events]);
  const count = (s: Step) => sent.filter((h) => stepOf(h) === s).length;
  const seenN = sent.filter(wasSeen).length;
  const backedN = sent.filter(wasBacked).length;
  const workingN = count('being worked on');
  const fixedN = count('fixed');
  const fresh = useMemo(() => [...toSend, ...inLetter].map((h) => h.id), [toSend, inLetter]);

  const picked = toSend.filter((h) => !leftOut.includes(h.id));
  const n = picked.length;
  const samplesIn = picked.filter(isSample).length;
  const flip = (id: string) => setLeftOut((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));

  /** one tap: straight to the city's dashboard, then the line with its undo and the points */
  const sendNow = (ids: string[]) => {
    if (!ids.length) return;
    const s = sendHazards(ids, 'dashboard');
    setOpenId(null);
    navigate(`/m/report?sent=${s.id}`, { replace: true });
  };
  /** the email is the other way: a letter from the rider's own mail app, checked first */
  const email = (ids: string[]) => ids.length && navigate(`/m/report?send=email&ids=${ids.join(',')}`);
  const medals = () => navigate('/m/me#medals');

  // after a push the page opens at the top; its line and its points are kept in view
  useEffect(() => {
    if (sentSend && done.current) done.current.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!sentSend]);

  const letters = sends.filter((x) => x.pending && !x.sample);
  const shown = show ? sent.filter(show.test) : [];
  const lastSends = allSends ? sends : sends.slice(0, 3);
  const many = (k: number, one: string, more: string) => (k === 1 ? one : `${k} ${more}`);

  return (
    <div className="cl-sv cl-sv--report">
      <section className="cl-sv-panel cl-sv-head cl-rp-head">
        <h1 className="heading cl-sv-title">your reports</h1>
        <p className="cl-sv-label cl-sv-sub">
          <b className="cl-rp-n">{toSend.length}</b> new
          {inLetter.length ? (
            <>
              {' '}
              · <b className="cl-rp-n">{inLetter.length}</b> in a letter
            </>
          ) : null}{' '}
          · <b className="cl-rp-n">{sent.length}</b> sent to the city
          {seenN ? (
            <>
              {' '}
              · <b className="cl-rp-n">{seenN}</b> seen
            </>
          ) : null}
          {backedN ? (
            <>
              {' '}
              · <b className="cl-rp-n">{backedN}</b> backed
            </>
          ) : null}
          {workingN ? (
            <>
              {' '}
              · <b className="cl-rp-n">{workingN}</b> being worked on
            </>
          ) : null}
          {fixedN ? (
            <>
              {' '}
              · <b className="cl-rp-n">{fixedN}</b> fixed
            </>
          ) : null}
        </p>
        {/* the points, compact; right after a push they show in full under its line instead */}
        {pts && !sentSend ? <PointsBar p={pts} compact onMedals={medals} /> : null}
      </section>

      {/* ?show=seen and the like (the me tab's links): your sends at that step, first */}
      {show ? (
        <section className="cl-sv-panel cl-rp-show">
          <div className="cl-sv-listhead">
            <p className="subheading cl-sv-h2">
              your sends, {show.name} <span className="cl-sv-label">{shown.length}</span>
            </p>
            <TextLink onClick={() => navigate('/m/report')}>show all</TextLink>
          </div>
          {shown.length ? (
            <div className="cl-sv-list cl-sv-list--gap">
              {shown.map((h) => (
                <HazardRow key={h.id} h={h} onOpen={() => setOpenId(h.id)} />
              ))}
            </div>
          ) : (
            <p className="cl-sv-label">none of your reports is {show.name} yet.</p>
          )}
        </section>
      ) : null}

      {/* a letter is not sent until the rider says so (dec 13 walk): asked first, on return */}
      {letters.length ? (
        <section className="cl-sv-panel cl-rp-letters">
          {letters.map((x) => (
            <div key={x.id} className="cl-rp-letter">
              <p className="cl-sv-label cl-rp-letter__q">
                <b className="cl-rp-n">a letter from {x.date}</b>, {x.ids.length === 1 ? 'one report' : `${x.ids.length} reports`}, opened in your mail app. did you send it?
              </p>
              <Answers>
                <button type="button" className="cl-rp-answer" onClick={() => confirmLetter(x.id, true)}>
                  yes, it&apos;s sent
                </button>
                <button type="button" className="cl-rp-answer" onClick={() => confirmLetter(x.id, false)}>
                  no, not sent
                </button>
              </Answers>
            </div>
          ))}
        </section>
      ) : null}

      {/* everything you reported, on one map: sent in the blue, new in yellow */}
      <section className="cl-sv-mapblock cl-rp-board">
        <HazardMap hazards={mine} mine={mineSent} fresh={fresh} selected={openId || savedId} onSelect={setOpenId} height="36vh" />
        <p className="cl-sv-key">
          <span className="cl-sv-key__i">
            <span className="cl-sv-key__dot cl-sv-key__dot--new" aria-hidden /> new
          </span>
          <span className="cl-sv-key__i">
            <span className="cl-sv-key__dot cl-sv-key__dot--mine" aria-hidden /> sent to the city
          </span>
        </p>
      </section>

      {/* one tap to the city (dec 14): every new report, straight to its dashboard */}
      <section className="cl-sv-panel cl-rp-one" ref={done}>
        {sentSend ? (
          <>
            <p className="cl-rp-sent" aria-live="polite">
              <b>sent {sentSend.ids.length} to the city&apos;s dashboard</b> · <TextLink
                onClick={() => {
                  unsend(sentSend.id);
                  navigate(`/m/report?undone=${sentSend.ids.length}`, { replace: true });
                }}
              >
                undo
              </TextLink>
            </p>
            <p className="cl-sv-label cl-rp-to">to {OFFICE_LINE}</p>
            {pts ? <PointsBar p={pts} plus={sentSend.ids.length * PER.sent} onMedals={medals} /> : null}
            {toSend.length ? (
              <p className="cl-sv-label cl-rp-fine">
                {many(toSend.length, 'one more is', 'more are')} new.{' '}
                <TextLink onClick={() => sendNow(toSend.map((h) => h.id))}>send {toSend.length === 1 ? 'it' : `all ${toSend.length}`} too</TextLink>
              </p>
            ) : null}
          </>
        ) : (
          <>
            {undone ? (
              <p className="cl-sv-saved cl-rp-done">taken back from the city: {undone === 1 ? 'it is' : `the ${undone} are`} new again.</p>
            ) : saved && !saved.sentOn && !saved.letterOn ? (
              <p className="cl-sv-saved cl-rp-done">
                {Number(q.get('n')) > 1
                  ? `added ${q.get('n')} new reports. they are yellow on the map.`
                  : `added: ${SHORT[saved.tag] || saved.tag}, ${saved.place}. it is yellow on the map.`}
              </p>
            ) : null}
            {toSend.length ? (
              <>
                <button type="button" className="cl-sv-cta cl-rp-go" disabled={!n} onClick={() => sendNow(picked.map((h) => h.id))}>
                  {!n ? 'none chosen' : n === toSend.length ? `send ${n === 1 ? 'it' : `all ${n}`} to the city` : `send ${n} of ${toSend.length} to the city`}
                </button>
                <p className="cl-sv-label cl-rp-to">to {OFFICE_LINE}</p>
                <p className="cl-sv-label cl-rp-fine">
                  {samplesIn ? `including ${many(samplesIn, 'one sample report', 'sample reports')}, marked sample there. ` : ''}you can undo it.
                </p>
              </>
            ) : (
              <p className="cl-sv-label cl-rp-fine">
                nothing new to send{inLetter.length ? `; ${many(inLetter.length, 'one is', 'are')} in a letter` : ''}. report from a ride, or add one by hand.
              </p>
            )}
            <p className="cl-rp-links">
              {toSend.length ? (
                <TextLink aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
                  {choosing ? 'done choosing' : 'choose which'}
                </TextLink>
              ) : (
                <TextLink onClick={() => navigate('/m/rides')}>
                  your rides
                </TextLink>
              )}
              {n ? (
                <TextLink onClick={() => email(picked.map((h) => h.id))}>
                  write an email
                </TextLink>
              ) : null}
              <TextLink onClick={() => navigate('/m/report?manual=1')}>
                add one by hand
              </TextLink>
            </p>
            {choosing && toSend.length ? (
              <div className="cl-sv-list cl-sv-list--gap cl-rp-choose">
                {toSend.map((h) => (
                  <HazardRow key={h.id} h={h} chosen={!leftOut.includes(h.id)} onChoose={() => flip(h.id)} onOpen={() => setOpenId(h.id)} />
                ))}
              </div>
            ) : null}
          </>
        )}
      </section>

      {/* the city's side, newest first, one row per report: what a planner did with it */}
      {byReport.length ? (
        <section className="cl-sv-panel cl-cf">
          <div className="cl-sv-listhead">
            <p className="subheading cl-sv-h2">from the city</p>
            {byReport.length > 3 ? (
              <TextLink quiet onClick={() => setAllEvents(!allEvents)}>
                {allEvents ? 'fewer' : `all ${byReport.length}`}
              </TextLink>
            ) : null}
          </div>
          <div className="cl-cf__list">
            {(allEvents ? byReport : byReport.slice(0, 3)).map(({ h, top, steps, note }) => (
              <button key={h.id} type="button" className="cl-cf__row" onClick={() => setOpenId(h.id)}>
                <span className={cx('cl-cf__mark', `cl-cf__mark--${top.kind}`)}>
                  <CityGlyph kind={top.kind} size={16} />
                </span>
                <span className="cl-cf__text">
                  <span className="ui-strong">{EVENT_WORD[top.kind]}</span>
                  <span className="cl-sv-label">
                    {SHORT[h.tag] || h.tag}, {h.place} · {ago(top.date)}
                    {h.citySample ? ' · sample' : ''}
                  </span>
                  {steps.length > 1 ? (
                    <span className="cl-sv-label cl-cf__steps">
                      {steps
                        .slice(1)
                        .reverse()
                        .map((e) => `${e.kind === 'thumbs' ? 'backed' : e.kind === 'seen' ? 'seen' : EVENT_WORD[e.kind]} ${e.date}`)
                        .join(' · ')}
                    </span>
                  ) : null}
                  {note && h.cityNote ? <span className="small cl-cf__said">the city wrote: {h.cityNote}</span> : null}
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* your sends, compact: the last three, the rest a tap away */}
      {show || !sends.length ? null : (
        <section className="cl-sv-panel cl-rp-sends">
          <div className="cl-sv-listhead">
            <p className="subheading cl-sv-h2">
              your sends <span className="cl-sv-label">{sends.length}</span>
            </p>
            {sends.length > 3 ? (
              <TextLink onClick={() => setAllSends(!allSends)}>
                {allSends ? 'fewer' : `see all ${sends.length}`}
              </TextLink>
            ) : null}
          </div>
          {lastSends.map((x) => {
            const t = sendTitle(x, all);
            return (
              <button key={x.id} type="button" className="cl-sv-send" onClick={() => setSendId(x.id)}>
                <SendGlyph channel={x.channel} />
                <span className="cl-sv-send__text">
                  <span className="cl-sv-send__title">{t.title}</span>
                  <SendCity send={x} all={all as WithCity[]} />
                </span>
                <span className="cl-sv-label cl-sv-send__date">
                  {x.date}
                  {x.sample ? <br /> : null}
                  {x.sample ? 'sample' : null}
                </span>
              </button>
            );
          })}
        </section>
      )}
      <section className="cl-sv-panel cl-rp-foot">
        <MapCredit />
      </section>

      {open ? <HazardSheet h={open} onPush={() => sendNow([open.id])} onEmail={() => email([open.id])} onCity={() => navigate('/m/city')} onClose={() => setOpenId(null)} /> : null}
      {openSend ? (
        <SendSheet
          send={openSend}
          all={all}
          onOpen={(id) => {
            setSendId(null);
            setOpenId(id);
          }}
          onCity={() => navigate('/m/city')}
          onClose={() => setSendId(null)}
        />
      ) : null}
    </div>
  );
}

/** under a send: where its reports are, in the shared words */
function SendCity({ send, all }: { send: Send; all: WithCity[] }) {
  const hs = send.ids.map((id) => all.find((h) => h.id === id)).filter(Boolean) as WithCity[];
  if (send.channel === 'email') return <span className="cl-sv-label cl-cf__send">{send.pending ? 'in a letter: did you send it?' : 'sent by email. the office answers you there.'}</span>;
  const seen = hs.filter(wasSeen).length;
  const backed = hs.filter(wasBacked).length;
  const working = hs.filter((h) => h.status === 'in progress').length;
  const fixed = hs.filter((h) => h.status === 'resolved').length;
  if (!seen) return <span className="cl-sv-label cl-cf__send">sent, not seen yet</span>;
  const all1 = (k: number) => (k === hs.length && hs.length > 1 ? 'all' : String(k));
  return (
    <span className="cl-sv-label cl-cf__send">
      <CityGlyph kind="seen" size={13} /> {all1(seen)} seen
      {backed ? (
        <>
          <CityGlyph kind="thumbs" size={13} /> {all1(backed)} backed
        </>
      ) : null}
      {working ? (
        <>
          <CityGlyph kind="working" size={13} /> {working} being worked on
        </>
      ) : null}
      {fixed ? (
        <>
          <CityGlyph kind="fixed" size={13} /> {fixed} fixed
        </>
      ) : null}
    </span>
  );
}

/** the two ways a send went, drawn: a letter, or a push up to the city's screen */
function SendGlyph({ channel }: { channel: 'dashboard' | 'email' }) {
  return (
    <span
      className={cx('cl-sv-send__icon', channel === 'email' && 'cl-sv-send__icon--letter')}
      aria-label={channel === 'email' ? 'a letter' : 'sent to the city'}
    >
      <svg viewBox="0 0 24 24" aria-hidden>
        {channel === 'email' ? (
          <path d="M3.5 6.5 H20.5 V17.5 H3.5 Z M3.5 6.5 L12 13 L20.5 6.5" />
        ) : (
          <path d="M4 15.5 V19.5 H20 V15.5 M12 15 V4.5 M7.5 9 L12 4.5 L16.5 9" />
        )}
      </svg>
    </span>
  );
}

/** what you have sent, climbing: the reports with the city, day by day */
export function Climb({ sends: every, all }: { sends: Send[]; all: MyHazard[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  // a letter counts once the rider says it went
  const sends = every.filter((x) => !x.pending);
  const { w } = useSize(wrap);
  const t1 = dateValue(today());
  const days = sends.map((x) => dateValue(x.date)).filter(Boolean);
  if (!days.length) return <div ref={wrap} />;
  const t0 = Math.min(...days, t1 - 6) - 1;
  const span = Math.max(1, t1 - t0);
  const per = new Map<number, number>();
  sends.forEach((x) => per.set(dateValue(x.date), (per.get(dateValue(x.date)) || 0) + x.ids.filter((id) => all.some((h) => h.id === id)).length));
  const steps: { t: number; n: number; add: number }[] = [];
  let n = 0;
  for (let t = t0; t <= t1; t++) {
    const add = per.get(t) || 0;
    n += add;
    steps.push({ t, n, add });
  }
  const H = 74;
  const top = Math.max(4, n);
  const X = (t: number) => ((t - t0) / span) * (w - 28);
  const Y = (v: number) => 8 + (H - 16) * (1 - v / top);
  let d = `M${X(t0)} ${Y(0)}`;
  steps.forEach((s, i) => {
    if (i) d += `H${X(s.t)}`;
    d += `V${Y(s.n)}`;
  });
  d += `H${X(t1)}`;
  const area = `${d}V${Y(0)}H${X(t0)}Z`;
  const label = (t: number) => {
    const dd = new Date(t * 86400000);
    return `${['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'][dd.getMonth()]} ${dd.getDate()}`;
  };
  return (
    <div className="cl-sv-climb" ref={wrap}>
      <p className="cl-sv-label cl-sv-climb__title">sent so far</p>
      {w ? (
        <svg width={w} height={H + 14} viewBox={`0 0 ${w} ${H + 14}`} role="img" aria-label={`${n} reports sent so far`}>
          <line x1={0} x2={w - 28} y1={Y(0)} y2={Y(0)} className="cl-sv-chart__base" />
          <path d={area} className="cl-sv-chart__area" />
          <path d={d} className="cl-sv-climb__line" />
          {steps
            .filter((s) => s.add)
            .map((s) => (
              <g key={s.t}>
                <circle cx={X(s.t)} cy={Y(s.n)} r={3.5} className="cl-sv-climb__dot" />
                <text x={X(s.t)} y={Y(s.n) - 7} textAnchor="middle" className="cl-sv-chart__scale">
                  +{s.add}
                </text>
              </g>
            ))}
          <text x={w - 24} y={Y(n) + 4} className="cl-sv-climb__n">
            {n}
          </text>
          <text x={0} y={H + 12} className="cl-sv-chart__scale">
            {label(t0)}
          </text>
          <text x={w - 28} y={H + 12} textAnchor="end" className="cl-sv-chart__scale">
            today
          </text>
        </svg>
      ) : null}
    </div>
  );
}

/** one send, opened again: the letter as it went, or the push and where it stands */
function SendSheet({
  send,
  all,
  onOpen,
  onCity,
  onClose,
}: {
  send: Send;
  all: MyHazard[];
  onOpen: (id: string) => void;
  onCity: () => void;
  onClose: () => void;
}) {
  const hs = send.ids.map((id) => all.find((h) => h.id === id)).filter(Boolean) as MyHazard[];
  const t = sendTitle(send, all);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="cl-sv-sheet" role="dialog" aria-label={t.title}>
      <div className="cl-sv-sheet__in cl-sv">
        <p className="cl-sv-sheet__top">
          <span className="cl-sv-label">
            {send.date} · {send.channel === 'email' ? (send.pending ? 'in a letter' : 'a letter you sent') : `sent to ${CITY_OFFICE}`}
            {send.sample ? ' · sample' : ''}
          </span>
          <button type="button" className="cl-sv-sheet__close" onClick={onClose}>
            close
          </button>
        </p>
        <section className="cl-sv-panel">
          <p className="cl-sv-who">
            <SendGlyph channel={send.channel} />
            <span className="cl-sv-who__text">
              <span className="heading">{t.title}</span>
              <span className="cl-sv-label">{t.line}</span>
            </span>
          </p>
          {send.pending ? (
            <>
              <p className="cl-sv-label">it opened in your mail app. did you send it?</p>
              <Answers>
                <button type="button" className="cl-rp-answer" onClick={() => confirmLetter(send.id, true)}>
                  yes, it&apos;s sent
                </button>
                <button
                  type="button"
                  className="cl-rp-answer"
                  onClick={() => {
                    confirmLetter(send.id, false);
                    onClose();
                  }}
                >
                  no, not sent
                </button>
              </Answers>
            </>
          ) : null}
        </section>
        {send.channel === 'email' ? (
          <section className="cl-sv-panel">
            <Letter picked={hs} note={send.note || ''} date={send.date} />
          </section>
        ) : null}
        <section className="cl-sv-panel">
          <p className="subheading cl-sv-h2">where they are now</p>
          <div className="cl-sv-list cl-sv-list--gap">
            {hs.map((h) => (
              <HazardRow key={h.id} h={h} onOpen={() => onOpen(h.id)} />
            ))}
          </div>
          {send.note ? <p className="cl-sv-sheet__read">you added: {send.note}</p> : null}
          {send.channel === 'dashboard' ? (
            <p className="cl-sv-links">
              <TextLink onClick={onCity}>see them on the city&apos;s dashboard</TextLink>
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, accent, big, wrap }: { label: string; value: number | string; accent?: boolean; big?: boolean; wrap?: boolean }) {
  return (
    <span className="cl-sv-stat">
      <span className="cl-sv-label">{label}</span>
      <span className={cx('cl-sv-stat__v', accent && 'cl-sv-stat__v--accent', big && 'cl-sv-stat__v--big', wrap && 'cl-sv-stat__v--wrap')}>{value}</span>
    </span>
  );
}

/** one of your reports: its kind as a small drawing (dec 14, anqi: the row icons were too
 *  big), then what and where, and how many riders saw it. the photo opens with the report */
export function HazardRow({ h, chosen, onOpen, onChoose }: { h: MyHazard; chosen?: boolean; onOpen?: () => void; onChoose?: () => void }) {
  const ph = isMine(h) ? photoOf(h) : sharedPhotoOf(h);
  const step = stepOf(h);
  const body = (
    <>
      <span className={cx('cl-rp-kind', h.sentOn && 'cl-rp-kind--sent', !isMine(h) && 'cl-rp-kind--theirs', isMine(h) && !h.sentOn && 'cl-rp-kind--new')}>
        <Picto tag={h.tag} />
      </span>
      <span className="cl-sv-row__body">
        <span className="cl-sv-row__read">{SHORT[h.tag] || h.tag}</span>
        <span className="cl-sv-label">
          {step !== 'new' ? <span className="cl-sv-badge">{stepWord(h)}</span> : null}
          {h.place} · {h.date}
          {h.source === 'fixture' ? ' · sample' : ''}
          {ph.none ? ' · no photo' : ''}
        </span>
      </span>
      <span className="cl-sv-row__fig">
        <span className="cl-sv-row__n">{h.confirmations}</span>
        <span className="cl-sv-label">{h.confirmations === 1 ? 'rider' : 'riders'}</span>
      </span>
    </>
  );
  return (
    <div className={cx('cl-sv-hz', 'cl-rp-row', chosen && 'cl-sv-hz--chosen', onChoose && 'cl-sv-hz--choose')}>
      {onChoose ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={!!chosen}
          className={cx('cl-sv-hz__box', chosen && 'cl-sv-hz__box--on')}
          onClick={onChoose}
          aria-label={`${chosen ? 'going to the city' : 'left out'}: ${SHORT[h.tag] || h.tag}, ${h.place}`}
        >
          {chosen ? (
            <svg viewBox="0 0 16 16" aria-hidden>
              <path d="M3 8.5 L6.5 12 L13 4.5" />
            </svg>
          ) : null}
        </button>
      ) : null}
      {onOpen ? (
        <button type="button" className="cl-sv-hz__open" onClick={onOpen} aria-label={`see ${SHORT[h.tag] || h.tag} at ${h.place}`}>
          {body}
        </button>
      ) : (
        <span className="cl-sv-hz__open">{body}</span>
      )}
    </div>
  );
}

const hashOf = (s: string) => {
  let x = 0;
  for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) >>> 0;
  return x;
};

/** the kinds, as bold text links in a row (the sheet's "change kind") */
function KindLinks({ value, onPick }: { value: string; onPick: (t: string) => void }) {
  return (
    <div className="cl-rb-kinds__list" role="radiogroup" aria-label="what kind of hazard">
      {TAGS.map((t) => (
        <button key={t} type="button" role="radio" aria-checked={value === t} className={cx('cl-rb-kinds__k', value === t && 'cl-rb-kinds__k--on')} onClick={() => onPick(t)}>
          {SHORT[t] || t}
        </button>
      ))}
    </div>
  );
}

/** a photo of your own, for a report placed by hand: chosen from the phone, kept in this browser */
function AddPhoto({ h, label }: { h: MyHazard; label: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  return (
    <span className="cl-sv-addphoto">
      <label className="cl-link cl-sv-addphoto__label">
        {busy ? 'adding the photo' : label}
        <input
          type="file"
          accept="image/*"
          className="cl-sv-addphoto__input"
          onChange={(ev) => {
            const f = ev.target.files?.[0];
            ev.target.value = '';
            if (!f) return;
            setBusy(true);
            setErr(false);
            shrinkPhoto(f)
              .then((src) => patchHazard(h.id, { photo: src }))
              .catch(() => setErr(true))
              .finally(() => setBusy(false));
          }}
        />
      </label>
      {err ? <span className="cl-sv-label"> that file is not a photo.</span> : null}
    </span>
  );
}

/** what you see when you tap a pin's drawing: the street it was, and everything known */
export function HazardSheet({
  h,
  onPush,
  onEmail,
  onCity,
  onClose,
}: {
  h: MyHazard;
  /** kept for callers that still pass them; the sheet no longer chooses */
  chosen?: boolean;
  onChoose?: () => void;
  onPush: () => void;
  onEmail: () => void;
  onCity: () => void;
  onClose: () => void;
}) {
  const mine = isMine(h);
  const c = h as WithCity;
  // yours: as you took it, with the copy the city gets a tap away; anyone else's: only the
  // shared copy, faces and plates blurred
  const [asSent, setAsSent] = useState(!mine);
  const own = photoOf(h);
  const ph = asSent ? sharedPhotoOf(h) : own;
  const others = othersPhotos(h).map(shared);
  const acts = useRiderActs();
  const me = useMe();
  const sends = useSends();
  const [ridersOpen, setRidersOpen] = useState(false);
  const saw = acts.seen.includes(h.id);
  const faces = useMemo(() => (saw ? [ridersOf(h)[0], meRider(me), ...ridersOf(h).slice(1)] : ridersOf(h)), [h, saw, me]);
  // a comparison photo opens large where it is (dec 13 walk), not in the photo at the top
  const [zoom, setZoom] = useState<number | null>(null);
  const [kinds, setKinds] = useState(false);
  // remove waits for the sheet to close, so "undo" can take it back
  const [removed, setRemoved] = useState(false);
  const removing = useRef(false);
  removing.current = removed;
  useEffect(
    () => () => {
      if (removing.current) removeHazard(h.id);
    },
    [h.id],
  );
  const close = () => {
    if (removing.current) {
      removing.current = false;
      removeHazard(h.id);
    }
    onClose();
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const editable = mine && !h.sentOn && !h.letterOn;
  const handPhoto = !!h.photo;
  const letter = h.letterOn && !h.sentOn ? sends.find((x) => x.pending && x.ids.includes(h.id)) : null;
  const kind = SHORT[h.tag] || h.tag;

  // the riders' photos to compare: yours (when there is one) and the others'
  const rs = ridersOf(h);
  const cells = [
    ...(own.none ? [] : [{ src: ph.src, r: rs[0], date: h.date, first: true }]),
    ...others.map((src, i) => ({ src, r: rs[i + 1], date: dayAfter(h.date, hashOf(h.id + '/' + i) % 4), first: false })),
  ];

  // the track at the city: sent · seen · backed · being worked on · fixed
  const track = [
    { k: 'sent', done: !!h.sentOn, text: h.sentOn ? `sent ${h.sentOn}` : 'sent' },
    { k: 'seen', done: wasSeen(c), text: c.seenOn ? `seen ${c.seenOn}` : 'seen' },
    { k: 'backed', done: wasBacked(c), text: c.thumbsOn ? `a planner backed it ${c.thumbsOn}` : 'backed' },
    { k: 'working', done: h.status === 'in progress' || h.status === 'resolved', text: 'being worked on' },
    h.status === 'closed without action' ? { k: 'closed', done: true, text: 'closed, no change' } : { k: 'fixed', done: h.status === 'resolved', text: 'fixed' },
  ];
  const lastDone = track.map((s) => s.done).lastIndexOf(true);

  const top = (
    <p className="cl-sv-sheet__top">
      <span className="cl-sv-label">
        {mine ? (h.sentOn ? 'your report, with the city' : h.letterOn ? 'your report, in a letter' : 'your report, to send') : 'another rider’s report'}
      </span>
      <button type="button" className="cl-sv-sheet__close" onClick={close}>
        close
      </button>
    </p>
  );

  if (removed)
    return (
      <div className="cl-sv-sheet" role="dialog" aria-label={`${kind} at ${h.place}, removed`}>
        <div className="cl-sv-sheet__in cl-sv">
          {top}
          <section className="cl-sv-panel">
            <p className="cl-sv-saved cl-rp-done" aria-live="polite">
              removed: {kind}, {h.place}.{' '}
              <TextLink onClick={() => setRemoved(false)}>undo</TextLink>
            </p>
            <p className="cl-sv-label">it leaves your reports when you close this.</p>
          </section>
        </div>
      </div>
    );

  return (
    <div className="cl-sv-sheet" role="dialog" aria-label={`${kind} at ${h.place}`}>
      <div className="cl-sv-sheet__in cl-sv">
        {top}
        {own.none ? (
          <div className="cl-sv-sheet__nophoto">
            <span className="ui-strong">no photo</span>
            <span className="cl-sv-label">
              {h.source === 'phone' ? 'you placed it by hand, so there is no frame from the unit.' : h.source === 'fixture' ? 'no photo from here yet. a photo only shows where a unit took it.' : 'there is no frame from the unit for this moment.'}
            </span>
            {editable ? <AddPhoto h={h} label="add a photo" /> : null}
          </div>
        ) : (
          <>
            <div className="cl-sv-sheet__photo">
              <img src={ph.src} alt={`the street at ${h.place}`} />
              {handPhoto ? null : <HazardMark tag={h.tag} />}
            </div>
            <p className="meta cl-sv-sheet__note cl-sv-sheet__note--row">
              <span>
                {handPhoto
                  ? 'your photo. the city sees it as you took it, so leave out faces and plates.'
                  : `${ph.sample ? (ph.near != null ? `${ph.line}. the unit's own photo, ${ph.near} m from this report, ${ph.on}` : `${kind}, sample photo`) : mine ? 'the frame from your ride' : 'their frame'} · ${MARK_HONEST}${asSent ? ' · faces and plates blurred' : ''}`}
              </span>
              {mine && !handPhoto ? (
                <button type="button" className={cx('cl-st-pill', asSent && 'cl-st-pill--on')} aria-pressed={asSent} onClick={() => setAsSent(!asSent)}>
                  as the city sees it
                </button>
              ) : null}
              {editable && handPhoto ? <AddPhoto h={h} label="change the photo" /> : null}
            </p>
          </>
        )}

        <section className="cl-sv-panel">
          <p className="cl-sv-who">
            <span className={cx('cl-sv-sheet__picto', !mine && 'cl-sv-sheet__picto--theirs')}>
              <Picto tag={h.tag} />
            </span>
            <span className="cl-sv-who__text">
              <span className="heading">{kind}</span>
              <span className="cl-sv-label">
                {h.place} · {h.date}
                {h.source === 'fixture' ? ' · sample' : ''}
              </span>
            </span>
          </p>
          {editable ? (
            <p className="cl-sv-sheet__edit">
              <TextLink onClick={() => setKinds(!kinds)}>{kinds ? 'keep this kind' : 'change kind'}</TextLink>
              <TextLink onClick={() => setRemoved(true)}>remove</TextLink>
            </p>
          ) : null}
          {editable && kinds ? (
            <KindLinks
              value={h.tag}
              onPick={(t) => {
                patchHazard(h.id, { tag: t });
                setKinds(false);
              }}
            />
          ) : null}
          <div className="cl-sv-grid cl-sv-grid--two">
            <Stat label="riders saw it" value={h.confirmations + (acts.seen.includes(h.id) ? 1 : 0)} accent={mine} />
            <Stat label="at the city" value={h.sentOn ? stepWord(h) : h.letterOn ? 'in a letter' : 'not sent yet'} wrap />
          </div>
          {/* the rider's answer, when they gave one: never a "no" nobody said */}
          {h.crash === true ? <p className="cl-sv-sheet__read">a crash happened here, the rider said.</p> : null}
          {h.crash === false ? <p className="cl-sv-label">no crash here, the rider said.</p> : null}
          {/* who saw it: the faces, then everyone a tap away */}
          <button type="button" className="cl-pp__seen" onClick={() => setRidersOpen(true)}>
            <FacePile riders={faces} max={5} size={26} />
            <span className="cl-pp__seentext">
              <span className="ui-strong">{mine ? (faces.length > 1 ? `you and ${faces.length - 1} more saw it` : 'you reported it') : namesLine(faces, faces.length)}</span>
              <span className="cl-sv-label">{mine ? 'riders who saw it' : 'reported it, and the riders who saw it too'}</span>
            </span>
            <span className="cl-me-go">all {faces.length}</span>
          </button>
          {h.reading ? <p className="cl-sv-sheet__read">the unit read: {h.reading}</p> : null}
          {h.who ? <p className="cl-sv-label">who: {h.who}</p> : null}
          {h.note ? <p className="cl-sv-sheet__read">{h.note}</p> : null}
        </section>

        <RidersPanel h={h} mine={mine} />

        {cells.length > 1 ? (
          <section className="cl-sv-panel">
            <p className="subheading cl-sv-h2">
              compare what each rider saw <span className="cl-sv-label">{cells.length} photos</span>
            </p>
            {/* dec 13 (anqi): who reported it and their photos, side by side, to compare */}
            <div className="cl-cmp">
              {cells.map(({ src, r, date, first }, i) => (
                <div key={src + i} className={cx('cl-cmp__cell', zoom === i && 'cl-cmp__cell--big')}>
                  <button
                    type="button"
                    className="cl-cmp__photo"
                    onClick={() => setZoom(zoom === i ? null : i)}
                    aria-pressed={zoom === i}
                    aria-label={`${r ? (r.you ? 'your' : `${r.handle}’s`) : 'a rider’s'} photo: ${zoom === i ? 'make it small again' : 'show it large'}`}
                  >
                    <img src={src} alt="" loading="lazy" />
                    <HazardMark tag={h.tag} />
                  </button>
                  {r ? (
                    <span className="cl-cmp__who">
                      <Face rider={r} size={20} />
                      <span className="cl-cmp__whotext">
                        <span className="cl-cmp__name">{r.you ? 'you' : r.handle}</span>
                        <span className="cl-sv-label">
                          {first ? 'reported it' : 'saw it'} · {date}
                        </span>
                      </span>
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
            <p className="meta cl-sv-label">
              tap a photo to see it large. the other riders and their photos are samples, faces and plates blurred; riders&apos; own frames show only with their consent.
            </p>
          </section>
        ) : null}

        {/* still there? right under the photos you compare */}
        {!mine ? <StillThere h={h} /> : null}

        {mine && h.channel === 'email' && (h.letterOn || h.sentOn) ? (
          <section className="cl-sv-panel">
            <p className="subheading cl-sv-h2">by email</p>
            <ol className="cl-sv-track">
              <li className={cx('cl-sv-track__s cl-sv-track__s--done', !h.sentOn && 'cl-sv-track__s--on')}>
                <span className="cl-sv-track__dot" aria-hidden />
                <span>in a letter {h.letterOn || h.sentOn}</span>
              </li>
              <li className={cx('cl-sv-track__s', h.sentOn && 'cl-sv-track__s--done cl-sv-track__s--on')}>
                <span className="cl-sv-track__dot" aria-hidden />
                <span>{h.sentOn ? `sent by email ${h.sentOn}` : 'sent by email'}</span>
              </li>
            </ol>
            {letter ? (
              <>
                <p className="cl-sv-label cl-rp-letter__q">it opened in your mail app. did you send it?</p>
                <Answers>
                  <button type="button" className="cl-rp-answer" onClick={() => confirmLetter(letter.id, true)}>
                    yes, it&apos;s sent
                  </button>
                  <button type="button" className="cl-rp-answer" onClick={() => confirmLetter(letter.id, false)}>
                    no, not sent
                  </button>
                </Answers>
              </>
            ) : (
              <p className="cl-sv-label">co-look cannot see what happens to an email: the office answers you by email.</p>
            )}
          </section>
        ) : null}

        {mine && h.sentOn && h.channel !== 'email' ? (
          <section className="cl-sv-panel">
            <p className="subheading cl-sv-h2">at the city</p>
            <ol className="cl-sv-track">
              {track.map((s, i) => (
                <li key={s.k} className={cx('cl-sv-track__s', s.done && 'cl-sv-track__s--done', i === lastDone && 'cl-sv-track__s--on')}>
                  <span className="cl-sv-track__dot" aria-hidden />
                  <span>{s.text}</span>
                </li>
              ))}
            </ol>
            {h.cityNote ? <p className="cl-sv-sheet__read">the city wrote: {h.cityNote}</p> : null}
            {c.citySample ? <p className="meta cl-sv-label">the city&apos;s side of this report is a sample.</p> : null}
            <p className="cl-sv-links">
              <TextLink onClick={onCity}>see it on the city&apos;s dashboard</TextLink>
            </p>
          </section>
        ) : null}

        {ridersOpen ? <RidersSheet h={h} withYou={saw && !mine ? meRider(me) : null} onClose={() => setRidersOpen(false)} /> : null}

        {editable ? (
          <section className="cl-sv-panel cl-sv-foot cl-rp-ways">
            {/* one tap, as on the report tab (dec 14); the email is the quiet way */}
            <button type="button" className="cl-sv-cta cl-rp-go" onClick={onPush}>
              send it to the city
            </button>
            <p className="cl-sv-label cl-rp-to">
              to {OFFICE_LINE}
              {h.source === 'fixture' ? ', marked sample there' : ''}. you can undo it.
            </p>
            <p className="cl-rp-links">
              <TextLink onClick={onEmail}>
                write an email instead
              </TextLink>
            </p>
          </section>
        ) : null}
      </div>
    </div>
  );
}

/* ---------------- the letter ---------------- */

/* one letter for the set, the same words on the screen and in the mail app: a real
   letter's form (anqi's call: keep the letter), what each place is, when, what the unit
   read there and a map link to the spot. no city address (co-look holds none; the rider
   picks who it goes to), and no claim of attachments a mail link cannot carry. a sample
   report says it is one, in the letter itself (dec 13 walk: the first letter stated five
   samples as fact). */
export function letterFor(picked: MyHazard[], note: string): { subject: string; body: string } {
  const one = picked.length === 1;
  const isSample = (h: MyHazard) => h.source === 'fixture';
  const samples = picked.filter(isSample).length;
  const where = (h: MyHazard) => (h.lat != null && h.lon != null ? ` map: https://www.google.com/maps?q=${h.lat.toFixed(6)},${h.lon.toFixed(6)}` : '');
  const subject = `${samples === picked.length ? 'sample, ' : ''}${one ? `unsafe for cycling: ${picked[0].tag}, ${picked[0].place}` : `unsafe for cycling: ${picked.length} places`}`;
  const lines = picked.map(
    (h, i) =>
      `${i + 1}. ${isSample(h) ? '(sample, not a real report) ' : ''}${h.place}, ${h.date}: ${h.tag}.${h.reading ? ` the unit read: ${h.reading}.` : ''}${h.confirmations > 1 ? ` ${h.confirmations} riders saw it${isSample(h) ? ' (sample count)' : ''}.` : ''}${where(h)}`,
  );
  const body = [
    'hello,',
    '',
    `i ride with a camera and a lidar on my handlebar. it recorded ${one ? 'a place' : `${picked.length} places`} where riding was unsafe:`,
    '',
    ...lines,
    '',
    ...(samples
      ? [`${samples === picked.length ? (one ? 'this is a sample report' : 'these are sample reports') : samples === 1 ? 'the one marked sample is' : `the ${samples} marked sample are`}, made up to try co-look. ${samples === picked.length ? 'nothing in it happened.' : 'it did not happen.'}`, '']
      : []),
    ...(note.trim() ? [note.trim(), ''] : []),
    'i can send the frames from the camera if they would help.',
    '',
    'thank you,',
    'a rider using co-look',
  ].join('\n');
  return { subject, body };
}

/** the letter as a letter: who, what about, when, then the words */
function Letter({ picked, note, date }: { picked: MyHazard[]; note: string; date?: string }) {
  const { subject, body } = letterFor(picked, note);
  const frames = picked.filter((h) => !photoOf(h).none);
  return (
    <div className="cl-sv-letter">
      <p className="cl-sv-letter__head">
        <span className="cl-sv-label">to</span>
        <span className="cl-sv-letter__to">you choose, in your mail app</span>
        <span className="cl-sv-label">subject</span>
        <span className="cl-sv-letter__subj">{subject}</span>
        <span className="cl-sv-label">date</span>
        <span>{date || today()}</span>
      </p>
      <p className="cl-sv-letter__body">{body}</p>
      {frames.length ? (
        <div className="cl-sv-letter__frames">
          {frames.map((h) => (
            <img key={h.id} src={sharedPhotoOf(h).src} alt="" loading="lazy" />
          ))}
        </div>
      ) : null}
      <p className="meta cl-sv-label">the frames are yours to attach in the mail app, faces and plates blurred; a mail link cannot carry them.</p>
    </div>
  );
}

/** the letter folding into an envelope and leaving (anqi's call): thirds fold, the flap
 *  closes, it flies off. a still screen for anyone who asked for less motion */
function FoldAway({ subject, onGone }: { subject: string; onGone: () => void }) {
  const [phase, setPhase] = useState<'flat' | 'fold' | 'seal' | 'fly'>('flat');
  const done = useRef(onGone);
  done.current = onGone;
  useEffect(() => {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (still) {
      const t = window.setTimeout(() => done.current(), 300);
      return () => window.clearTimeout(t);
    }
    const at: [number, () => void][] = [
      [180, () => setPhase('fold')],
      [900, () => setPhase('seal')],
      [1500, () => setPhase('fly')],
      [2250, () => done.current()],
    ];
    const ids = at.map(([ms, f]) => window.setTimeout(f, ms));
    return () => ids.forEach((x) => window.clearTimeout(x));
  }, []);
  return (
    <div className="cl-sv-fold" aria-live="polite">
      <div className={cx('cl-sv-fold__stage', `cl-sv-fold__stage--${phase}`)}>
        <div className="cl-sv-fold__sheet">
          <span className="cl-sv-fold__third cl-sv-fold__third--top">
            <span className="cl-sv-fold__line cl-sv-fold__line--strong">{subject}</span>
            <span className="cl-sv-fold__line" />
            <span className="cl-sv-fold__line" />
          </span>
          <span className="cl-sv-fold__third cl-sv-fold__third--mid">
            <span className="cl-sv-fold__line" />
            <span className="cl-sv-fold__line" />
            <span className="cl-sv-fold__line cl-sv-fold__line--short" />
          </span>
          <span className="cl-sv-fold__third cl-sv-fold__third--bottom">
            <span className="cl-sv-fold__line" />
            <span className="cl-sv-fold__line cl-sv-fold__line--short" />
          </span>
        </div>
        <svg className="cl-sv-fold__env" viewBox="0 0 240 150" aria-hidden>
          <rect x="2" y="2" width="236" height="146" className="cl-sv-fold__body" />
          <path d="M2 148 L104 70 M238 148 L136 70" className="cl-sv-fold__seam" />
          <path d="M2 2 L120 88 L238 2" className="cl-sv-fold__flap" />
        </svg>
      </div>
      <p className="cl-sv-label cl-sv-fold__say">{phase === 'fly' ? 'off to your mail app' : phase === 'seal' ? 'into the envelope' : 'folding the letter'}</p>
    </div>
  );
}

/* ---------------- the two ways in from elsewhere ---------------- */

/** /m/report?send=…&ids=…: a push goes at once (dec 14: no check screen, a send can be
 *  undone); a letter is checked first, since it leaves for the rider's own mail app */
export function SendSet({ channel, ids }: { channel: 'dashboard' | 'email'; ids: string[] }) {
  return channel === 'dashboard' ? <SendNow ids={ids} /> : <LetterSet ids={ids} />;
}

/** a push from a pin's sheet on the map tab: one tap, then the report tab with its line,
 *  its points and its undo. only the ones still new go, so it never sends twice */
function SendNow({ ids }: { ids: string[] }) {
  const navigate = useNavigate();
  const all = useAllHazards();
  const went = useRef(false);
  useEffect(() => {
    if (went.current) return;
    went.current = true;
    const go = ids.filter((id) => all.some((h) => h.id === id && isMine(h) && !h.sentOn && !h.letterOn));
    if (!go.length) {
      navigate('/m/report', { replace: true });
      return;
    }
    const s = sendHazards(go, 'dashboard');
    navigate(`/m/report?sent=${s.id}`, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <EmptyLine>sending to the city</EmptyLine>;
}

/** the email way: the letter as it will go, then it folds into the rider's own mail app.
 *  the reports stay in a letter until the rider says it went */
function LetterSet({ ids }: { ids: string[] }) {
  const navigate = useNavigate();
  const all = useAllHazards();
  const [set, setSet] = useState(ids);
  const picked = set.map((id) => all.find((h) => h.id === id)).filter(Boolean) as MyHazard[];
  const [note, setNote] = useState('');
  const [phase, setPhase] = useState<'check' | 'going' | 'done'>('check');
  const [gone, setGone] = useState<MyHazard[]>([]);
  const [sendId, setSendId] = useState<string | null>(null);
  // the rider's answer to "did you send it?", once given
  const [answer, setAnswer] = useState<'yes' | 'no' | null>(null);
  const samples = picked.filter((h) => h.source === 'fixture').length;
  // the end of a letter opens at its top, where its question is
  useEffect(() => {
    if (phase === 'done') window.scrollTo(0, 0);
  }, [phase]);

  if (!picked.length && phase === 'check') return <EmptyLine>nothing to write about. new reports are on the report tab.</EmptyLine>;

  const mail = () => {
    const { subject, body } = letterFor(picked, note);
    setGone(picked);
    // in a letter, not sent: the rider says whether it went when they come back
    setSendId(letterHazards(set, note).id);
    setPhase('done');
    // the rider's own mail app, with the letter in it; they choose who it goes to
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };
  const n = gone.length;

  if (phase === 'done')
    return (
      <div className="cl-sv cl-sv--flow">
        <section className="cl-sv-panel cl-sv-head">
          <h1 className="heading cl-sv-title">{answer === 'yes' ? 'sent by email' : answer === 'no' ? 'not sent' : 'your letter is in your mail app'}</h1>
          {answer === null ? (
            <>
              <p className="cl-sv-label">
                {n === 1 ? 'the report is' : `the ${n} reports are`} in a letter. co-look cannot see your mail app, so {n === 1 ? 'it counts' : 'they count'} as sent only when you say so.
              </p>
              <p className="ui-strong cl-rp-letter__q">did you send it?</p>
              <Answers>
                <button
                  type="button"
                  className="cl-rp-answer"
                  onClick={() => {
                    if (sendId) confirmLetter(sendId, true);
                    setAnswer('yes');
                  }}
                >
                  yes, it&apos;s sent
                </button>
                <button
                  type="button"
                  className="cl-rp-answer"
                  onClick={() => {
                    if (sendId) confirmLetter(sendId, false);
                    setAnswer('no');
                  }}
                >
                  no, not sent
                </button>
              </Answers>
            </>
          ) : answer === 'yes' ? (
            <p className="cl-sv-saved cl-rp-done">
              {n === 1 ? 'it is' : `the ${n} are`} sent by email, on your sends. the office answers you by email.
            </p>
          ) : (
            <p className="cl-sv-saved cl-rp-done">
              not sent: {n === 1 ? 'it is' : `the ${n} are`} new again, ready to send to the city or to write again.
            </p>
          )}
        </section>
        <section className="cl-sv-panel">
          <div className="cl-sv-list">
            {gone.map((h) => (
              <HazardRow
                key={h.id}
                h={answer === 'yes' ? { ...h, sentOn: today(), status: 'sent', channel: 'email' } : answer === 'no' ? h : { ...h, letterOn: today(), channel: 'email' }}
              />
            ))}
          </div>
        </section>
        <section className="cl-sv-panel cl-sv-foot">
          <p className="cl-sv-links cl-sv-links--center">
            <TextLink onClick={() => navigate('/m/report')}>back to your reports</TextLink>
          </p>
          <p className="meta cl-sv-label">studio build: no city address is held in co-look. attach the frames if the office asks for them.</p>
        </section>
      </div>
    );

  return (
    <div className="cl-sv cl-sv--flow">
      <section className="cl-sv-panel cl-sv-head">
        <p className="cl-sv-flowback">
          <TextLink quiet onClick={() => navigate('/m/report')}>
            your reports
          </TextLink>
        </p>
        <h1 className="heading cl-sv-title">write an email</h1>
        <p className="cl-rp-to">
          <span className="cl-sv-label">to</span> <b>whoever you choose</b>, from your own mail app
        </p>
        <p className="cl-sv-label">
          for an office that does not read the city&apos;s dashboard. they stay in a letter until you say you sent it.
        </p>
      </section>

      <section className="cl-sv-panel">
        <div className="cl-sv-listhead">
          <p className="subheading cl-sv-h2">{picked.length === 1 ? 'one report' : `${picked.length} reports`}</p>
        </div>
        {samples ? (
          <p className="cl-sv-label cl-rp-samples">
            {samples === picked.length ? (picked.length === 1 ? 'this is a sample report' : 'these are sample reports') : `${samples} of these are sample reports`}, made up to try co-look. the letter says so.
          </p>
        ) : null}
        <div className="cl-sv-list">
          {picked.map((h) => (
            <div key={h.id} className="cl-sv-checkrow">
              <HazardRow h={h} />
              {picked.length > 1 && phase === 'check' ? (
                <TextLink quiet onClick={() => setSet(set.filter((x) => x !== h.id))}>
                  leave out
                </TextLink>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      {phase === 'going' ? null : (
        <section className="cl-sv-panel">
          <p className="subheading cl-sv-h2">the letter</p>
          <Letter picked={picked} note={note} />
        </section>
      )}

      {phase === 'check' ? (
        <section className="cl-sv-panel">
          <TextInput label="anything to add" placeholder="what would fix it" multiline rows={2} value={note} onChange={setNote} />
        </section>
      ) : null}

      <section className="cl-sv-panel cl-sv-foot">
        <button type="button" className="cl-sv-cta" onClick={() => setPhase('going')} disabled={phase !== 'check'}>
          fold it and send it to my mail app
        </button>
        <p className="cl-sv-links cl-sv-links--center">
          <TextLink quiet onClick={() => navigate('/m/report')}>
            not now
          </TextLink>
        </p>
      </section>

      {phase === 'going' ? <FoldAway subject={letterFor(picked, note).subject} onGone={mail} /> : null}
    </div>
  );
}
