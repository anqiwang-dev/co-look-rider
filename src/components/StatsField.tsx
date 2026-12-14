import type { CSSProperties } from 'react';
import type { StatementEntry } from '../data/types';
import { sampleStats } from '../data/fixtures';
import { cx } from '../lib/util';
import { Statement } from './Statement';
import './StatsField.css';

export interface StatsFieldProps {
  title?: string;
  statements?: StatementEntry[];
  /** a halftone figure anchored bottom-left, such as halftone-cyclist.png */
  image?: string;
  imageAlt?: string;
  className?: string;
  style?: CSSProperties;
}

export function StatsField({ title = 'stats by the numbers', statements = sampleStats, image, imageAlt = '', className, style }: StatsFieldProps) {
  return (
    <section className={cx('cl-stats', className)} style={style}>
      {image ? <img className="cl-stats__img" src={image} alt={imageAlt} /> : null}
      <div className="cl-stats__col">
        <p className="title cl-stats__title">{title}</p>
        {statements.map((s, i) => (
          <Statement key={i} text={s.text} source={s.source} />
        ))}
      </div>
    </section>
  );
}
