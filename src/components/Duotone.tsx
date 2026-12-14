import { useId, useState, type CSSProperties } from 'react';
import { cx } from '../lib/util';
import { TextLink } from './TextLink';
import './Duotone.css';

export interface DuotoneProps {
  src: string;
  alt?: string;
  width?: number;
  height?: number;
  trueColor?: boolean;
  defaultTrueColor?: boolean;
  onToggle?: (trueColor: boolean) => void;
  toggle?: boolean;
  className?: string;
  style?: CSSProperties;
}

const RAMP = ['#1d1d44', '#373377', '#4c5aa2', '#597ac1', '#8bcbf6', '#f6fcfe']; // brand-ok: the duotone filter table needs literal values; keep in step with tokens.json
const chan = (k: number) => RAMP.map((c) => (parseInt(c.slice(1 + 2 * k, 3 + 2 * k), 16) / 255).toFixed(4)).join(' ');

export function Duotone({ src, alt = '', width, height, trueColor, defaultTrueColor = false, onToggle, toggle = true, className, style }: DuotoneProps) {
  const id = 'duo' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const [tcState, setTc] = useState(defaultTrueColor);
  const tc = trueColor === undefined ? tcState : trueColor;
  const flip = () => {
    onToggle ? onToggle(!tc) : setTc(!tc);
  };
  return (
    <figure className={cx('cl-duo', className)} style={style}>
      <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
        <filter id={id} colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values="0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0 0 0 1 0" />
          <feComponentTransfer>
            <feFuncR type="table" tableValues={chan(0)} />
            <feFuncG type="table" tableValues={chan(1)} />
            <feFuncB type="table" tableValues={chan(2)} />
          </feComponentTransfer>
        </filter>
      </svg>
      <img src={src} alt={alt} width={width} height={height} style={{ filter: tc ? 'none' : `url(#${id})` }} />
      {toggle ? (
        <figcaption>
          <TextLink quiet onClick={flip}>
            {tc ? 'duotone' : 'true color'}
          </TextLink>
        </figcaption>
      ) : null}
    </figure>
  );
}
