import { useEffect, useRef, type CSSProperties } from 'react';
import { MedalBack, MedalBadge, MedalEdge } from './MedalBadge';

/* a medal that turns (dec 15, anqi: "或者就是整个可以rotate"). drag it sideways and it turns
   round its ring, keeps turning a little when let go, and comes to rest face or back out, as
   apple's awards do. a tap on a big one spins it once. the back is the medal's silhouette in
   plain metal with its name struck in; a few slices of its edge sit between, so it has
   thickness when it is side on. a medal on the wall still opens its page with a tap: only a
   drag turns it there. */

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function SpinMedal({ id, size, locked = false, lines, spinOnTap = false, spinOnShow = false, className, style }: { id: string; size: number; locked?: boolean; lines: string[]; spinOnTap?: boolean; spinOnShow?: boolean; className?: string; style?: CSSProperties }) {
  const body = useRef<HTMLSpanElement>(null);
  const a = useRef(0);
  const raf = useRef(0);
  const drag = useRef<{ x0: number; a0: number; lx: number; lt: number; v: number; moved: boolean } | null>(null);
  const swallow = useRef(false);
  const h = (size * 124) / 120;
  const T = Math.max(3, size * 0.055);

  const paint = () => {
    if (body.current) body.current.style.transform = `rotateY(${a.current}deg)`;
  };
  const stopAnim = () => cancelAnimationFrame(raf.current);

  /** ease to an angle */
  const toward = (target: number, ms: number) => {
    stopAnim();
    const from = a.current;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      a.current = from + (target - from) * e;
      paint();
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };
  /** let go with a speed: coast, then rest face or back out */
  const coast = (v: number) => {
    stopAnim();
    let last = performance.now();
    let vel = v;
    const step = (t: number) => {
      const dt = Math.min(40, t - last);
      last = t;
      a.current += vel * dt;
      vel *= Math.pow(0.94, dt / 16);
      paint();
      if (Math.abs(vel) > 0.06) raf.current = requestAnimationFrame(step);
      else toward(Math.round(a.current / 180) * 180, 520);
    };
    raf.current = requestAnimationFrame(step);
  };
  const spin = () => {
    if (reduced()) return;
    toward(Math.round(a.current / 360) * 360 + 360, 1300);
  };

  useEffect(() => {
    if (!spinOnShow || reduced()) return;
    const t = window.setTimeout(spin, 500);
    return () => {
      window.clearTimeout(t);
      stopAnim();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinOnShow]);
  useEffect(() => stopAnim, []);

  // slices of the edge, about a pixel apart, so a medal side on is solid
  const n = Math.max(4, Math.round(T));
  const slices = Array.from({ length: n }, (_, i) => (i + 0.5) / n - 0.5);
  return (
    <span
      className={'pl-spin' + (className ? ' ' + className : '')}
      style={{ width: size, height: h, ...style } as CSSProperties}
      onPointerDown={(e) => {
        stopAnim();
        drag.current = { x0: e.clientX, a0: a.current, lx: e.clientX, lt: performance.now(), v: 0, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x0;
        if (!d.moved && Math.abs(dx) > 5) {
          d.moved = true;
          try {
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          } catch {
            /* fine */
          }
        }
        if (!d.moved) return;
        const t = performance.now();
        const dt = Math.max(1, t - d.lt);
        d.v = ((e.clientX - d.lx) / dt) * 1.1;
        d.lx = e.clientX;
        d.lt = t;
        a.current = d.a0 + dx * 1.1;
        paint();
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;
        if (d.moved) {
          swallow.current = true;
          coast(Math.max(-2.4, Math.min(2.4, d.v)));
        }
      }}
      onPointerCancel={() => {
        drag.current = null;
        toward(Math.round(a.current / 180) * 180, 400);
      }}
      onClickCapture={(e) => {
        // a drag is not a tap: the cell under it does not open
        if (swallow.current) {
          swallow.current = false;
          e.stopPropagation();
          e.preventDefault();
          return;
        }
        if (spinOnTap) spin();
      }}
    >
      <span ref={body} className="pl-spin__body">
        {slices.map((z) => (
          <span key={z} className="pl-spin__slice" style={{ transform: `translateZ(${(z * T).toFixed(2)}px)` }}>
            <MedalEdge id={id} size={size} locked={locked} />
          </span>
        ))}
        <span className="pl-spin__face" style={{ transform: `translateZ(${(T / 2).toFixed(2)}px)` }}>
          <MedalBadge id={id} size={size} locked={locked} flat />
        </span>
        <span className="pl-spin__face" style={{ transform: `rotateY(180deg) translateZ(${(T / 2).toFixed(2)}px)` }}>
          <MedalBack id={id} size={size} locked={locked} lines={lines} />
        </span>
      </span>
    </span>
  );
}
