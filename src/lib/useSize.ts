import { useLayoutEffect, useState, type RefObject } from 'react';

export interface Size {
  w: number;
  h: number;
}

/* tracks an element's rendered size with a ResizeObserver */
export function useSize(ref: RefObject<HTMLElement>, initial?: Size): Size {
  const [s, setS] = useState<Size>(initial || { w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const upd = () => {
      const r = el.getBoundingClientRect();
      setS((p) => (Math.round(r.width) === p.w && Math.round(r.height) === p.h ? p : { w: Math.round(r.width), h: Math.round(r.height) }));
    };
    upd();
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return s;
}
