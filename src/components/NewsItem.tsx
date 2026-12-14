import { cx } from '../lib/util';
import './NewsItem.css';

export interface NewsItemProps {
  date: string;
  source: string;
  headline: string;
  summary?: string;
  href?: string;
  className?: string;
}

export function NewsItem({ date, source, headline, summary, href, className }: NewsItemProps) {
  return (
    <article className={cx('cl-news', className)}>
      <span className="cl-news__date">{date}</span>
      <span className="cl-news__src">{source}</span>
      <span className="cl-news__body">
        {href ? (
          <a className="cl-link" href={href} target="_blank" rel="noreferrer">
            {headline}
          </a>
        ) : (
          <b>{headline}</b>
        )}
        {summary ? <span className="cl-news__sum">{summary}</span> : null}
      </span>
    </article>
  );
}
