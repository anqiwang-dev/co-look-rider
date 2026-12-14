import { useSearchParams } from 'react-router-dom';
import { ReportMap, SendSet } from './ReportFlow';
import { ReportBatch } from './ReportBatch';
import { PlReview } from '../pl/PlReview';
import { PlReports } from '../pl/PlReports';

/* the report tab and its two ways to the city live in ReportFlow.tsx; reporting from a ride
   (or by hand) is one screen in ReportBatch.tsx (anqi's call, nov 29: recommended reports
   already ticked, a tap on the map adds one more, the kind from a list, several at once).
   this file routes between them. */

export function ReportHazard() {
  const [q] = useSearchParams();
  // reporting is one screen now (nov 29): from a ride, with its recommendations, or by hand
  // keyed, so moving from one ride's screen to another's starts fresh
  // from a ride: the palantir version's review (dec 14); one moment from the street view
  // still opens the batch screen on it
  if (q.get('ride') && !q.get('event')) return <PlReview key={q.get('ride')!} rideId={q.get('ride')!} />;
  if (q.get('ride')) return <ReportBatch key={`${q.get('ride')}/${q.get('event') || ''}`} rideId={q.get('ride')} focus={q.get('event')} />;
  if (q.get('manual')) return <ReportBatch key="manual" rideId={null} />;
  if (q.get('send')) return <SendSet channel={q.get('send') === 'email' ? 'email' : 'dashboard'} ids={(q.get('ids') || '').split(',').filter(Boolean)} />;
  // the old map-first screen keeps choose-which and the letters; the tab opens on the
  // palantir version's status screen
  if (q.get('classic') || q.get('saved') || q.get('show') || q.get('undone')) return <ReportMap />;
  return <PlReports key={q.get('sent') || 'reports'} />;
}


