/* a guide for each screen (dec 15, anqi: "点了每个tab都有一个不一样的guide"). beside the
   devices, under the whole story, the rail shows three things to look at on the screen the
   device is on now, and changes when the device changes screen: a tab pressed in the phone,
   a place opened on the desk. a thing clicked moves the pointer to it in the live app with a
   line beside it; "show me" walks all three. */

import type { Device } from './Tour';

export interface GuideAct {
  find: (d: Document) => HTMLElement | null;
  press?: boolean;
  /** only if it is there */
  optional?: boolean;
  rest?: number;
}

export interface GuideStep {
  title: string;
  /** the line beside the pointer */
  tip: string;
  acts: GuideAct[];
}

export interface Guide {
  key: string;
  device: Device;
  /** the screen's name, as the rail shows it */
  name: string;
  line: string;
  match: (path: string, q: URLSearchParams) => boolean;
  steps: GuideStep[];
}

const q1 = (sel: string) => (d: Document) => d.querySelector<HTMLElement>(sel);
const firstOf = (sel: string) => (d: Document) => d.querySelector<HTMLElement>(sel);
const cityView = (q: URLSearchParams) => (q.get('view') === 'lineage' ? 'lineage' : q.get('view') === 'reports' || q.has('mine') ? 'reports' : q.get('place') ? 'place' : 'queue');

export const GUIDES: Guide[] = [
  /* ---------------- the rider's phone ---------------- */
  {
    key: 'rides',
    device: 'phone',
    name: 'your rides',
    line: 'every ride the handlebar unit sent, newest first',
    match: (p) => p === '/m/rides' || p === '/m' || p === '/m/',
    steps: [
      { title: 'the week in four numbers', tip: 'rides, km, moments the unit noticed, and the flags you pressed on the bar', acts: [{ find: q1('.pl-rides__figs') }] },
      { title: 'one ride, one card', tip: 'where it went, how long, and the closest a car came', acts: [{ find: firstOf('.pl-ridecard__map') }] },
      { title: 'what is worth reporting', tip: 'co-look picks the few moments worth sending. review opens them', acts: [{ find: firstOf('.pl-ridecard__worth') }] },
    ],
  },
  {
    key: 'ride',
    device: 'phone',
    name: 'one ride',
    line: 'what the unit saw on this ride, moment by moment',
    match: (p) => /^\/m\/rides\/[^/]+$/.test(p),
    steps: [
      { title: 'the ride on the map', tip: 'each bubble is a moment the unit kept. tap one to see it', acts: [{ find: q1('.cl-sv-map__wrap') }] },
      { title: 'how close cars came', tip: 'from the lidar on the bar, not a guess', acts: [{ find: q1('.pl-figs') }] },
      { title: 'the suggested reports', tip: 'the few moments worth sending, each with how sure co-look is', acts: [{ find: q1('.pl-ride__worth') }] },
    ],
  },
  {
    key: 'review',
    device: 'phone',
    name: 'before it is sent',
    line: 'the suggested reports from one ride, to keep or leave out',
    match: (p, q) => p === '/m/report' && q.has('ride'),
    steps: [
      { title: 'what would be sent', tip: 'a photo, the place and why, for each moment', acts: [{ find: firstOf('.pl-review__row') }] },
      { title: 'how sure co-look is', tip: 'leave out any you are not sure of: nothing is sent without you', acts: [{ find: firstOf('.pl-review__sure') }] },
      { title: 'one tap sends them', tip: 'to the city of cambridge, faces and plates blurred first', acts: [{ find: q1('.pl-review__foot') }] },
    ],
  },
  {
    key: 'reports',
    device: 'phone',
    name: 'report',
    line: 'what you have sent, and what the city said back',
    match: (p, q) => p === '/m/report' && !q.has('ride'),
    steps: [
      { title: 'your reports on a map', tip: 'coloured by kind. a dot marks what is new', acts: [{ find: q1('.pl-reports__map') }] },
      { title: 'send the new ones', tip: 'or choose which. blurred before they leave the phone', acts: [{ find: q1('.pl-reports__go') }, { find: q1('.pl-add'), optional: true }] },
      { title: 'the city’s reply', tip: 'when a planner decides, the reply comes back to the report', acts: [{ find: q1('.pl-said') }] },
    ],
  },
  {
    key: 'map',
    device: 'phone',
    name: 'map',
    line: 'what other riders in cambridge reported',
    match: (p) => p === '/m/map',
    steps: [
      { title: 'four kinds, four colours', tip: 'surface, blocked lane, close passes, street layout', acts: [{ find: q1('.cl-crowd__fams') }] },
      { title: 'a bubble for each place', tip: 'a photo or a sign, and how many reports are there', acts: [{ find: q1('.pl-placemap__pan') }] },
      { title: 'riders’ photos', tip: 'from other riders, faces and plates blurred', acts: [{ find: q1('.pl-strip') }] },
    ],
  },
  {
    key: 'me',
    device: 'phone',
    name: 'me',
    line: 'what your reports did, your medals, your unit',
    match: (p) => p === '/m/me',
    steps: [
      { title: 'where your reports went', tip: 'sent, seen, worked on, done: each step the city took', acts: [{ find: q1('.cl-me-steps') }] },
      { title: 'medals', tip: 'for riding and reporting, never for speed. drag one to turn it round', acts: [{ find: q1('.pl-mdcase') }] },
      { title: 'your unit', tip: 'set-up, battery and the last ride off it', acts: [{ find: q1('.cl-me-unit') }] },
    ],
  },
  {
    key: 'unit',
    device: 'phone',
    name: 'your unit',
    line: 'the case on the handlebar: lidar, camera, gps',
    match: (p) => p === '/m/unit',
    steps: [
      { title: 'on the bar', tip: 'one case, 15 by 8 cm, the lidar on top', acts: [{ find: q1('.pl-unithero') }] },
      { title: 'set it up', tip: 'five steps to pair it with the phone', acts: [{ find: q1('.cl-un-setup') }] },
      { title: 'see inside', tip: 'the parts, numbered, from the render', acts: [{ find: q1('.cl-un-line__img') }] },
    ],
  },

  /* ---------------- the planner's desk ---------------- */
  {
    key: 'queue',
    device: 'mac',
    name: 'queue',
    line: 'places ranked by what is new this week',
    match: (p, q) => p === '/city' && cityView(q) === 'queue',
    steps: [
      { title: 'the week', tip: 'reports pushed, not opened yet, and the riders behind them', acts: [{ find: q1('.pl-tiles') }] },
      { title: 'places, not reports', tip: 'reports grouped into places: new, riders, the last 7 days, status', acts: [{ find: firstOf('.pl-table tbody tr') }] },
      { title: 'a suggestion', tip: 'for the chosen place, with how sure co-look is', acts: [{ find: q1('.pl-sugg') }] },
    ],
  },
  {
    key: 'place',
    device: 'mac',
    name: 'a place',
    line: 'the case for one place, and the case against',
    match: (p, q) => p === '/city' && cityView(q) === 'place',
    steps: [
      { title: 'the suggestion and its basis', tip: 'what to look at, and the reports it rests on', acts: [{ find: q1('.pl-case__for') }] },
      { title: 'what argues against it', tip: 'riders who passed and said it was fine count too', acts: [{ find: q1('.pl-case__against') }] },
      { title: 'decide', tip: 'send to planning, assign or not now. every rider behind it hears', acts: [{ find: q1('.pl-decide') }] },
    ],
  },
  {
    key: 'every',
    device: 'mac',
    name: 'every report',
    line: 'all the reports, one row each',
    match: (p, q) => p === '/city' && cityView(q) === 'reports',
    steps: [
      { title: 'narrow them', tip: 'by kind, by status, or find a street', acts: [{ find: q1('.pl-filters') }] },
      { title: 'open one', tip: 'its blurred photo, where and when', acts: [{ find: firstOf('.pl-table tbody tr'), press: true, rest: 900 }] },
      { title: 'the report', tip: 'and the place it was grouped into', acts: [{ find: (d) => (d.querySelector('.pl-rcard') ? null : d.querySelector<HTMLElement>('.pl-table tbody tr')), press: true, optional: true, rest: 700 }, { find: (d) => d.querySelector<HTMLElement>('.pl-rcard__place') || d.querySelector<HTMLElement>('.pl-rcard') }] },
    ],
  },
  {
    key: 'lineage',
    device: 'mac',
    name: 'lineage',
    line: 'how rides become one decision, and what is left out',
    match: (p, q) => p === '/city' && cityView(q) === 'lineage',
    steps: [
      { title: 'one rider beside all', tip: 'one rider’s real rides, beside every rider’s sample', acts: [{ find: q1('.pl-lin__band') }] },
      { title: 'rides to a decision', tip: 'rides, moments, reports, places, one decision', acts: [{ find: q1('.pl-lin__col') }] },
      { title: 'what is left out', tip: 'what each step drops, and why', acts: [{ find: q1('.pl-lin__left') }] },
    ],
  },
];

/** the guide for the screen a device is on */
export function guideFor(device: Device, route: string): Guide | null {
  const [path, search] = route.split('?');
  const q = new URLSearchParams(search || '');
  return GUIDES.find((g) => g.device === device && g.match(path.replace(/\/$/, '') || '/', q)) || null;
}
