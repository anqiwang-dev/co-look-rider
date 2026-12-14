import { EmptyLine } from '../components/EmptyLine';

export function EmptyLineSection() {
  return (
    <div className="cl-pad cl-stack" style={{ gap: 8 }}>
      <EmptyLine>no rides yet. your first upload will appear here.</EmptyLine>
      <EmptyLine>no reports. confirm a hazard in a ride to start one.</EmptyLine>
      <EmptyLine>uploading from phone</EmptyLine>
    </div>
  );
}
