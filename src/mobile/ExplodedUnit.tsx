import { useEffect, useRef, useState } from 'react';
import type * as React from 'react';
import { cx } from '../lib/util';

/* know your device: the team's hand sketch of the unit (public/imagery/schematic.png,
   cut into parts in public/device/) pulled apart. the parts start stacked as they sit in
   the printed case, lidar on top and the power bank at the bottom, then lift apart, and a
   line and a label draw in for each. white line on feature ground, as the design system
   places the schematic. every figure comes from unit/HARDWARE.md and
   lidar/enclosure/ENCLOSURE.md; the coin buzzers in the sketch were never wired, so they
   are left out. anqi's call: the exploded view is part of the design. */

interface Part {
  id: string;
  src: string;
  /** exploded position and width, in the 390 x 600 drawing */
  x: number;
  y: number;
  w: number;
  ratio: number;
  /** where it sits when stacked in the case */
  ax: number;
  ay: number;
  /** leader line from the part to its label */
  from: [number, number];
  label: { y: number; name: string; lines: string[] };
}

const PARTS: Part[] = [
  { id: 'lidar', src: '/device/lidar.png', x: 24, y: 24, w: 124, ratio: 221 / 282, ax: 56, ay: 150, from: [148, 62], label: { y: 44, name: 'lidar', lines: ['turns 10 times a second', 'sees 12 m all around'] } },
  { id: 'pi', src: '/device/pi.png', x: 16, y: 160, w: 156, ratio: 210 / 360, ax: 30, ay: 232, from: [172, 186], label: { y: 168, name: 'computer', lines: ['raspberry pi 5', 'every sensor, one clock'] } },
  { id: 'camera', src: '/device/camera.png', x: 182, y: 176, w: 38, ratio: 115 / 95, ax: 150, ay: 246, from: [220, 205], label: { y: 222, name: 'camera', lines: ['25 frames a second', 'spots cars on the chip'] } },
  { id: 'gps', src: '/device/gps.png', x: 116, y: 286, w: 52, ratio: 146 / 115, ax: 92, ay: 262, from: [168, 300], label: { y: 290, name: 'gps', lines: ['where you are,', 'once a second'] } },
  { id: 'imu', src: '/device/imu.png', x: 28, y: 330, w: 72, ratio: 99 / 153, ax: 50, ay: 270, from: [100, 356], label: { y: 352, name: 'motion sensor', lines: ['bumps and tilt,', '50 times a second'] } },
  { id: 'battery', src: '/device/battery.png', x: 16, y: 402, w: 176, ratio: 313 / 456, ax: 22, ay: 300, from: [192, 440], label: { y: 430, name: 'power bank', lines: ['slides into the base,', 'ports out the front'] } },
];

const LABEL_X = 236;

export function ExplodedUnit({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);

  // pull it apart once it is on screen
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => {
      if (e[0]?.isIntersecting) setSeen(true);
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!seen) return;
    const id = window.setTimeout(() => setOpen(true), 450);
    return () => window.clearTimeout(id);
  }, [seen]);

  const replay = () => {
    setOpen(false);
    window.setTimeout(() => setOpen(true), 1100);
  };

  return (
    <div ref={ref} className={cx('cl-x', open && 'cl-x--open', className)}>
      <svg viewBox="0 0 390 600" className="cl-x__svg" role="img" aria-label="the co-look unit pulled apart: lidar, computer, camera, gps, motion sensor, power bank and the two buttons">
        {PARTS.map((p, i) => (
          <g key={p.id} className="cl-x__part" style={{ transform: open ? 'none' : `translate(${p.ax - p.x}px, ${p.ay - p.y}px)`, transitionDelay: open ? `${i * 70}ms` : '0ms' }}>
            <image href={p.src} x={p.x} y={p.y} width={p.w} height={p.w * p.ratio} />
          </g>
        ))}
        {PARTS.map((p, i) => (
          <g key={p.id + '-label'} className="cl-x__label" style={{ '--d': `${700 + i * 90}ms` } as React.CSSProperties}>
            <path className="cl-x__lead" pathLength={1} d={`M${p.from[0] + 6} ${p.from[1]} L${LABEL_X - 8} ${p.label.y - 4}`} />
            <text x={LABEL_X} y={p.label.y} className="cl-x__name">
              {p.label.name}
            </text>
            {p.label.lines.map((l, k) => (
              <text key={k} x={LABEL_X} y={p.label.y + 15 + k * 14} className="cl-x__line">
                {l}
              </text>
            ))}
          </g>
        ))}
        {/* the two buttons on the bar, drawn in the same hand */}
        <g className="cl-x__label cl-x__buttons" style={{ '--d': '1300ms' } as React.CSSProperties}>
          <path className="cl-x__draw" pathLength={1} d="M14 566 H196" />
          <path className="cl-x__draw" pathLength={1} d="M40 566 v-12 h22 v12 M140 566 v-12 h22 v12" />
          <text x={51} y={586} textAnchor="middle" className="cl-x__line">
            left
          </text>
          <text x={151} y={586} textAnchor="middle" className="cl-x__line">
            right
          </text>
          <path className="cl-x__lead" pathLength={1} d={`M202 560 L${LABEL_X - 8} 556`} />
          <text x={LABEL_X} y={560} className="cl-x__name">
            two buttons
          </text>
          <text x={LABEL_X} y={575} className="cl-x__line">
            left: hold to record
          </text>
          <text x={LABEL_X} y={589} className="cl-x__line">
            right: press to flag
          </text>
        </g>
      </svg>
      <button type="button" className="cl-x__replay" onClick={replay}>
        put it back together
      </button>
    </div>
  );
}
