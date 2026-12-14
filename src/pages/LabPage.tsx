import type { ReactNode } from 'react';
import { TextLinkSection } from '../lab/TextLinkSection';
import { ButtonSection } from '../lab/ButtonSection';
import { OptionListSection } from '../lab/OptionListSection';
import { TextInputSection } from '../lab/TextInputSection';
import { NavSection } from '../lab/NavSection';
import { KeyHintSection } from '../lab/KeyHintSection';
import { SummaryListSection } from '../lab/SummaryListSection';
import { StatStripSection } from '../lab/StatStripSection';
import { MapPlateSection } from '../lab/MapPlateSection';
import { LeafletPlateSection } from '../lab/LeafletPlateSection';
import { MarkerSection } from '../lab/MarkerSection';
import { LidarSweepSection } from '../lab/LidarSweepSection';
import { FilmstripSection } from '../lab/FilmstripSection';
import { PlaceholderFrameSection } from '../lab/PlaceholderFrameSection';
import { DuotoneSection } from '../lab/DuotoneSection';
import { InspectorSection } from '../lab/InspectorSection';
import { RideSummarySection } from '../lab/RideSummarySection';
import { EventInspectorSection } from '../lab/EventInspectorSection';
import { SensorReadoutSection } from '../lab/SensorReadoutSection';
import { RideListSection } from '../lab/RideListSection';
import { ReportListSection } from '../lab/ReportListSection';
import { ReportRowSection } from '../lab/ReportRowSection';
import { HazardRecordSection } from '../lab/HazardRecordSection';
import { NewsItemSection } from '../lab/NewsItemSection';
import { ActivityItemSection } from '../lab/ActivityItemSection';
import { StatsFieldSection } from '../lab/StatsFieldSection';
import { StatementSection } from '../lab/StatementSection';
import { EmptyLineSection } from '../lab/EmptyLineSection';
import { ProgressLineSection } from '../lab/ProgressLineSection';

/* one section per ported component, in the reference lab's order */
const SECTIONS: { id: string; node: ReactNode }[] = [
  { id: 'textlink', node: <TextLinkSection /> },
  { id: 'button', node: <ButtonSection /> },
  { id: 'optionlist', node: <OptionListSection /> },
  { id: 'textinput', node: <TextInputSection /> },
  { id: 'nav', node: <NavSection /> },
  { id: 'keyhint', node: <KeyHintSection /> },
  { id: 'summarylist', node: <SummaryListSection /> },
  { id: 'statstrip', node: <StatStripSection /> },
  { id: 'mapplate', node: <MapPlateSection /> },
  { id: 'leafletplate', node: <LeafletPlateSection /> }, // brand-ok: the engine's section name; no tiles are used anywhere
  { id: 'marker', node: <MarkerSection /> },
  { id: 'lidarsweep', node: <LidarSweepSection /> },
  { id: 'filmstrip', node: <FilmstripSection /> },
  { id: 'placeholderframe', node: <PlaceholderFrameSection /> },
  { id: 'duotone', node: <DuotoneSection /> },
  { id: 'inspector', node: <InspectorSection /> },
  { id: 'ridesummary', node: <RideSummarySection /> },
  { id: 'eventinspector', node: <EventInspectorSection /> },
  { id: 'sensorreadout', node: <SensorReadoutSection /> },
  { id: 'ridelist', node: <RideListSection /> },
  { id: 'reportlist', node: <ReportListSection /> },
  { id: 'reportrow', node: <ReportRowSection /> },
  { id: 'hazardrecord', node: <HazardRecordSection /> },
  { id: 'newsitem', node: <NewsItemSection /> },
  { id: 'activityitem', node: <ActivityItemSection /> },
  { id: 'statsfield', node: <StatsFieldSection /> },
  { id: 'statement', node: <StatementSection /> },
  { id: 'emptyline', node: <EmptyLineSection /> },
  { id: 'progressline', node: <ProgressLineSection /> },
];

export function LabPage() {
  return (
    <div style={{ padding: '0 0 64px' }}>
      <div className="cl-pad cl-stack" style={{ gap: 4 }}>
        <p className="heading">co-look lab</p>
        <p className="small" style={{ color: 'var(--ink-muted)' }}>
          each ported component in the states shown in design/reference/lab, in the current plate.
        </p>
        <p className="cl-row-inline small" style={{ color: 'var(--ink-muted)' }}>
          {SECTIONS.map((s) => (
            <a key={s.id} href={'#' + s.id} style={{ color: 'var(--ink-muted)' }}>
              {s.id}
            </a>
          ))}
        </p>
      </div>
      {SECTIONS.map((s) => (
        <section key={s.id} id={s.id}>
          <p className="subheading" style={{ padding: '24px 32px 0' }}>
            {s.id}
          </p>
          {s.node}
        </section>
      ))}
    </div>
  );
}
