import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Ride, RideEvent } from '../data/types';
import { rideKit } from '../data/rideKit';
import { sampleRide } from '../data/fixtures';
import { cx, clamp } from '../lib/util';
import { useSize } from '../lib/useSize';
import { PlaceholderFrame } from './PlaceholderFrame';
import { KeyHint } from './KeyHint';
import './Filmstrip.css';

export interface FilmstripProps {
  ride?: Ride;
  time?: number;
  onScrub?: (seconds: number) => void;
  selectedId?: string | null;
  onSelect?: (event: RideEvent) => void;
  noVideo?: boolean;
  hint?: boolean;
  thumbHeight?: number;
  /** the small speed line over the thumbnails; off when a speed row renders below */
  speedLine?: boolean;
  className?: string;
}

export function Filmstrip({ ride = sampleRide, time = 0, onScrub, selectedId, onSelect, noVideo, hint = true, thumbHeight = 72, speedLine = true, className }: FilmstripProps) {
  const kit = rideKit(ride);
  const ref = useRef<HTMLDivElement>(null);
  const size = useSize(ref, { w: 960, h: 184 });
  const W = Math.max(200, size.w);
  const dur = kit.dur;
  const thumbW = Math.round((thumbHeight * 16) / 9);
  const gap = 2;
  const n = Math.max(1, Math.floor((W + gap) / (thumbW + gap)));
  const tw = (W - gap * (n - 1)) / n;
  const xt = (t: number) => (clamp(t, 0, dur) / dur) * W;
  const tx = (x: number) => (clamp(x, 0, W) / W) * dur;
  const TRACK = 30;
  const TOP = TRACK + 4;
  const BOT = TOP + thumbHeight;
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [hinted, setHinted] = useState(false);
  const tRef = useRef(time);
  tRef.current = time;
  useEffect(() => {
    if (!playing) return;
    let raf: number;
    let last = performance.now();
    const step = (now: number) => {
      const nt = tRef.current + (now - last) / 1000;
      last = now;
      if (nt >= dur) {
        setPlaying(false);
        onScrub && onScrub(dur);
        return;
      }
      onScrub && onScrub(nt);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, dur]);
  const evs = kit.events;
  const jump = (dir: number) => {
    const e = dir > 0 ? kit.nextEvent(time) : kit.prevEvent(time);
    if (e) {
      onScrub && onScrub(e.t);
      onSelect && onSelect(e);
    }
  };
  const onKey = (e: React.KeyboardEvent) => {
    setHinted(true);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const d = e.key === 'ArrowRight' ? 1 : -1;
      if (e.shiftKey) jump(d);
      else onScrub && onScrub(clamp(time + d, 0, dur));
    } else if (e.key === 'j') jump(-1);
    else if (e.key === 'k') jump(1);
    else if (e.key === ' ') {
      e.preventDefault();
      setPlaying((p) => !p);
    }
  };
  const drag = useRef(false);
  const local = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return e.clientX - r.left;
  };
  const down = (e: React.PointerEvent<SVGSVGElement>) => {
    const tick = e.target instanceof Element ? e.target.closest('[data-ev]') : null;
    if (tick) {
      const ev = evs.find((x) => x.id === tick.getAttribute('data-ev'));
      if (ev) {
        onScrub && onScrub(ev.t);
        onSelect && onSelect(ev);
      }
      return;
    }
    drag.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onScrub && onScrub(tx(local(e)));
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const x = local(e);
    setHoverX(x);
    if (drag.current && onScrub) onScrub(tx(x));
  };
  const up = () => {
    drag.current = false;
  };

  const frames = ride.media?.thumbs;
  const frameAt = (tm: number) => (frames && frames.length ? frames[clamp(Math.round((tm / dur) * frames.length - 0.5), 0, frames.length - 1)] : null);
  const thumbs: ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const tm = ((i + 0.5) / n) * dur;
    const src = frameAt(tm);
    thumbs.push(
      <g key={i} transform={`translate(${i * (tw + gap)},${TOP})`}>
        {src ? (
          <image href={src} width={tw} height={thumbHeight} preserveAspectRatio="xMidYMid slice" />
        ) : (
          <PlaceholderFrame seed={Math.floor(tm / 4) + 1} width={tw} height={thumbHeight} noVideo={noVideo} />
        )}
      </g>,
    );
  }
  const ticks = evs.map((ev) => {
    const x = xt(ev.t);
    const conf = ev.kind === 'confirm';
    const sel = ev.id === selectedId;
    const len = conf ? 16 : 8;
    return (
      <g key={ev.id} data-ev={ev.id} className="cl-tick-g">
        <rect x={x - 5} y={0} width={10} height={TRACK} className="cl-tick-hit" />
        <line x1={x} y1={TRACK - len} x2={x} y2={TRACK} className={cx(conf ? 'cl-tick-confirm' : 'cl-tick-alert', sel && 'cl-tick--selected')} />
        {ev.shared ? (
          <text x={x + 4} y={TRACK - 9} className="cl-tick-num">
            {ev.shared.count}
          </text>
        ) : null}
      </g>
    );
  });
  // speed line laid over the thumbnails
  const sp: string[] = [];
  const stepN = Math.max(1, Math.floor(ride.t.length / 240));
  for (let i = 0; i < ride.t.length; i += stepN) sp.push(xt(ride.t[i]).toFixed(1) + ' ' + (BOT - 6 - ((ride.speed[i] - 6) / 20) * (thumbHeight - 12)).toFixed(1));
  const labels: ReactNode[] = [];
  const every = dur > 1200 ? 300 : dur > 480 ? 120 : 60;
  for (let s = 0; s <= dur; s += every)
    labels.push(
      <text key={s} x={xt(s)} y={BOT + 14} textAnchor={s === 0 ? 'start' : 'middle'} className="cl-film-time">
        {kit.clock(s, false)}
      </text>,
    );
  const px = xt(time);
  const hoverT = hoverX == null ? null : tx(hoverX);
  return (
    <div
      className={cx('cl-film', className)}
      ref={ref}
      tabIndex={0}
      onKeyDown={onKey}
      aria-label="ride filmstrip"
      role="slider"
      aria-valuemin={0}
      aria-valuemax={Math.round(dur)}
      aria-valuenow={Math.round(time)}
      aria-valuetext={kit.clock(time)}
    >
      <svg width={W} height={BOT + 22} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={() => setHoverX(null)}>
        <g>{thumbs}</g>
        {speedLine ? <polyline points={sp.join(' ')} className="cl-film-speed" /> : null}
        <g>{ticks}</g>
        <g>{labels}</g>
        <line x1={px} y1={2} x2={px} y2={BOT} className="cl-film-playhead" />
      </svg>
      {hoverT != null && hoverX != null ? (
        <div className="cl-film-preview" style={{ left: clamp(hoverX - 120, 0, W - 240) }}>
          {frameAt(hoverT) ? (
            <img className="cl-film-frame" src={frameAt(hoverT)!} alt="" width={240} height={135} />
          ) : (
            <PlaceholderFrame seed={Math.floor(hoverT / 4) + 1} width={240} height={135} noVideo={noVideo} />
          )}
          <span className="meta">{kit.clock(hoverT)}</span>
        </div>
      ) : null}
      {hint ? <KeyHint className={hinted ? 'cl-hint--done' : undefined}>{playing ? 'playing · space to pause' : undefined}</KeyHint> : null}
    </div>
  );
}
