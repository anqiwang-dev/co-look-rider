// local mirror of the page's tokens.css compile, for headless checks only (never published)
import fs from 'node:fs';
const T = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const themes = T.color.themes.map((t) => t.id), first = themes[0];
const val = (v) => { const m = /^\{(.+)\}$/.exec(v); return m ? `var(--${m[1]})` : v; };
const isAlias = (v) => typeof v === 'string' && /^\{.+\}$/.test(v);
const get = (t, th) => (typeof t.value === 'string' ? (th === first ? t.value : undefined) : t.value[th]);
let out = `:root, [data-theme="${first}"] {\n`;
for (const t of T.color.tokens) out += `  --${t.name}: ${val(get(t, first))};\n`;
out += '}\n';
for (const th of themes.slice(1)) {
  out += `[data-theme="${th}"] {\n`;
  for (const t of T.color.tokens) { const v = get(t, th); if (v !== undefined) out += `  --${t.name}: ${val(v)};\n`; else if (isAlias(get(t, first))) out += `  --${t.name}: ${val(get(t, first))};\n`; }
  out += '}\n';
}
out += ':root {\n';
for (const [k, fam] of Object.entries(T)) { if (['color', 'type', 'name', 'version'].includes(k) || !fam || !fam.tokens) continue; for (const t of fam.tokens) out += `  --${t.name}: ${t.value};\n`; }
for (const [k, v] of Object.entries(T.type.families)) out += `  --font-${k}: ${v};\n`;
out += '}\n';
for (const g of T.type.groups) for (const s of g.styles) out += `.${s.name} { font-family: var(--font-${s.family || g.family}); font-size: ${s.fontSize}; line-height: ${s.lineHeight}; font-weight: ${s.fontWeight};${s.letterSpacing ? ' letter-spacing: ' + s.letterSpacing + ';' : ''} }\n`;
process.stdout.write(out);
