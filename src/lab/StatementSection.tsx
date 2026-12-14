import { Statement } from '../components/Statement';
import { sampleStats } from '../data/fixtures';

export function StatementSection() {
  return (
    <div className="cl-pad" style={{ maxWidth: 460 }}>
      <Statement text={sampleStats[1].text} source={sampleStats[1].source} />
    </div>
  );
}
