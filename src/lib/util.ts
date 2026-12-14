export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
