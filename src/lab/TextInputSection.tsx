import { TextInput } from '../components/TextInput';

export function TextInputSection() {
  return (
    <div className="cl-pad cl-stack" style={{ maxWidth: 420 }}>
      <TextInput placeholder="add a note" />
      <TextInput label="subject" defaultValue="vehicles parked in the comm ave bike lane at gloucester st" />
      <TextInput label="body" multiline rows={2} defaultValue="fourteen riders have confirmed this obstruction since september." />
    </div>
  );
}
