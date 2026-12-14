import type * as React from 'react';

/** a system alert (machine) or a rider confirmation (human) on a ride. */
export interface RideEvent { id: string; kind: 'alert' | 'confirm'; at: number; t: number; x: number; y: number; place: string; tag: string | null; shared: { count: number; tag: string } | null; readout: Readout; scan: number[] }
export interface Readout { speed: number; closest: number; bearing: string; jolt: number }
/** route in plate metres, cumulative distance, speed (km/h) and time (s) per point, events, lidar scans (decimetres per ray). */
export interface Ride { id: string; date: string; start: string; label: string; distanceKm: number; durationS: number; route: [number, number][]; cum: number[]; speed: number[]; t: number[]; events: RideEvent[]; scans: number[][]; rays: number; range: number; gridAngle: number }
/** plate geometry as svg path data in metres. */
export interface City { view: [number, number, number, number]; buildings: string; parks: string; water: string; bridges: string; streets: { name: string; kind: 'major' | 'minor'; a: [number, number]; b: [number, number] }[]; places: { name: string; at: [number, number]; angle?: number }[] }
export interface Report { id: string; tag: string; place: string; confirmations: number; cosigners: number; recipient: string; date: string; status: 'draft' | 'sent' | 'acknowledged' | 'in progress' | 'resolved' | 'closed without action' }

export interface TextLinkProps extends React.HTMLAttributes<HTMLElement> { href?: string; active?: boolean; quiet?: boolean; disabled?: boolean; children?: React.ReactNode }
export declare function TextLink(props: TextLinkProps): React.ReactElement;
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { children?: React.ReactNode }
export declare function Button(props: ButtonProps): React.ReactElement;
export interface TextInputProps { label?: string; value?: string; defaultValue?: string; onChange?: (value: string) => void; placeholder?: string; multiline?: boolean; rows?: number; id?: string }
export declare function TextInput(props: TextInputProps): React.ReactElement;
export interface OptionListProps { options: (string | { value: string; label: string })[]; value?: string | string[] | null; onChange?: (value: any) => void; multiple?: boolean; direction?: 'column' | 'row'; size?: 'ui' | 'small'; separator?: string; label?: string }
export declare function OptionList(props: OptionListProps): React.ReactElement;
export interface NavProps { active?: string; onNavigate?: (section: string) => void; items?: string[]; right?: React.ReactNode }
export declare function Nav(props: NavProps): React.ReactElement;
export interface KeyHintProps { children?: React.ReactNode }
export declare function KeyHint(props: KeyHintProps): React.ReactElement;
export interface SummaryListProps { items: { label: React.ReactNode; value: React.ReactNode }[] }
export declare function SummaryList(props: SummaryListProps): React.ReactElement;
export interface StatStripProps { items: { label: string; value: React.ReactNode; typical?: React.ReactNode }[] }
export declare function StatStrip(props: StatStripProps): React.ReactElement;
export interface MapPlateProps { city?: City; ride?: Ride | null; time?: number; onScrub?: (seconds: number) => void; selectedId?: string | null; onSelect?: (event: RideEvent) => void; layers?: { lidar?: boolean; speed?: boolean; heading?: boolean }; speedMode?: 'weight' | 'ramp'; focus?: { x: number; y: number; zoom?: number }; padding?: number; insetRight?: number; insetBottom?: number; plate?: 'light' | 'dark'; interactive?: boolean; labels?: boolean; showEvents?: boolean; height?: number | string }
export declare function MapPlate(props: MapPlateProps): React.ReactElement;
export interface MarkerProps { kind?: 'alert' | 'confirm' | 'hazard' | 'playhead'; x?: number; y?: number; count?: number; selected?: boolean; angle?: number; onClick?: () => void; title?: string }
export declare function Marker(props: MarkerProps): React.ReactElement;
export interface LidarSweepProps { scan?: number[]; rays?: number; range?: number; viewRange?: number; heading?: number; size?: number; closest?: boolean; scaleMeters?: number }
export declare function LidarSweep(props: LidarSweepProps): React.ReactElement;
export interface FilmstripProps { ride?: Ride; time?: number; onScrub?: (seconds: number) => void; selectedId?: string | null; onSelect?: (event: RideEvent) => void; noVideo?: boolean; hint?: boolean; thumbHeight?: number }
export declare function Filmstrip(props: FilmstripProps): React.ReactElement;
export interface PlaceholderFrameProps { seed?: number; width?: number; height?: number; vehicle?: 'near' | 'ahead'; detections?: boolean; noVideo?: boolean }
export declare function PlaceholderFrame(props: PlaceholderFrameProps): React.ReactElement;
export interface DuotoneProps { src: string; alt?: string; width?: number; height?: number; trueColor?: boolean; defaultTrueColor?: boolean; onToggle?: (trueColor: boolean) => void; toggle?: boolean }
export declare function Duotone(props: DuotoneProps): React.ReactElement;
export interface InspectorProps { children?: React.ReactNode; style?: React.CSSProperties }
export declare function Inspector(props: InspectorProps): React.ReactElement;
export interface RideSummaryProps { ride?: Ride; typical?: { alertsPerMi: number; confirmsPerMi: number; closest: number } }
export declare function RideSummary(props: RideSummaryProps): React.ReactElement;
export interface EventInspectorProps { event?: RideEvent; ride?: Ride; tag?: string | null; onTagChange?: (tag: string, event: RideEvent) => void; note?: string; onNoteChange?: (note: string) => void; onAction?: (action: string, event: RideEvent) => void; onScrub?: (seconds: number) => void; onOpenHazard?: (event: RideEvent) => void }
export declare function EventInspector(props: EventInspectorProps): React.ReactElement;
export interface SensorReadoutProps { readout?: Readout }
export declare function SensorReadout(props: SensorReadoutProps): React.ReactElement;
export interface RideListProps { rides?: { id: string; date: string; label: string; distanceKm: number; alerts: number; confirms: number }[]; currentId?: string; onSelect?: (ride: any) => void; uploading?: boolean; filter?: string; onFilterChange?: (value: string) => void }
export declare function RideList(props: RideListProps): React.ReactElement;
export interface ReportListProps { drafts?: Report[]; sent?: Report[]; sort?: string; onSort?: (sort: string) => void; onOpen?: (report: Report) => void }
export declare function ReportList(props: ReportListProps): React.ReactElement;
export interface ReportRowProps { report: Report; onClick?: (report: Report) => void }
export declare function ReportRow(props: ReportRowProps): React.ReactElement;
export interface HazardRecordProps { hazard?: { tag: string; place: string; count: number; riders: number; first: string; last: string; history: { date: string; text: string }[]; reports: Report[] }; onOpenReport?: (report: Report) => void }
export declare function HazardRecord(props: HazardRecordProps): React.ReactElement;
export interface NewsItemProps { date: string; source: string; headline: string; summary?: string; href?: string }
export declare function NewsItem(props: NewsItemProps): React.ReactElement;
export interface ActivityItemProps { date: string; children?: React.ReactNode; onClick?: () => void }
export declare function ActivityItem(props: ActivityItemProps): React.ReactElement;
export interface StatsFieldProps { title?: string; statements?: StatementProps[]; image?: string; imageAlt?: string }
export declare function StatsField(props: StatsFieldProps): React.ReactElement;
export interface StatementProps { text: string; source?: string }
export declare function Statement(props: StatementProps): React.ReactElement;
export interface EmptyLineProps { children?: React.ReactNode }
export declare function EmptyLine(props: EmptyLineProps): React.ReactElement;
export interface ProgressLineProps { value?: number }
export declare function ProgressLine(props: ProgressLineProps): React.ReactElement;

declare global {
  interface Window {
    CoLook: {
      TextLink: typeof TextLink; Button: typeof Button; TextInput: typeof TextInput; OptionList: typeof OptionList; Nav: typeof Nav; KeyHint: typeof KeyHint;
      SummaryList: typeof SummaryList; StatStrip: typeof StatStrip; MapPlate: typeof MapPlate; Marker: typeof Marker; LidarSweep: typeof LidarSweep;
      Filmstrip: typeof Filmstrip; PlaceholderFrame: typeof PlaceholderFrame; Duotone: typeof Duotone; Inspector: typeof Inspector; RideSummary: typeof RideSummary;
      EventInspector: typeof EventInspector; SensorReadout: typeof SensorReadout; RideList: typeof RideList; ReportList: typeof ReportList; ReportRow: typeof ReportRow;
      HazardRecord: typeof HazardRecord; NewsItem: typeof NewsItem; ActivityItem: typeof ActivityItem; StatsField: typeof StatsField; Statement: typeof Statement;
      EmptyLine: typeof EmptyLine; ProgressLine: typeof ProgressLine;
      /** time, position, scan and clock helpers for a ride. */
      rideKit: (ride: Ride) => { dur: number; total: number; posAt: (t: number) => { x: number; y: number; ang: number; speed: number; d: number }; clock: (t: number, secs?: boolean) => string; scanAt: (t: number) => number[]; headingGrid: (t: number) => number; events: RideEvent[] };
      /** sample content: the back bay plate, one ride, rides, reports, news, activity, a hazard, stats, tags. */
      sample: { city: City; ride: Ride; tags: string[]; rides: any[]; reports: Report[]; news: NewsItemProps[]; activity: { date: string; text: string }[]; hazard: HazardRecordProps['hazard']; stats: StatementProps[] };
    };
  }
}
