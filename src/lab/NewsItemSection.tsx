import { NewsItem } from '../components/NewsItem';
import { sampleNews } from '../data/fixtures';

export function NewsItemSection() {
  return (
    <div className="cl-pad cl-stack" style={{ gap: 12, alignItems: 'stretch' }}>
      {sampleNews.map((n, i) => (
        <NewsItem key={i} {...n} />
      ))}
    </div>
  );
}
