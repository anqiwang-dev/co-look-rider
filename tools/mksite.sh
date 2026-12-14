#!/usr/bin/env bash
# build one end as its own github pages site (SITE=rider|city), from the same source as
# the hosted (claude.ai artifact) copy. was: build the hosted (claude.ai artifact) copy of the phone app and the city's dashboard from
# the v32+ working copy (/home/claude/m/latest). the artifact is served from a versioned
# sub-path, so this copy uses hash routing and relative asset urls; ride frames are resized.
set -e
REPO=${REPO:-$(cd "$(dirname "$0")/.." && pwd)}
SITE=${SITE:?rider or city}
OWNER=${OWNER:-anqiwang-dev}
AB=${AB:-/tmp/co-look-site-$SITE}
rm -rf "$AB"; mkdir -p "$AB"
cd "$REPO"
tar cf - --exclude=node_modules --exclude=dist --exclude=public/imagery --exclude='public/rides/r-*/' . | (cd "$AB" && tar xf -)
ln -s "$REPO/node_modules" "$AB/node_modules"
cd "$AB"
SITE=$SITE OWNER=$OWNER python3 - <<'EOF'
import glob, re, os

def sub(p, pairs):
    s = open(p).read()
    for a, b in pairs:
        assert a in s, (p, a[:70])
        s = s.replace(a, b)
    open(p, 'w').write(s)

# hash routing; the bare page opens on the cover (src/pl/PlCover.tsx, dec 14)
sub('src/App.tsx', [
    ("import { BrowserRouter,", "import { HashRouter,"),
    ("<BrowserRouter>", "<HashRouter>"), ("</BrowserRouter>", "</HashRouter>"),
])
# the device frames route by hash in the hosted copy (src/lib/hrefFor.ts)
SITE = os.environ['SITE']; OWNER = os.environ['OWNER']
OTHER = 'city' if SITE == 'rider' else 'rider'
sub('src/lib/hrefFor.ts', [
    ("export const HASH_ROUTES = false;", "export const HASH_ROUTES = true;"),
    ("export const SITE: 'both' | 'rider' | 'city' = 'both';", f"export const SITE: 'both' | 'rider' | 'city' = '{SITE}';"),
    ("export const OTHER_SITE = '';", f"export const OTHER_SITE = 'https://{OWNER}.github.io/co-look-{OTHER}/';"),
])
# the page's name in the tab
t = open('index.html').read()
import re as _re
t = _re.sub(r'<title>[^<]*</title>', '<title>co-look for ' + ('riders' if SITE == 'rider' else 'the city') + '</title>', t)
open('index.html', 'w').write(t)
# the site opens on its own end
sub('src/App.tsx', [
    ('<Route path="/" element={<PlCover />} />', '<Route path="/" element={<Navigate to="' + ('/m/rides' if SITE == 'rider' else '/city') + '" replace />} />'),
    ("import { HashRouter, Outlet,", "import { HashRouter, Navigate, Outlet,"),
])
# every absolute data path relative, so it loads under the artifact's sub-path
n = 0
for f in glob.glob('src/**/*.ts', recursive=True) + glob.glob('src/**/*.tsx', recursive=True):
    s = open(f).read()
    t = re.sub(r"""(['"`])/(rides|plates|device|imagery)/""", r"\1\2/", s)
    if t != s:
        n += 1
        open(f, 'w').write(t)
print('relative paths in', n, 'files')
# the frames named inside ride files are absolute too
sub('src/mobile/store.ts', [
    ("  if (!rideCache.has(id)) rideCache.set(id, getJson<Ride>(`rides/${id}.json`));",
     """  if (!rideCache.has(id))
    rideCache.set(
      id,
      getJson<Ride>(`rides/${id}.json`).then((r) => {
        const rel = (p: string) => (p.startsWith('/') ? p.slice(1) : p);
        if (r.media) r.media = { ...r.media, stills: r.media.stills.map((s) => ({ ...s, src: rel(s.src) })), thumbs: r.media.thumbs.map(rel) };
        return r;
      }),
    );"""),
])
print('patched for the hosted build')
EOF
python3 - <<'EOF'
from PIL import Image
import os, glob
src = '/home/claude/m/latest/co-look/public/rides'
tot = n = 0
for d in sorted(os.listdir(src)):
    p = os.path.join(src, d)
    if not os.path.isdir(p): continue
    out = os.path.join('public/rides', d); os.makedirs(out, exist_ok=True)
    for f in sorted(glob.glob(p + '/*.jpg')):
        b = os.path.basename(f)
        im = Image.open(f); w, h = im.size
        cap, q = (420, 72) if b.startswith('t') else (820, 68)
        if w > cap: im = im.resize((cap, round(h * cap / w)), Image.LANCZOS)
        o = os.path.join(out, b)
        im.convert('RGB').save(o, 'JPEG', quality=q, optimize=True, progressive=True)
        tot += os.path.getsize(o); n += 1
print('frames', n, round(tot / 1e6, 1), 'MB')
EOF
cp "$REPO"/public/rides/*.json public/rides/
npx vite build --base ./ >/dev/null 2>&1 || npx vite build --base ./
JS=$(ls dist/assets/index-*.js | xargs -n1 basename); CSS=$(ls dist/assets/index-*.css | xargs -n1 basename)
cat > colook-phone.html <<EOF2
<!-- co-look for $SITE -->
<link rel="stylesheet" href="assets/$CSS">
<script>
  try { document.documentElement.setAttribute('data-theme', localStorage.getItem('colook-plate') || 'light'); } catch (e) { document.documentElement.setAttribute('data-theme', 'light'); }
</script>
<div id="root"></div>
<script type="module" src="assets/$JS"></script>
EOF2
cd dist && find . -type f ! -name index.html | sed 's|^\./||' | sort > "$AB/filelist.txt"
echo "built: $(wc -l < "$AB/filelist.txt") files, page at $AB/colook-phone.html"
ls "$AB/dist/assets"
