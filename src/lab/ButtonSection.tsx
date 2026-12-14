import { Button } from '../components/Button';
import { TextLink } from '../components/TextLink';

export function ButtonSection() {
  return (
    <div className="cl-pad cl-row-inline">
      <Button>send</Button>
      <TextLink>save draft</TextLink>
      <TextLink>export packet</TextLink>
      <TextLink>request co-signers</TextLink>
    </div>
  );
}
