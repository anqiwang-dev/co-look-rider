/* addresses for in-app paths, for the device frames (src/pl/Devices.tsx). the working copy
   routes by path; the hosted copy routes by hash (mkab2.sh turns HASH_ROUTES on), so a
   frame, a way out of a frame and a jump to the other end all go through here. */

export const HASH_ROUTES = false;

/* the split sites (dec 14, late: rider and city as two github pages sites, mksite.sh): each
   holds the whole app but opens on its own end, and a jump to the other end goes to the other
   site's address. both sit on the same github.io origin, so they share what this browser
   keeps: a send on the rider site shows on the city site */
export const SITE: 'both' | 'rider' | 'city' = 'both';
export const OTHER_SITE = '';
const other: string = OTHER_SITE;
const site: string = SITE;
const otherEnd = (path: string) => (site === 'rider' ? path.startsWith('/city') : site === 'city' ? path.startsWith('/m') : false);

/** the frame this page runs in: the rider's phone, the planner's laptop, or none */
export type FrameKind = 'phone' | 'mac' | null;
export const FRAME_NAMES: Record<'phone' | 'mac', string> = { phone: 'colook-phone', mac: 'colook-mac' };
export const frameKind = (): FrameKind => (window.name === FRAME_NAMES.phone ? 'phone' : window.name === FRAME_NAMES.mac ? 'mac' : null);

/** the address of an in-app path ("/m/rides", "/city?view=reports"), with ?noframe to show
 *  it without a device around it */
export function hrefFor(path: string, opts: { noframe?: boolean } = {}): string {
  if (other && otherEnd(path)) return other + (opts.noframe ? '?noframe' : '') + '#' + path;
  if (!HASH_ROUTES) {
    if (!opts.noframe) return path;
    return path + (path.includes('?') ? '&' : '?') + 'noframe';
  }
  const q = new URLSearchParams(window.location.search);
  q.delete('noframe');
  if (opts.noframe) q.set('noframe', '');
  const s = q.toString().replace(/=(&|$)/g, '$1');
  return window.location.pathname + (s ? '?' + s : '') + '#' + path;
}

/** the in-app path a window is showing */
export function routeOf(w: Window): string {
  return HASH_ROUTES ? w.location.hash.slice(1) || '/' : w.location.pathname + w.location.search;
}

/** asked for without a frame: in the address itself, or in the route's own query; once
 *  asked, the tab keeps to it as the app moves, until the cover's start buttons ask again */
const BARE = 'colook-noframe';
export function noFrameAsked(routeSearch: string): boolean {
  const asked = new URLSearchParams(window.location.search).has('noframe') || new URLSearchParams(routeSearch).has('noframe');
  try {
    if (asked) window.sessionStorage.setItem(BARE, '1');
    return asked || window.sessionStorage.getItem(BARE) === '1';
  } catch {
    return asked;
  }
}
/** the devices round the app again (the cover's start buttons) */
export function framesAgain() {
  try {
    window.sessionStorage.removeItem(BARE);
  } catch {
    /* nothing kept */
  }
}
