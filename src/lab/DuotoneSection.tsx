import { Duotone } from '../components/Duotone';

export function DuotoneSection() {
  return (
    <div className="cl-pad cl-row-inline" style={{ gap: 32, alignItems: 'flex-start' }}>
      <Duotone src="/imagery/illustration.png" alt="rider drawing" width={340} />
      <Duotone src="/imagery/brakes.png" alt="brakes" width={440} />
    </div>
  );
}
