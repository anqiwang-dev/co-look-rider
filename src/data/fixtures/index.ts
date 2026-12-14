/* fixtures for the studio. the plate is a drawn schematic of back bay, not survey data, and every ride,
   report, hazard and news item here is sample content from the reference. label as fixture anywhere a
   city recipient could see it. */
import type { ActivityEntry, City, Hazard, NewsEntry, Report, Ride, RideListItem, StatementEntry } from '../types';
import data from './sample-data.json';

const d = data as unknown as { note: string; city: City; ride: Ride };

export const sampleCity: City = d.city;
export const sampleRide: Ride = d.ride;

export const sampleRides: RideListItem[] = [
  { id: 'r-2026-11-06-am', date: 'nov 6', label: 'back bay to kenmore', distanceKm: 2.3, alerts: 12, confirms: 5 },
  { id: 'r-2026-11-05-pm', date: 'nov 5', label: 'kenmore to back bay', distanceKm: 2.4, alerts: 9, confirms: 2 },
  { id: 'r-2026-11-05-am', date: 'nov 5', label: 'cambridgeport to back bay', distanceKm: 3.1, alerts: 14, confirms: 4 },
  { id: 'r-2026-11-04-pm', date: 'nov 4', label: 'south end to cambridgeport', distanceKm: 4.2, alerts: 17, confirms: 6 },
  { id: 'r-2026-11-03-am', date: 'nov 3', label: 'back bay to kenmore', distanceKm: 2.3, alerts: 8, confirms: 1 },
  { id: 'r-2026-10-31-pm', date: 'oct 31', label: 'fenway to south end', distanceKm: 3.6, alerts: 11, confirms: 3 },
];

export const sampleReports: Report[] = [
  { id: 'p1', tag: 'vehicle in bike lane', place: 'comm ave at gloucester st', confirmations: 14, cosigners: 3, recipient: 'btd', date: 'nov 6', status: 'draft' },
  { id: 'p2', tag: 'door zone', place: 'comm ave at dartmouth st', confirmations: 6, cosigners: 0, recipient: 'vision zero', date: 'nov 6', status: 'draft' },
  { id: 'p3', tag: 'pothole or surface defect', place: 'mass ave at marlborough st', confirmations: 41, cosigners: 12, recipient: 'public works', date: 'oct 28', status: 'acknowledged' },
  { id: 'p4', tag: 'blocked or missing lane', place: 'boylston st at clarendon st', confirmations: 22, cosigners: 5, recipient: 'btd', date: 'oct 3', status: 'in progress' },
  { id: 'p5', tag: 'debris', place: 'beacon st at charlesgate east', confirmations: 9, cosigners: 2, recipient: '311', date: 'sep 19', status: 'resolved' },
  { id: 'p6', tag: 'dangerous intersection', place: 'mass ave at beacon st', confirmations: 30, cosigners: 8, recipient: 'district 8 councilor', date: 'aug 30', status: 'closed without action' },
];

export const sampleNews: NewsEntry[] = [
  { date: 'nov 5', source: 'boston.com', headline: 'family of transportation planner killed in a bike crash addresses the city council', summary: 'speakers pressed for faster delivery of stalled street safety projects.' },
  { date: 'oct 9', source: 'boston globe', headline: 'city announces safety changes on tremont street' },
  { date: 'aug 12', source: 'streetsblog mass', headline: 'bike bureau wants to help riders report blocked bike lanes to city hall', summary: 'the app logged 570 boston-area blocked-lane reports in july.' },
  { date: 'jul 29', source: 'boston.com', headline: 'mayor wu unveils a street safety plan; advocates say it does not go far enough', summary: 'the plan commits to monthly vision zero dashboard updates.' },
];

export const sampleActivity: ActivityEntry[] = [
  { date: 'nov 6', text: 'new confirmation on mass ave at marlborough.' },
  { date: 'nov 5', text: 'a co-signer joined your draft on comm ave at gloucester.' },
  { date: 'oct 30', text: 'public works acknowledged your report on mass ave at marlborough.' },
  { date: 'oct 22', text: 'hazard at beacon st at charlesgate east marked resolved; confirm on your next ride?' },
];

export const sampleHazard: Hazard = {
  tag: 'pothole or surface defect',
  place: 'mass ave at marlborough st, northbound bike lane',
  count: 41,
  riders: 23,
  first: 'aug 14',
  last: 'nov 6',
  history: [
    { date: 'nov 6', text: 'you confirmed, jolt 1.9 g' },
    { date: 'nov 4', text: 'rider in back bay confirmed' },
    { date: 'oct 30', text: 'you confirmed, jolt 2.1 g' },
    { date: 'oct 12', text: 'you confirmed' },
    { date: 'aug 14 to oct 29', text: '37 additional confirmations from 21 riders' },
  ],
  reports: [
    { id: 'p3', tag: 'pothole or surface defect', place: 'mass ave at marlborough st', confirmations: 41, cosigners: 12, recipient: 'public works', date: 'oct 28', status: 'acknowledged' },
  ],
};

export const sampleStats: StatementEntry[] = [
  { text: 'in 2025, boston’s vision zero database recorded 256 crashes that injured a cyclist. no cyclist deaths were recorded that year.', source: 'boston globe, july 2026' },
  { text: 'boston committed to vision zero in 2015, with a goal of eliminating fatal and serious traffic crashes by 2030.', source: 'boston.com, july 2026' },
  { text: 'for fatal crashes involving people walking and biking in boston, 2021 to may 2026, massdot listed 55 and vision zero listed 44. merged, there were 63.', source: 'boston cyclists union, bcu labs crash map, 2026' },
  { text: 'one app logged 570 boston-area blocked bike lane reports in july 2026 alone, 330 of them inside boston.', source: 'streetsblog mass, august 12, 2026' },
];
