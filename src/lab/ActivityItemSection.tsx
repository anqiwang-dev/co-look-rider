import { ActivityItem } from '../components/ActivityItem';
import { sampleActivity } from '../data/fixtures';

export function ActivityItemSection() {
  return (
    <div className="cl-pad cl-stack" style={{ gap: 8, alignItems: 'stretch' }}>
      {sampleActivity.map((a, i) => (
        <ActivityItem key={i} date={a.date}>
          {a.text}
        </ActivityItem>
      ))}
    </div>
  );
}
