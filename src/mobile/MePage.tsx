import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { usePlate, type Plate } from '../theme';
import { TextLink } from '../components/TextLink';
import { TextInput } from '../components/TextInput';
import { cx } from '../lib/util';
import type { Ride } from '../data/types';
import { STATUS_WORDS, dateValue, isMine, loadCrowd, loadRide, ownData, resetAll, useAllHazards, useRideIndex, useSends, type MyHazard } from './store';
import { SHORT } from './HazardPicker';
import { MedalShelf, type MedalFacts } from './Medals';
import { pointsOf } from './points';
import { clearRiderActs, thanksOf, useRiderActs } from './riders';
import { SETUP_STEPS, changedSettings, resetSettings, setSetting, useSettings, useSetup } from './settings';
import { clearCityActs, useCityActs, type WithCity } from './cityActs';
import { Face, ThanksSheet } from './Faces';
import { meRider, setMe, useMe } from './people';
import { lastRideOff } from './Unit';
import { Status, StatusGlyph, type Rung } from '../pl/glyphs';
import './fix-me.css';

/* me, the fourth tab (anqi's calls, nov 29 and 30), after strava's "you", as a shipped app
   has it: who you are and since when, your progress, what your reports have done with the
   city and what riders said back, the places you follow, medals, your unit, and short
   settings rows that each change something. dec 13 (a walk against strava, garmin and
   wahoo): the city's steps in the shared words, each with what it means; figures that mix
   in the sample week say so; settings grouped by what they are for, as garmin groups them;
   "clear" says what it removes and removes it.
   dec 14 (anqi: "too much in it; make it tighter"): about two screens. the profile line and
   four figures; with the city as one row of its four steps, each opening its own reports;
   the medals with the points bar toward the next one (the report tab links here, #medals);
   the places you follow only when there are some; the unit as one row, a small line
   drawing and no render; and the settings folded under "settings". */

/** the city's steps on a report, in the words the phone and the city share */
const STEPS = [
  { key: 'sent', word: 'sent', means: 'pushed to the city’s dashboard' },
  { key: 'seen', word: 'seen', means: 'a planner opened and marked it' },
  { key: 'backed', word: 'backed', means: 'a planner backed it' },
  { key: 'acted', word: 'acted on', means: 'being worked on or fixed' },
] as const;
/** each step as the status ladder draws it (dec 14: the same circle everywhere) */
const STEP_RUNG: Record<(typeof STEPS)[number]['key'], Rung> = { sent: 'sent', seen: 'seen', backed: 'backed', acted: 'working' };
const RUNG_OF_STATUS: Record<string, Rung> = { sent: 'sent', acknowledged: 'seen', 'in progress': 'working', resolved: 'fixed', 'closed without action': 'closed' };
const PAST_SENT = ['acknowledged', 'in progress', 'resolved', 'closed without action'];
const ACTED_ON = ['in progress', 'resolved'];

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** "a, b and c" */
const listed = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
/** time on the bike as minutes, never a clock: "16 min", "1 h 12 min" */
const minutes = (s: number) => {
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

export function MePage() {
  const navigate = useNavigate();
  const acts = useRiderActs();
  const index = useRideIndex();
  const all = useAllHazards();
  const sends = useSends();
  const setup = useSetup();
  const [loaded, setLoaded] = useState<Ride[] | null>(null);
  const [crowd, setCrowd] = useState<MyHazard[]>([]);
  const [thanksOpen, setThanksOpen] = useState(false);

  const rides = useMemo(() => (index || []).filter((e) => !e.fixture), [index]);
  // the time on the bike, and when each ride started, need each ride's own record
  useEffect(() => {
    let on = true;
    Promise.all(rides.map((e) => loadRide(e.id).catch(() => null))).then((l) => on && setLoaded(l.filter(Boolean) as Ride[]));
    return () => {
      on = false;
    };
  }, [rides]);
  // the places you follow may be anywhere on the community map
  useEffect(() => {
    if (!acts.follow.some((id) => id.startsWith('cr-'))) return;
    let on = true;
    loadCrowd()
      .then((l) => on && setCrowd(l))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [acts.follow]);

  const me = useMe();
  const first = [...rides].sort((a, b) => dateValue(a.date.replace(/,?\s*\d{4}$/, '')) - dateValue(b.date.replace(/,?\s*\d{4}$/, '')))[0];
  const km = rides.reduce((a, e) => a + (e.distanceKm || 0), 0);
  const time = loaded ? loaded.reduce((a, r) => a + (r.durationS || 0), 0) : null;

  const mine = all.filter(isMine) as WithCity[];
  const fixtures = mine.filter((h) => h.source === 'fixture');
  const notSent = mine.filter((h) => !h.sentOn).length;
  const sent = mine.filter((h) => h.sentOn);
  const sampleSent = sent.filter((h) => h.source === 'fixture').length;
  const counts: Record<(typeof STEPS)[number]['key'], number> = {
    sent: sent.length,
    seen: sent.filter((h) => h.seenOn || h.thumbsOn || PAST_SENT.includes(h.status)).length,
    backed: sent.filter((h) => h.thumbsOn).length,
    acted: sent.filter((h) => ACTED_ON.includes(h.status)).length,
  };
  // every confirmation counts the reporter too: the riders behind them are the others
  const others = sent.reduce((a, h) => a + Math.max(0, h.confirmations - 1), 0);
  const thanks = sent.reduce((a, h) => a + thanksOf(h), 0);
  const followed = acts.follow.map((id) => all.find((h) => h.id === id) || crowd.find((h) => h.id === id)).filter(Boolean) as MyHazard[];

  // medals from what is real: the rider's own rides, and the first send to the city
  const firstSend = [...sends].sort((a, b) => dateValue(a.date) - dateValue(b.date))[0];
  const facts: MedalFacts = {
    rides: loaded ? loaded.map((r) => ({ date: r.date, start: r.start })) : rides.map((e) => ({ date: e.date })),
    firstSend: firstSend ? { date: firstSend.date, sample: !!firstSend.sample } : undefined,
  };

  const last = lastRideOff(index);
  const setupLeft = setup.length < SETUP_STEPS.length;

  // the points rule shared with the report tab's bar (points.ts): sends, what the city acted
  // on, and rides. the sample week's sends count only as the sample, and say so
  const points = pointsOf({ sent: sent.length, acted: counts.acted, rides: rides.length });

  // the report tab sends here for the medals; the app moves every new page to the top first
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const id = window.setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }), 80);
    return () => window.clearTimeout(id);
  }, [hash]);

  return (
    <div className="cl-sv cl-sv--me">
      {/* who you are, and strava's progress in one row of four */}
      <section className="cl-sv-panel cl-sv-head cl-me-top">
        <p className="cl-sv-who">
          <Face rider={meRider(me)} size={40} />
          <span className="cl-sv-who__text">
            <span className="heading cl-me-name">{me.handle}</span>
            <span className="cl-sv-label">{first ? `riding with co-look since ${first.date.replace(/,?\s*\d{4}$/, '')}` : 'no rides yet'}</span>
          </span>
        </p>
        <div className="cl-sv-grid cl-sv-grid--four cl-me-stats">
          <Stat label="rides" value={rides.length} onClick={() => navigate('/m/rides')} />
          <Stat label="distance" value={`${km.toFixed(1)} km`} />
          <Stat label="time" value={time === null ? '' : minutes(time)} />
          <Stat label="reports" value={mine.length} line={`${notSent} not sent`} onClick={() => navigate('/m/report')} />
        </div>
        {fixtures.length ? (
          <p className="meta cl-sv-label cl-me-sample">{fixtures.length === mine.length ? `all ${fixtures.length} reports are` : `${fixtures.length} of the reports are`} the sample week&apos;s, a sample.</p>
        ) : null}
      </section>

      {/* dec 14: the city's four steps in one row, each opening only its own reports on the
          report tab; what each word means is in the shared words, and in its label */}
      <section className="cl-sv-panel">
        <p className="subheading cl-sv-h2">with the city</p>
        <div className="cl-me-steps">
          {STEPS.map((x) => {
            const n = counts[x.key];
            return (
              <button key={x.key} type="button" className={cx('cl-me-step', !n && 'cl-me-step--none')} onClick={() => navigate(`/m/report?show=${x.key}`)} aria-label={`${n} ${x.word}: ${x.means}. show them`} title={x.means}>
                <StatusGlyph rung={STEP_RUNG[x.key]} size={16} />
                <span className="cl-me-step__n">{n}</span>
                <span className="cl-me-step__w">{x.word}</span>
              </button>
            );
          })}
        </div>
        <p className="cl-sv-label cl-me-city__more">
          <b className="cl-me-funnel__b">{plural(others, 'rider')} behind them</b>
          {' · '}
          <button type="button" className="cl-me-funnel__thanks" onClick={() => setThanksOpen(true)}>
            {plural(thanks, 'thanks', 'thanks')} from riders
          </button>
          {sampleSent || thanks ? ' (sample)' : ''}
        </p>
        {sampleSent ? <p className="meta cl-sv-label cl-me-sample">{sampleSent === sent.length ? 'all' : sampleSent} of these sends are the sample week&apos;s.</p> : null}
        <p className="cl-sv-links cl-me-city__links">
          <TextLink onClick={() => navigate('/city?mine=1')}>see them on the city&apos;s dashboard</TextLink>
        </p>
      </section>

      {/* medals, after codoon (nov 29), counted against the shared points (dec 14) */}
      <section className="cl-sv-panel cl-me-medals" id="medals">
        <p className="subheading cl-sv-h2">medals</p>
        <MedalShelf facts={facts} points={{ points, sample: sampleSent > 0 }} />
      </section>

      {/* the places you follow on the community map, only when there are some */}
      {followed.length ? (
        <section className="cl-sv-panel">
          <p className="subheading cl-sv-h2">
            following <span className="cl-sv-label">{followed.length}</span>
          </p>
          <div className="cl-me-rows">
            {followed.map((h) => (
              <button key={h.id} type="button" className="cl-me-row cl-me-follow" onClick={() => navigate(`/m/map?open=${h.id}`)}>
                <span className="cl-me-follow__text">
                  <span className="ui-strong">{h.place}</span>
                  <span className="cl-sv-label">{SHORT[h.tag] || h.tag}</span>
                </span>
                {RUNG_OF_STATUS[h.status] ? <Status rung={RUNG_OF_STATUS[h.status]} /> : <span className="cl-st-pill">{STATUS_WORDS[h.status] || h.status}</span>}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* strava's gear and garmin's device status, as one row: the unit's own render on a
          clear ground (dec 14, anqi: the real render, not a line drawing) */}
      <section className="cl-sv-panel cl-me-unitp">
        <button type="button" className="cl-me-unit" onClick={() => navigate(setupLeft ? '/m/unit?from=/m/me#set-up' : '/m/unit?from=/m/me')}>
          <img className="cl-me-unit__render" src="/device/unit-thumb-clean.webp" alt="" />
          <span className="cl-me-unit__text">
            <span className="ui-strong">your unit</span>
            {setupLeft ? (
              <span className="cl-me-unit__setup">
                set up {setup.length} of {SETUP_STEPS.length}
              </span>
            ) : null}
            <span className="cl-sv-label">last ride off it: {index === null ? '' : last || 'none yet'}. battery: needs data from the unit</span>
          </span>
          <span className="cl-me-go">{setupLeft ? 'set up' : 'see it'}</span>
        </button>
      </section>

      <Settings />
      {thanksOpen ? <ThanksSheet sent={sent} onClose={() => setThanksOpen(false)} /> : null}
    </div>
  );
}

/* ---------------- settings, grouped by what they are for (after garmin) ---------------- */

function Settings() {
  const [plate, setPlate] = usePlate();
  const settings = useSettings();
  const me = useMe();
  const acts = useRiderActs();
  const cityActs = useCityActs();
  const mine = useAllHazards().filter(isMine);
  const [open, setOpen] = useState(false);
  const [naming, setNaming] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [cleared, setCleared] = useState(false);

  // what "clear" removes, counted; the sample week is a fixture and stays
  const own = ownData();
  const marks = acts.seen.length + acts.follow.length + acts.thanks.length + Object.keys(acts.check).length;
  const planner = Object.keys(cityActs).length;
  const changed = changedSettings(settings);
  const parts = [
    own.reports && plural(own.reports, 'report'),
    own.sends && plural(own.sends, 'send'),
    own.edits && plural(own.edits, 'change') + ' to sample reports',
    marks && plural(marks, 'mark') + ' on the map',
    planner && plural(planner, 'planner mark') + ' from the city’s dashboard',
    changed && plural(changed, 'setting'),
  ].filter(Boolean) as string[];
  const week = mine.filter((h) => h.week).length;
  const stays = week ? `the sample week’s ${week} reports are a fixture and stay.` : '';

  if (!open)
    return (
      <section className="cl-sv-panel cl-me-set cl-me-set--shut">
        <button type="button" className="cl-me-set__open" onClick={() => setOpen(true)} aria-expanded={false}>
          <span className="cl-me-set__k">
            <span className="subheading cl-sv-h2">settings</span>
            <span className="cl-sv-label">your name, what others see, display, your data</span>
          </span>
          <span className="cl-me-go">open</span>
        </button>
      </section>
    );

  return (
    <section className="cl-sv-panel cl-me-set">
      <p className="cl-me-set__head">
        <span className="subheading cl-sv-h2">settings</span>
        <button type="button" className="cl-link cl-me-set__close" onClick={() => setOpen(false)} aria-expanded>
          close
        </button>
      </p>

      <p className="cl-me-group">what others see</p>
      <div className="cl-me-rows">
        {naming ? (
          <NameEdit handle={me.handle} onDone={() => setNaming(false)} />
        ) : (
          <Row label="your name" line={me.shown ? `others see: ${me.handle}` : 'others see: a rider (your name is off)'}>
            <TextLink onClick={() => setNaming(true)} aria-label="change your name">
              change
            </TextLink>
          </Row>
        )}
        <Row label="show my name and face to other riders" line="off: you show as “a rider”, with a blank face">
          <Pick value={me.shown} onChange={(v) => setMe({ shown: v })} label="show my name and face to other riders" />
        </Row>
        <Row label="show my reports on the community map" line="your sent reports on the map every rider sees. off: only the city sees them">
          <Pick value={settings.share} onChange={(v) => setSetting('share', v)} label="show my reports on the community map" />
        </Row>
      </div>

      <p className="cl-me-group">tell me</p>
      <div className="cl-me-rows">
        <Row label="when the city answers" line="when a planner sees, backs or acts on one of yours">
          <span className="cl-sv-label">coming later</span>
        </Row>
        <Row label="about places i follow" line="when the city moves one you follow">
          <span className="cl-sv-label">coming later</span>
        </Row>
      </div>

      <p className="cl-me-group">this phone</p>
      <div className="cl-me-rows">
        <Row label="display" line="the app in light or dark">
          <Pick
            value={plate}
            options={[
              ['light', 'light'],
              ['dark', 'dark'],
            ]}
            onChange={(v: Plate) => setPlate(v)}
            label="display"
          />
        </Row>
        <Row
          label="your data"
          line={
            clearing
              ? `remove ${listed(parts)} from this phone?`
              : parts.length
                ? `removes your ${listed(parts)} from this phone. ${stays} your name, display and the unit’s set up stay.`
                : `${cleared ? 'cleared. ' : ''}nothing of yours on this phone to clear. ${stays}`
          }
        >
          {clearing ? (
            <span className="cl-me-confirm">
              <TextLink
                onClick={() => {
                  resetAll();
                  clearRiderActs();
                  clearCityActs();
                  resetSettings();
                  setClearing(false);
                  setCleared(true);
                }}
              >
                clear
              </TextLink>
              <TextLink quiet onClick={() => setClearing(false)}>
                keep
              </TextLink>
            </span>
          ) : (
            <TextLink disabled={!parts.length} onClick={() => setClearing(true)} aria-label={parts.length ? `clear: removes your ${listed(parts)}` : 'nothing to clear'}>
              clear
            </TextLink>
          )}
        </Row>
      </div>
      <p className="meta cl-sv-label cl-me-about">co-look 1.0</p>
    </section>
  );
}

/** a choice of two, each a 44px target; the one set is bold, in ink, underlined, the other
 *  plain and grey, so the set one cannot be mistaken for the other */
function Pick<T extends string | boolean>({
  value,
  onChange,
  label,
  options = [
    [true as T, 'on'],
    [false as T, 'off'],
  ],
}: {
  value: T;
  onChange: (v: T) => void;
  label: string;
  options?: [T, string][];
}) {
  return (
    <span className="cl-me-pick" role="group" aria-label={label}>
      {options.map(([v, name]) => (
        <button key={name} type="button" className={cx('cl-me-pick__opt', value === v && 'cl-me-pick__opt--on')} aria-pressed={value === v} onClick={() => onChange(v)}>
          {name}
        </button>
      ))}
    </span>
  );
}

const NAME_OK = /^[a-z0-9._]+$/;
/** your name, changed: enter saves, escape or "cancel" leaves it; a name that cannot be
 *  used is refused with a line saying why, never changed behind your back */
function NameEdit({ handle, onDone }: { handle: string; onDone: () => void }) {
  const [name, setName] = useState(handle);
  const [why, setWhy] = useState<string | null>(null);
  const box = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const input = box.current?.querySelector('input');
    input?.focus();
    input?.select();
  }, []);
  const save = () => {
    const v = name.trim();
    if (!v) return setWhy('a name needs at least one letter or number.');
    const bad = [...new Set(v.split('').filter((c) => !/[a-z0-9._]/.test(c)))];
    if (bad.length || !NAME_OK.test(v)) {
      const said = bad.map((c) => (c === ' ' ? 'spaces' : `“${c}”`));
      return setWhy(`${listed(said)} can’t be in a name.`);
    }
    if (v.length > 20) return setWhy(`up to 20 characters: this one has ${v.length}.`);
    setMe({ handle: v });
    onDone();
  };
  return (
    <form
      ref={box}
      className="cl-me-row cl-me-name__edit"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => e.key === 'Escape' && onDone()}
    >
      <TextInput
        label="your name"
        value={name}
        onChange={(v) => {
          setName(v.toLowerCase());
          setWhy(null);
        }}
      />
      <span className="cl-sv-label">a to z, 0 to 9, dots and underscores; up to 20. others see it on your reports.</span>
      {why ? (
        <span className="cl-me-why" role="alert">
          {why}
        </span>
      ) : null}
      <span className="cl-me-name__acts">
        <button type="submit" className="cl-link">
          save
        </button>
        <TextLink quiet onClick={onDone}>
          cancel
        </TextLink>
      </span>
    </form>
  );
}

/** a figure; tap one that has somewhere to go */
function Stat({ label, value, accent, line, onClick }: { label: string; value: number | string; accent?: boolean; line?: string; onClick?: () => void }) {
  const inner = (
    <>
      <span className="cl-sv-label">{label}</span>
      <span className={cx('cl-sv-stat__v', accent && 'cl-sv-stat__v--accent')}>{value}</span>
      {line ? <span className="cl-sv-label cl-me-stat__line">{line}</span> : null}
    </>
  );
  return onClick ? (
    <button type="button" className="cl-sv-stat cl-sv-stat--go" onClick={onClick}>
      {inner}
    </button>
  ) : (
    <span className="cl-sv-stat">{inner}</span>
  );
}

/** a setting: what it is, one line on what it does, and its control */
function Row({ label, line, children }: { label: string; line?: string; children: React.ReactNode }) {
  return (
    <div className="cl-me-row">
      <span className="cl-me-row__k">
        <span className="cl-me-row__name">{label}</span>
        {line ? <span className="cl-sv-label cl-me-row__line">{line}</span> : null}
      </span>
      <span className="cl-me-row__v">{children}</span>
    </div>
  );
}
