import { useNavigate } from 'react-router-dom';
import { sampleActivity, sampleNews } from '../data/fixtures';
import { NewsItem } from '../components/NewsItem';
import { ActivityItem } from '../components/ActivityItem';

/* screen 9: two dated ledgers, city and policy, then activity on my hazards */
export function NewsPage() {
  const navigate = useNavigate();
  const open = (text: string) => {
    if (text.includes('draft') || text.includes('report')) navigate('/reports/p1');
    else navigate('/hazards/h-mass-marlborough-pothole');
  };
  return (
    <div className="cl-page" style={{ maxWidth: 820 }}>
      <section className="cl-stack" style={{ gap: 12, alignItems: 'stretch' }}>
        <p className="subheading">city and policy</p>
        {sampleNews.map((n, i) => (
          <NewsItem key={i} {...n} />
        ))}
      </section>
      <section className="cl-stack" style={{ gap: 8, alignItems: 'stretch', marginTop: 48 }}>
        <p className="subheading">activity on my hazards</p>
        {sampleActivity.map((a, i) => (
          <ActivityItem key={i} date={a.date} onClick={() => open(a.text)}>
            {a.text}
          </ActivityItem>
        ))}
      </section>
    </div>
  );
}
