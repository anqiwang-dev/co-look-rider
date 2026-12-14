import { ProgressLine } from '../components/ProgressLine';

export function ProgressLineSection() {
  return (
    <div className="cl-stack" style={{ padding: '0 0 24px', gap: 24 }}>
      <ProgressLine value={0.42} />
      <ProgressLine />
      <p className="cl-caption" style={{ padding: '0 32px' }}>
        determinate at 42%, then indeterminate. a hairline at the top edge; no spinners.
      </p>
    </div>
  );
}
