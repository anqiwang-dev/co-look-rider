#!/usr/bin/env node
// co-look brand check. usage: node scripts/check-brand.mjs [dir ...]   (default: src)
// scans .ts .tsx .js .jsx .css .html .md for violations of docs/design-system.md and exits 1 if any.
// to allow one deliberate exception, end that line with a comment containing "brand-ok: <reason>".
import fs from 'node:fs';
import path from 'node:path';

const ALLOWED = new Set(['#1d1d44', '#373377', '#4c5aa2', '#597ac1', '#8bcbf6', '#f6fcfe']);
const EXT = /\.(tsx?|jsx?|css|html|md)$/;
const CODE = /\.(tsx?|jsx?|css|html)$/;
const JSX = /\.(tsx|jsx)$/;

const rules = [
  { id: 'em-dash', test: (l) => /[\u2014\u2013]/.test(l), msg: 'em or en dash. use a comma or a period.' },
  { id: 'double-hyphen', files: /\.(tsx|jsx|html|md)$/, test: (l) => /\s--\s/.test(l), msg: 'double hyphen used as a dash.' },
  { id: 'hex-colour', files: CODE, test: (l) => (l.match(/#[0-9a-fA-F]{3,8}\b/g) || []).some((h) => !ALLOWED.has(h.toLowerCase())), msg: 'colour outside the six stops.' },
  { id: 'hard-coded-colour', files: CODE, test: (l) => /#(1d1d44|373377|4c5aa2|597ac1|8bcbf6|f6fcfe)\b/i.test(l), msg: 'stop hex written directly. use the token variable (var(--ink), var(--stop-20) ...).' },
  { id: 'colour-function', files: CODE, test: (l) => /\b(rgba?|hsla?|oklch|oklab|lab|lch|color-mix)\(/.test(l), msg: 'colour function. use token variables only.' },
  { id: 'named-colour', files: CODE, test: (l) => /(color|background|fill|stroke|border-color|Color|Background)\s*[:=]\s*['"]?(white|black|red|green|blue|gr[ae]y|orange|yellow|purple|pink)\b/.test(l), msg: 'named colour. use token variables only.' },
  { id: 'radius', files: CODE, test: (l) => /border-radius\s*:(?!\s*(0(px)?\s*[;}"']|var\(--radius-(none|marker)\)))/.test(l) || /borderRadius\s*:(?!\s*['"]?0\b)/.test(l), msg: 'rounded corners. radius is 0 except circular map markers.' },
  { id: 'shadow', files: CODE, test: (l) => /(box-shadow|text-shadow|boxShadow|textShadow)\s*:(?!\s*['"]?none)/.test(l) || /drop-shadow\(/.test(l), msg: 'shadow.' },
  { id: 'italic', files: CODE, test: (l) => /font-style\s*:\s*italic|fontStyle\s*:\s*['"]italic|<(i|em)[\s>]/.test(l), msg: 'italic.' },
  { id: 'uppercase', files: CODE, test: (l) => /text-transform\s*:\s*(uppercase|capitalize)|textTransform\s*:\s*['"](uppercase|capitalize)/.test(l), msg: 'uppercase or capitalised text.' },
  { id: 'typeface', files: CODE, test: (l) => /font-family\s*:(?!\s*(var\(--font-sans\)|inherit))/.test(l) || /fontFamily\s*:(?!\s*['"]?(var\(--font-sans\)|inherit))/.test(l), msg: 'typeface other than var(--font-sans).' },
  { id: 'gradient', files: CODE, test: (l) => /(linear|radial|conic)-gradient\(/.test(l), msg: 'gradient. the ramp is for map data only and is drawn with stroke classes.' },
  { id: 'blur', files: CODE, test: (l) => /blur\(|backdrop-filter|backdropFilter/.test(l), msg: 'blur or glass effect.' },
  { id: 'translucency', files: CODE, test: (l) => /opacity\s*:\s*0?\.\d|opacity\s*:\s*['"]?0?\.\d|fill-opacity|stroke-opacity|fillOpacity|strokeOpacity/.test(l), msg: 'translucency.' },
  { id: 'border', files: CODE, test: (l) => /\bborder(-top|-left|-right|-bottom)?\s*:(?!\s*(0\b|none\b))/.test(l) || /\bborder(Top|Left|Right|Bottom)?\s*:\s*['"](?!0|none)/.test(l), msg: 'border or stroked container. the only allowed border is the input focus underline (mark it brand-ok).' },
  { id: 'rule', files: CODE, test: (l) => /<hr[\s/>]/.test(l), msg: 'horizontal rule or divider.' },
  { id: 'emoji', test: (l) => /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]/u.test(l), msg: 'emoji.' },
  { id: 'icon-or-ui-kit', files: CODE, test: (l) => /from\s+['"](lucide-react|react-icons[^'"]*|@heroicons\/[^'"]+|@mui\/[^'"]+|@chakra-ui\/[^'"]+|@radix-ui\/react-icons|@fortawesome\/[^'"]+|antd|tailwindcss)['"]/.test(l), msg: 'icon set, ui kit or tailwind import.' },
  { id: 'map-tiles', files: CODE, test: (l) => /(tile\.openstreetmap|api\.mapbox|mapbox-gl|maplibre-gl|leaflet|maps\.googleapis|basemaps\.cartocdn|tiles\.stadiamaps)/.test(l), msg: 'consumer map tiles or a tile library. the map is the custom svg plate.' },
  { id: 'spinner', files: CODE, test: (l) => /\b(spinner|skeleton|shimmer)\b/i.test(l), msg: 'spinner or skeleton. use ProgressLine.' },
  { id: 'capitals-in-copy', files: JSX, test: (l) => /<[a-zA-Z][^>]*>\s*[^<{]*\b[A-Z][a-z]+[^<{]*<\//.test(l) || /\b(label|placeholder|title|aria-label|alt)=["'][^"']*[A-Z][^"']*["']/.test(l), msg: 'capitals in ui copy. lowercase everything except a person\'s name.' },
];

const roots = process.argv.slice(2).length ? process.argv.slice(2) : ['src'];
const files = [];
const walk = (p) => {
  if (!fs.existsSync(p)) return;
  const st = fs.statSync(p);
  if (st.isDirectory()) { for (const n of fs.readdirSync(p)) if (!/^(node_modules|dist|\.git|test-results)$/.test(n)) walk(path.join(p, n)); }
  else if (EXT.test(p)) files.push(p);
};
roots.forEach(walk);

// src/pl is the palantir version's system in co-look's colours (anqi, dec 14): its colours
// named once in pl-tokens.css, one-pixel rules, corners of 4 px on controls and 10 px
// (var(--pl-radius)) on cards, 50% on dots.
// the other rules hold there as everywhere.
const PL = /(^|[\\/])src[\\/]pl[\\/]/;
const PL_SKIP = new Set(['border']);
const plRadiusOk = (l) => !/border-radius\s*:/.test(l) || /border-radius\s*:\s*(0|[1-9]px|10px|50%|var\(--glass-radius\)|var\(--pl-radius\))\s*[;}]?/.test(l);

let count = 0;
for (const f of files) {
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/brand-ok:/.test(line)) return;
    for (const r of rules) {
      if (r.files && !r.files.test(f)) continue;
      if (PL.test(f) && (PL_SKIP.has(r.id) || (r.id === 'radius' && plRadiusOk(line)))) continue;
      if (r.test(line)) { count++; console.log(`${f}:${i + 1}  ${r.id}  ${r.msg}\n    ${line.trim().slice(0, 140)}`); }
    }
  });
}
if (count) { console.log(`\n${count} brand violation${count === 1 ? '' : 's'} in ${files.length} files.`); process.exit(1); }
console.log(`brand check passed: ${files.length} files.`);
