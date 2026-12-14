import { TextLink } from '../components/TextLink';

export function TextLinkSection() {
  return (
    <div className="cl-pad cl-stack">
      <div className="cl-row-inline">
        <TextLink>confirm</TextLink>
        <TextLink>dismiss as false alert</TextLink>
        <TextLink>add to report</TextLink>
        <TextLink active>rides</TextLink>
        <TextLink quiet>true color</TextLink>
        <TextLink disabled>send later</TextLink>
      </div>
      <p className="cl-caption">default · active · quiet · disabled. hover moves to link-hover with a highlight underline.</p>
    </div>
  );
}
