/* the shapes shared with the bike unit. source of truth: docs/data-contract.md and design/reference/index.d.ts. */

/* ---------------- a ride as the app uses it ---------------- */

export interface Readout {
  speed: number;
  closest: number;
  bearing: string;
  jolt: number;
}

/** a system alert (machine) or a rider confirmation (human) on a ride. */
export interface RideEvent {
  id: string;
  kind: 'alert' | 'confirm';
  /** fraction of total ride distance, 0 to 1 */
  at: number;
  /** seconds since ride start */
  t: number;
  /** plate metres */
  x: number;
  y: number;
  place: string;
  tag: string | null;
  /** filled from the hazard store, never from other riders' raw data */
  shared: { count: number; tag: string } | null;
  readout: Readout;
  /** decimetres per ray, 0 for no return */
  scan: number[];
}

/** route in plate metres, cumulative distance, speed (km/h) and time (s) per point, events, lidar scans. */
export interface Ride {
  id: string;
  date: string;
  start: string;
  label: string;
  distanceKm: number;
  durationS: number;
  route: [number, number][];
  cum: number[];
  speed: number[];
  t: number[];
  events: RideEvent[];
  /** evenly spaced scans along the ride for the map's lidar layer */
  scans: number[][];
  rays: number;
  range: number;
  /** only for the schematic plate; real plates use 0 and absolute bearings */
  gridAngle: number;
  /** footage frames written by the importer; absent on the schematic fixture */
  media?: { stills: { id: string; src: string }[]; thumbs: string[] };
  /** 2 hz imu trace: peak linear-accel magnitude (g) and tilt (degrees) */
  imuTrace?: { t: number[]; g: number[]; roll?: number[]; pitch?: number[] };
  /** granular waterfall from the raw scans: 1 s columns x 3 degree rays,
   *  nearest return per cell in decimetres, 0 for none */
  lidarGram?: { dt: number; rays: number; grid: number[][] };
  /** on-chip detections; boxes are [x, y, w, h] in sensor frame pixels */
  detections?: { t: number; d: { label: string; conf: number; box: [number, number, number, number] }[] }[];
  /** offline perception (yolo + bytetrack at import): persistent tracks,
   *  boxes are [t, x, y, w, h, conf] in display-frame pixels */
  tracks?: { model: string; space: string; tracks: { id: number; cls: string; boxes: [number, number, number, number, number, number][] }[] };
  /** camera mounting rotation in degrees; the footage is stored unrotated */
  cameraRotationDeg?: number;
}

/* ---------------- plate geometry ---------------- */

export interface CityStreet {
  name: string;
  kind: 'major' | 'minor';
  a: [number, number];
  b: [number, number];
}

export interface CityPlace {
  name: string;
  at: [number, number];
  size?: string;
  angle?: number;
}

/** plate geometry as svg path data in metres. */
export interface City {
  view: [number, number, number, number];
  unit?: string;
  gridAngle?: number;
  /** true for the drawn back bay plate; production plates are surveyed footprints */
  schematic?: boolean;
  /** shown in the map's bottom-left notch; required when the plate uses openstreetmap data */
  attribution?: string;
  /** the wgs84 bounding box the plate was built from; anchors real rides to plate metres */
  geo?: { south: number; west: number; north: number; east: number };
  buildings: string;
  parks: string;
  water: string;
  /** the city's own ground: cambridge and the back bay piece; the rest of the plate is drawn as outside (dec 14, late) */
  land?: string;
  bridges: string;
  streets: CityStreet[];
  places: CityPlace[];
}

/* ---------------- hazards and reports ---------------- */

export type ReportStatus = 'draft' | 'sent' | 'acknowledged' | 'in progress' | 'resolved' | 'closed without action';

export interface Report {
  id: string;
  tag: string;
  place: string;
  confirmations: number;
  cosigners: number;
  recipient: string;
  date: string;
  status: ReportStatus;
}

/** a shared, geolocated record aggregating confirmations across riders. counts only, never identities. */
export interface Hazard {
  id?: string;
  lat?: number;
  lon?: number;
  tag: string;
  place: string;
  count: number;
  /** distinct riders; the app never exposes which */
  riders: number;
  first: string;
  last: string;
  status?: ReportStatus;
  history: { date: string; text: string }[];
  reports: Report[];
}

/* ---------------- lists and ledgers ---------------- */

export interface RideListItem {
  id: string;
  date: string;
  label: string;
  distanceKm: number;
  alerts: number;
  confirms: number;
}

export interface NewsEntry {
  date: string;
  source: string;
  headline: string;
  summary?: string;
  href?: string;
}

export interface ActivityEntry {
  date: string;
  text: string;
}

export interface StatementEntry {
  text: string;
  source?: string;
}

/* ---------------- a ride as stored (what the logger produces; parsed in phase 8) ---------------- */

/** one gps fix. t is seconds since startedAt; speed m/s; heading degrees clockwise from true north. */
export interface TrackFix {
  t: number;
  lat: number;
  lon: number;
  speed: number;
  heading: number;
}

/** closest metres, bearing degrees relative to heading (negative left), jolt g from the imu. */
export interface StoredEvent {
  id: string;
  kind: 'alert' | 'confirm';
  t: number;
  cause?: string;
  closest?: number;
  bearing?: number;
  jolt?: number;
}

/** ride.json in the ride folder; scans, video and detections ride alongside as files. */
export interface RideFile {
  id: string;
  unit: string;
  startedAt: string;
  track: TrackFix[];
  events: StoredEvent[];
  imu?: { rate: number; file: string };
  video?: { file: string; offset: number };
  calibration?: { camera_rotation_deg?: number; lidar_yaw_deg?: number; imu_ref?: number[] | null };
}
