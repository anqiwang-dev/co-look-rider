import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { sampleHazard, sampleReports, sampleRide } from '../data/fixtures';
import { rideKit } from '../data/rideKit';
import { Button } from '../components/Button';
import { TextLink } from '../components/TextLink';
import { TextInput } from '../components/TextInput';
import { EmptyLine } from '../components/EmptyLine';
import { MapPlate } from '../components/MapPlate';
import { PlaceholderFrame } from '../components/PlaceholderFrame';
import { LidarSweep } from '../components/LidarSweep';

/* screens 7 and 8: the composer reads like a letter at left, the evidence packet at right */
export function ReportDetail() {
  const navigate = useNavigate();
  const { reportId } = useParams();
  const report = sampleReports.find((r) => r.id === reportId) || sampleReports[0];
  const kit = rideKit(sampleRide);
  const ev = sampleRide.events.find((e) => e.shared) || sampleRide.events[7];
  const resolved = report.status === 'resolved';
  const [recipient, setRecipient] = useState(report.recipient);
  const [subject, setSubject] = useState(`${report.tag}, ${report.place}`);
  const [body, setBody] = useState(
    `to ${report.recipient}.\n\nsince august, ${report.confirmations} separate rider confirmations have recorded a recurring ${report.tag} at ${report.place}. the attached packet holds camera stills, the lidar geometry of the obstruction and the confirmation record. we ask that the location be inspected and corrected.\n\nthis draft was prepared from fixture data for a harvard mde studio project and has not been sent to any city office.`,
  );
  const [exported, setExported] = useState(false);

  const exportPacket = () => {
    const geo = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [sampleHazard.lon ?? -71.088, sampleHazard.lat ?? 42.3502] },
          properties: { tag: report.tag, place: report.place, confirmations: report.confirmations, note: 'fixture data, harvard mde studio project' },
        },
      ],
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(geo)], { type: 'application/geo+json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `co-look-${report.id}.geojson`;
    a.click();
    URL.revokeObjectURL(url);
    setExported(true);
  };

  return (
    <div className="cl-page">
      <p style={{ marginBottom: 24 }}>
        <TextLink quiet onClick={() => navigate('/reports')}>
          reports
        </TextLink>
        <span className="small" style={{ color: 'var(--ink-muted)', marginLeft: 16 }}>
          {report.status} · {report.date}
        </span>
      </p>
      <div className="cl-letter">
        <div className="cl-stack" style={{ gap: 20 }}>
          <p className="small" style={{ color: 'var(--ink-muted)' }}>
            fixture. sample data for studio review; nothing here has been sent to a city office.
          </p>
          <TextInput label="to" value={recipient} onChange={setRecipient} />
          <TextInput label="subject" value={subject} onChange={setSubject} />
          <TextInput label="body" multiline rows={9} value={body} onChange={setBody} />
          <div>
            <p className="small" style={{ color: 'var(--ink-muted)', marginBottom: 4 }}>
              signed
            </p>
            <p className="ui-strong">roman</p>
            {report.cosigners > 0 ? (
              <p className="small" style={{ color: 'var(--ink-muted)' }}>
                co-signed by {report.cosigners} {report.cosigners === 1 ? 'rider' : 'riders'} in back bay
              </p>
            ) : null}
          </div>
          <div className="cl-row-inline" style={{ marginTop: 8 }}>
            <Button>send</Button>
            <TextLink>save draft</TextLink>
            <TextLink onClick={exportPacket}>export packet</TextLink>
            <TextLink>request co-signers</TextLink>
            <TextLink>mark private</TextLink>
          </div>
          {exported ? <EmptyLine>packet exported as geojson. the pdf export arrives with the print stylesheet.</EmptyLine> : null}
        </div>
        <div className="cl-stack" style={{ gap: 20 }}>
          <MapPlate height={220} style={{ alignSelf: 'stretch' }} focus={{ x: ev.x, y: ev.y, zoom: 2.4 }} interactive={false} labels={false} time={ev.t} selectedId={ev.id} />
          {resolved ? (
            <div className="cl-row-inline" style={{ gap: 16 }}>
              <div className="cl-stack" style={{ gap: 4 }}>
                <PlaceholderFrame seed={12} width={200} height={112} vehicle="near" />
                <p className="cl-caption">before, {report.date}</p>
              </div>
              <div className="cl-stack" style={{ gap: 4 }}>
                <PlaceholderFrame seed={27} width={200} height={112} />
                <p className="cl-caption">after, confirmed clear on a later ride</p>
              </div>
            </div>
          ) : (
            <div className="cl-row-inline" style={{ gap: 16 }}>
              <div className="cl-stack" style={{ gap: 4 }}>
                <PlaceholderFrame seed={Math.floor(ev.t / 4) + 1} width={200} height={112} vehicle="near" />
                <p className="cl-caption">{kit.clock(ev.t)}</p>
              </div>
              <div className="cl-stack" style={{ gap: 4 }}>
                <PlaceholderFrame seed={Math.floor(ev.t / 4) + 3} width={200} height={112} vehicle="ahead" />
                <p className="cl-caption">{kit.clock(ev.t + 9)}</p>
              </div>
            </div>
          )}
          <div className="cl-stack" style={{ gap: 4 }}>
            <p className="small" style={{ color: 'var(--ink-muted)' }}>
              confirmations
            </p>
            <p className="ui">
              yours on nov 6, oct 30 and oct 12. <b className="ui-strong">{Math.max(0, report.confirmations - 3)}</b> additional confirmations between aug 14 and nov 6.
            </p>
          </div>
          <div className="cl-stack" style={{ gap: 4 }}>
            <p className="small" style={{ color: 'var(--ink-muted)' }}>
              lidar geometry at the obstruction
            </p>
            <LidarSweep scan={ev.scan} rays={sampleRide.rays} range={sampleRide.range} heading={kit.headingGrid(ev.t)} size={132} />
          </div>
        </div>
      </div>
    </div>
  );
}
