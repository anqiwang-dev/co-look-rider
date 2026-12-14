import { useState } from 'react';
import { OptionList } from '../components/OptionList';
import { TAGS } from '../data/tags';

export function OptionListSection() {
  const [tag, setTag] = useState<string>('vehicle in bike lane');
  const [layers, setLayers] = useState<string[]>(['lidar sweep']);
  const [sort, setSort] = useState<string>('by date');
  return (
    <div className="cl-pad" style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: '8px 48px' }}>
      <div className="cl-stack">
        <p className="small" style={{ color: 'var(--ink-muted)' }}>
          what was it
        </p>
        <OptionList options={TAGS} value={tag} onChange={setTag} label="tag" />
      </div>
      <div className="cl-stack">
        <OptionList direction="row" multiple options={['lidar sweep', 'speed', 'heading']} value={layers} onChange={setLayers} label="layers" />
        <OptionList direction="row" size="small" separator="·" options={['by date', 'by confirmations', 'by status']} value={sort} onChange={setSort} label="sort" />
      </div>
    </div>
  );
}
