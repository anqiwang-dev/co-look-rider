import { PlaceholderFrame } from '../components/PlaceholderFrame';

export function PlaceholderFrameSection() {
  return (
    <div className="cl-pad cl-row-inline" style={{ gap: 16 }}>
      <PlaceholderFrame seed={3} width={192} height={108} />
      <PlaceholderFrame seed={9} width={192} height={108} vehicle="near" />
      <PlaceholderFrame seed={14} width={192} height={108} vehicle="ahead" detections />
      <PlaceholderFrame width={192} height={108} noVideo />
    </div>
  );
}
