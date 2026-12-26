#!/usr/bin/env node
// #region kit
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
class Usage extends Error {}
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit', 'coverage', 'vendor', '.venv', 'venv', '__pycache__', '.turbo', '.cache', 'target']);
/** Parse argv. spec maps flag name to 'bool' | 'str' | 'num' | 'list'. */
function parseArgs(argv, spec) {
  const o = { _: [] }; spec = { json: 'bool', help: 'bool', ...spec };
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i]; if (a === '-h') a = '--help'; if (a === '--') { o._.push(...argv.slice(i + 1)); break; }
    if (!a.startsWith('--')) { o._.push(a); continue; }
    const eq = a.indexOf('='), k = a.slice(2, eq < 0 ? undefined : eq), t = spec[k];
    if (!t) throw new Usage(`Unknown option --${k}`);
    if (t === 'bool') { o[k] = true; continue; }
    const v = eq < 0 ? argv[++i] : a.slice(eq + 1); if (v === undefined) throw new Usage(`--${k} needs a value`);
    if (t === 'num') { o[k] = Number(v); if (!Number.isFinite(o[k])) throw new Usage(`--${k} needs a number, got "${v}"`); }
    else if (t === 'list') o[k] = (o[k] || []).concat(v.split(',').map((s) => s.trim()).filter(Boolean)); else o[k] = v;
  }
  return o;
}
/** Read a file as text. "-" or nothing reads stdin. */
/** Read all of standard input. Some shells hand over a pipe that is not ready yet, so wait for it. */
function readStdin() {
  const parts = [], buf = Buffer.alloc(65536); for (;;) { let n; try { n = fs.readSync(0, buf, 0, buf.length, null); } catch (e) { if (e.code === 'EAGAIN') { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20); continue; } if (e.code === 'EOF') break; throw e; } if (!n) break; parts.push(Buffer.from(buf.subarray(0, n))); } return Buffer.concat(parts).toString('utf8').replace(/^\uFEFF/, '');
}
function readText(f) {
  if (!f || f === '-') { if (!f && process.stdin.isTTY) throw new Usage('Give a file, or pipe text in'); return readStdin(); }
  if (!fs.existsSync(f)) throw new Usage(`No such file: ${f}`); return fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '');
}
/** List files under the given paths, skipping vendored and built folders. */
function listFiles(roots, exts, limit = 20000) {
  const out = [], seen = new Set();
  const go = (p, top) => {
    let st; try { st = fs.statSync(p); } catch { if (top) throw new Usage(`No such file or folder: ${p}`); return; }
    if (st.isDirectory()) { const real = fs.realpathSync(p); if (seen.has(real)) return; seen.add(real); let names = []; try { names = fs.readdirSync(p).sort(); } catch (e) { if (top) throw e; } for (const e of names) { if (!SKIP_DIRS.has(e)) go(path.join(p, e)); } } else if (out.length < limit && (top || !exts || exts.some((x) => p.endsWith(x)))) out.push(p);
  };
  for (const r of roots) go(r, true); return out;
}
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** Run main(opts) when this file is the program. main returns { text, json, code }. Exit 0 clean, 1 findings, 2 bad usage. */
async function runCli(url, help, spec, main) {
  let self = false; try { self = !!process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(url)); } catch { /* imported */ } if (!self) return;
  process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0); });
  try {
    const o = parseArgs(process.argv.slice(2), spec); if (o.help) { console.log(help.trim()); return; }
    const r = (await main(o)) || {}; const s = o.json && r.json !== undefined ? JSON.stringify(r.json, null, 2) : r.text; if (s) console.log(s); process.exitCode = r.code || 0;
  } catch (e) { console.error(e instanceof Usage ? `${e.message}\n\n${help.trim()}` : `Error: ${e.message}`); process.exitCode = 2; }
}
// #endregion kit

// #region color
const NAMED = 'aliceblue:f0f8ff,antiquewhite:faebd7,aqua:0ff,aquamarine:7fffd4,azure:f0ffff,beige:f5f5dc,bisque:ffe4c4,black:000,blanchedalmond:ffebcd,blue:00f,blueviolet:8a2be2,brown:a52a2a,burlywood:deb887,cadetblue:5f9ea0,chartreuse:7fff00,chocolate:d2691e,coral:ff7f50,cornflowerblue:6495ed,cornsilk:fff8dc,crimson:dc143c,cyan:0ff,darkblue:00008b,darkcyan:008b8b,darkgoldenrod:b8860b,darkgray:a9a9a9,darkgreen:006400,darkgrey:a9a9a9,darkkhaki:bdb76b,darkmagenta:8b008b,darkolivegreen:556b2f,darkorange:ff8c00,darkorchid:9932cc,darkred:8b0000,darksalmon:e9967a,darkseagreen:8fbc8f,darkslateblue:483d8b,darkslategray:2f4f4f,darkslategrey:2f4f4f,darkturquoise:00ced1,darkviolet:9400d3,deeppink:ff1493,deepskyblue:00bfff,dimgray:696969,dimgrey:696969,dodgerblue:1e90ff,firebrick:b22222,floralwhite:fffaf0,forestgreen:228b22,fuchsia:f0f,gainsboro:dcdcdc,ghostwhite:f8f8ff,gold:ffd700,goldenrod:daa520,gray:808080,green:008000,greenyellow:adff2f,grey:808080,honeydew:f0fff0,hotpink:ff69b4,indianred:cd5c5c,indigo:4b0082,ivory:fffff0,khaki:f0e68c,lavender:e6e6fa,lavenderblush:fff0f5,lawngreen:7cfc00,lemonchiffon:fffacd,lightblue:add8e6,lightcoral:f08080,lightcyan:e0ffff,lightgray:d3d3d3,lightgreen:90ee90,lightgrey:d3d3d3,lightpink:ffb6c1,lightsalmon:ffa07a,lightseagreen:20b2aa,lightskyblue:87cefa,lightslategray:789,lightslategrey:789,lightsteelblue:b0c4de,lightyellow:ffffe0,lime:0f0,limegreen:32cd32,linen:faf0e6,magenta:f0f,maroon:800000,mediumaquamarine:66cdaa,mediumblue:0000cd,mediumorchid:ba55d3,mediumpurple:9370db,mediumseagreen:3cb371,mediumslateblue:7b68ee,mediumspringgreen:00fa9a,mediumturquoise:48d1cc,mediumvioletred:c71585,midnightblue:191970,mintcream:f5fffa,mistyrose:ffe4e1,moccasin:ffe4b5,navajowhite:ffdead,navy:000080,oldlace:fdf5e6,olive:808000,olivedrab:6b8e23,orange:ffa500,orangered:ff4500,orchid:da70d6,palegoldenrod:eee8aa,palegreen:98fb98,paleturquoise:afeeee,palevioletred:db7093,papayawhip:ffefd5,peachpuff:ffdab9,peru:cd853f,pink:ffc0cb,plum:dda0dd,powderblue:b0e0e6,purple:800080,rebeccapurple:639,red:f00,rosybrown:bc8f8f,royalblue:4169e1,saddlebrown:8b4513,salmon:fa8072,sandybrown:f4a460,seagreen:2e8b57,seashell:fff5ee,sienna:a0522d,silver:c0c0c0,skyblue:87ceeb,slateblue:6a5acd,slategray:708090,slategrey:708090,snow:fffafa,springgreen:00ff7f,steelblue:4682b4,tan:d2b48c,teal:008080,thistle:d8bfd8,tomato:ff6347,turquoise:40e0d0,violet:ee82ee,wheat:f5deb3,white:fff,whitesmoke:f5f5f5,yellow:ff0,yellowgreen:9acd32';
const NAMES = new Map(NAMED.split(',').map((x) => x.split(':')));
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), gam = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
function toOklch([r, g, b]) {
  const [R, G, B] = [lin(r), lin(g), lin(b)], l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s; return [L, Math.hypot(a, bb), ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360];
}
function rawRgb([L, C, h]) {
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => (v < 0 ? -gam(-v) : gam(v)));
}
/** OKLCH to sRGB 0..1, lowering chroma until the colour fits the screen gamut. */
function fromOklch([L, C, h]) {
  L = Math.min(1, Math.max(0, L)); const ok = (c) => c.every((v) => v >= -0.0005 && v <= 1.0005); let c = rawRgb([L, C, h]);
  if (!ok(c)) { let lo = 0, hi = C; for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (ok(rawRgb([L, mid, h]))) lo = mid; else hi = mid; } c = rawRgb([L, lo, h]); } return c.map((v) => Math.min(1, Math.max(0, v)));
}
const toHex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');
/** Parse a CSS colour to [r, g, b, a] in 0..1, or null. */
function parseColor(str) {
  const s = String(str).trim().toLowerCase(); if (s === 'transparent') return [0, 0, 0, 0]; let h = NAMES.get(s) || (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(s) ? s.slice(1) : null);
  if (h) { if (h.length < 6) h = [...h].map((x) => x + x).join(''); return [0, 2, 4, 6].map((i) => (i < h.length ? parseInt(h.slice(i, i + 2), 16) / 255 : 1)); }
  const m = /^(rgba?|hsla?|oklch|oklab)\(([^()]*)\)$/.exec(s); if (!m) return null; const [main, sl] = m[2].split('/'), p = main.trim().split(/[\s,]+/); if (sl) p.push(sl.trim()); if (p.length < 3) return null;
  const n = (v, pct = 1) => (v === 'none' ? 0 : v.endsWith('%') ? (parseFloat(v) / 100) * pct : parseFloat(v)), a = p[3] === undefined ? 1 : n(p[3]); let c;
  if (m[1].startsWith('rgb')) c = p.slice(0, 3).map((v) => n(v, 255) / 255);
  else if (m[1].startsWith('hsl')) { const H = ((parseFloat(p[0]) % 360) + 360) % 360, S = parseFloat(p[1]) / 100, L = parseFloat(p[2]) / 100, f = (k0) => { const k = (k0 + H / 30) % 12; return L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; c = [f(0), f(8), f(4)]; }
  else if (m[1] === 'oklch') c = fromOklch([n(p[0]), n(p[1], 0.4), parseFloat(p[2]) || 0]); else { const A = n(p[1], 0.4), B = n(p[2], 0.4); c = fromOklch([n(p[0]), Math.hypot(A, B), (Math.atan2(B, A) * 180) / Math.PI]); }
  return [...c, a].every(Number.isFinite) ? [...c.map((v) => Math.min(1, Math.max(0, v))), Math.min(1, Math.max(0, a))] : null;
}
const over = (f, b) => { const a = f[3] ?? 1; return [0, 1, 2].map((i) => f[i] * a + b[i] * (1 - a)); };
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// #endregion color

export const HELP = `
palette-forge: build a full interface palette from one brand colour, with every text pair proven to pass contrast.

  palette-forge "#c2410c"                       print the palette and its proof table
  palette-forge "#c2410c" --css theme.css       write light and dark CSS variables
  palette-forge "#c2410c" --html preview.html   write a preview page

  --neutral N     how much brand hue the greys carry, 0 to 1 (default 0.35)
  --level AA|AAA  contrast target for text (default AA)
  --json          machine output
`;
const STEPS = [[50, 0.977], [100, 0.946], [200, 0.893], [300, 0.822], [400, 0.722], [500, 0.632], [600, 0.546], [700, 0.468], [800, 0.392], [900, 0.324], [950, 0.236]];
/** Eleven steps on one hue. The brand colour itself replaces the step with the closest lightness. */
export function scale(hue, chroma, brand) { const out = {}; for (const [n, L] of STEPS) { const taper = Math.min(1, Math.max(0.12, 1 - Math.abs(L - 0.62) * 1.7)); out[n] = toHex(fromOklch([L, chroma * taper, hue])); } if (brand) { const L = toOklch(brand)[0], n = STEPS.reduce((a, b) => (Math.abs(b[1] - L) < Math.abs(a[1] - L) ? b : a))[0]; out[n] = toHex(brand); } return out; }
/** Move a colour's lightness toward dir until it reaches the ratio on every background. */
function reach(hex, bgs, ratio, dir) { let [L, C, h] = toOklch(parseColor(hex)); for (let i = 0; i < 500; i++) { const c = toHex(fromOklch([L, C, h])); if (bgs.every((b) => contrast(parseColor(c), parseColor(b)) >= ratio)) return c; L += dir * 0.002; if (L < 0 || L > 1) break; } return dir > 0 ? '#ffffff' : '#000000'; }
export function forge(brand, { neutral = 0.35, level = 'AA' } = {}) {
  const [L, C, h] = toOklch(brand), T = level === 'AAA' ? 7 : 4.5, pal = { brand: scale(h, Math.max(C, 0.04), brand), neutral: scale(h, 0.035 * neutral), danger: scale(27, 0.2), success: scale(150, 0.15), warning: scale(75, 0.16) }, N = pal.neutral;
  const on = (bg) => (contrast([1, 1, 1], parseColor(bg)) >= contrast(parseColor(N[950]), parseColor(bg)) ? '#ffffff' : N[950]);
  const theme = (dark) => {
    const bg = dark ? N[950] : '#ffffff', surface = dark ? N[900] : N[50], raised = dark ? N[800] : '#ffffff', d = dark ? 1 : -1, all = [bg, surface, raised], t = { bg, surface, raised };
    t.text = reach(dark ? N[50] : N[950], all, Math.max(T, 10), d); t.muted = reach(dark ? N[300] : N[600], all, T, d); t.border = dark ? N[700] : N[200]; t['border-strong'] = reach(dark ? N[500] : N[400], all, 3, d);
    const solid = (s) => { let c = dark ? s[500] : s[600]; if (s === pal.brand) c = toHex(brand); const o = on(c); return [reach(c, [o], T, o === '#ffffff' ? -1 : 1), o]; };
    for (const k of ['brand', 'danger', 'success', 'warning']) { const [c, o] = solid(pal[k]); t[k] = c; t[`on-${k}`] = o; t[`${k}-text`] = reach(dark ? pal[k][300] : pal[k][700], all, T, d); t[`${k}-soft`] = dark ? pal[k][950] : pal[k][50]; t[`${k}-soft-text`] = reach(dark ? pal[k][300] : pal[k][700], [t[`${k}-soft`]], T, d); } t.focus = reach(pal.brand[500], all, 3, d); return t;
  };
  const themes = { light: theme(false), dark: theme(true) }, proof = [], add = (m, f, b, need) => { const r = contrast(parseColor(themes[m][f]), parseColor(themes[m][b])); proof.push({ theme: m, text: f, on: b, ratio: Math.floor(r * 100) / 100, need, pass: r >= need }); };
  for (const m of ['light', 'dark']) { for (const b of ['bg', 'surface', 'raised']) { for (const f of ['text', 'muted', 'brand-text', 'danger-text', 'success-text', 'warning-text']) add(m, f, b, T); add(m, 'border-strong', b, 3); add(m, 'focus', b, 3); } for (const k of ['brand', 'danger', 'success', 'warning']) { add(m, `on-${k}`, k, T); add(m, `${k}-soft-text`, `${k}-soft`, T); } }
  return { brand: toHex(brand), note: themes.light.brand !== toHex(brand) ? `Button fill moved from ${toHex(brand)} to ${themes.light.brand} so its label passes.` : null, scales: pal, themes, proof };
}
export function css(p) { const v = (t, pad) => Object.entries(t).map(([k, x]) => `${pad}--${k}: ${x};`).join('\n'), sc = Object.entries(p.scales).flatMap(([n, s]) => Object.entries(s).map(([k, x]) => `  --${n}-${k}: ${x};`)).join('\n'); return `:root {\n  color-scheme: light dark;\n${sc}\n\n${v(p.themes.light, '  ')}\n}\n@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {\n${v(p.themes.dark, '    ')}\n  }\n}\n:root[data-theme="dark"] {\n${v(p.themes.dark, '  ')}\n}\n`; }
export function html(p) {
  const side = (m) => { const t = p.themes[m]; return `<section style="${Object.entries(t).map(([k, v]) => `--${k}:${v}`).join(';')}"><h2>${m === 'light' ? 'Light' : 'Dark'}</h2><p>Body text on the page. <span class="m">Muted text sits under it.</span> <a href="#">A link in the sentence.</a></p><div class="row"><button class="s">Save changes</button><button class="o">Cancel</button><button class="d">Delete</button></div><div class="card"><strong>Card</strong><p class="m">Raised surface with a border.</p></div>${['brand', 'success', 'warning', 'danger'].map((k) => `<p class="tag" style="background:var(--${k}-soft);color:var(--${k}-soft-text)">${k} notice</p>`).join('')}</section>`; };
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Palette from ${p.brand}</title><style>*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,sans-serif}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))}section{background:var(--bg);color:var(--text);padding:40px clamp(16px,4vw,48px)}.m{color:var(--muted)}a{color:var(--brand-text)}.row{display:flex;flex-wrap:wrap;gap:8px;margin:20px 0}button{font:600 15px system-ui;padding:11px 18px;border-radius:8px;border:1px solid transparent}.s{background:var(--brand);color:var(--on-brand)}.o{background:none;color:var(--text);border-color:var(--border-strong)}.d{background:var(--danger);color:var(--on-danger)}.card{background:var(--raised);border:1px solid var(--border);border-radius:12px;padding:16px;margin-bottom:12px}.card p{margin:4px 0 0}.tag{margin:0 0 8px;padding:10px 14px;border-radius:8px}.sc{display:flex}.sc i{flex:1;height:72px;font:12px ui-monospace,monospace;font-style:normal;padding:6px}table{border-collapse:collapse;margin:32px clamp(16px,4vw,48px);font-size:14px}td,th{padding:5px 16px 5px 0;text-align:left;font-variant-numeric:tabular-nums}</style><main>${side('light')}${side('dark')}</main>${Object.values(p.scales).map((s) => `<div class="sc">${Object.entries(s).map(([n, x]) => `<i style="background:${x};color:${contrast([1, 1, 1], parseColor(x)) > 4.5 ? '#fff' : '#000'}">${n}</i>`).join('')}</div>`).join('')}<table><tr><th>Theme<th>Text<th>On<th>Ratio<th>Needs</tr>${p.proof.map((r) => `<tr><td>${r.theme}<td>${r.text}<td>${r.on}<td>${r.ratio.toFixed(2)}<td>${r.need}</tr>`).join('')}</table></html>\n`;
}
runCli(import.meta.url, HELP, { css: 'str', html: 'str', neutral: 'num', level: 'str' }, (o) => {
  const c = o._[0] && parseColor(o._[0]); if (!c) throw new Usage(o._[0] ? `Cannot read colour "${o._[0]}"` : 'Give a brand colour'); if (o.level && !['AA', 'AAA'].includes(o.level.toUpperCase())) throw new Usage('--level is AA or AAA'); const p = forge(c.slice(0, 3), { neutral: o.neutral ?? 0.35, level: (o.level || 'AA').toUpperCase() }), bad = p.proof.filter((x) => !x.pass);
  if (o.css) fs.writeFileSync(o.css, css(p)); if (o.html) fs.writeFileSync(o.html, html(p)); const T = [`Palette from ${p.brand}`, '']; for (const [n, s] of Object.entries(p.scales)) T.push(`${n.padEnd(8)} ${Object.values(s).join(' ')}`);
  for (const m of ['light', 'dark']) T.push('', `${m}: ${['bg', 'surface', 'text', 'muted', 'brand', 'on-brand', 'brand-text'].map((k) => `${k} ${p.themes[m][k]}`).join(', ')}`); const worst = [...p.proof].sort((a, b) => a.ratio / a.need - b.ratio / b.need)[0]; T.push('', `Proof: ${p.proof.length - bad.length} of ${p.proof.length} pairs pass. Tightest: ${worst.text} on ${worst.on} (${worst.theme}) at ${worst.ratio}:1, needs ${worst.need}.`); if (p.note) T.push(p.note); for (const f of [o.css, o.html]) if (f) T.push(`Wrote ${f}`); return { text: T.join('\n'), json: p, code: bad.length ? 1 : 0 };
});
