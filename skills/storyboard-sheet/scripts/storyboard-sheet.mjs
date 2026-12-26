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

export const HELP = `
storyboard-sheet: turn a shot list into a storyboard page that prints well, before you spend money on video.

  storyboard-sheet shots.json --out board.html

  --ratio R     16:9 (default), 9:16, 1:1, 4:5 or 2.39:1
  --title TEXT  heading
  --embed       put the pictures inside the file, so it can be sent on its own
  --json        machine output

Reads the same file as shot-lint. A shot can add "image" (a picture path), "audio" and "note". Shots without a picture
get a drawn frame that shows the shot size, the camera move and where people stand.
`;
const RATIO = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': 0.8, '2.39:1': 2.39 }, esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function read(s, bible = {}) { const t = `${s.camera || ''} ${s.prompt || ''}`.replace(/\{([\w -]+)\}/g, (m, k) => bible[k] || m), has = (r) => r.test(t); const size = has(/extreme close|macro/i) ? 'ecu' : has(/close-?up|close on|\bcu\b/i) ? 'cu' : has(/medium|waist|\bms\b/i) ? 'ms' : has(/wide|establish|aerial|drone|landscape|\bws\b/i) ? 'ws' : 'mls', move = has(/push(es)? in|dolly in|zoom(s)? in|closer/i) ? 'in' : has(/pull(s)? (back|out)|dolly out|zoom(s)? out/i) ? 'out' : has(/pans? left|slides? left|truck left/i) ? 'left' : has(/\bpan|slides? right|track/i) ? 'right' : has(/tilts? up|crane up|rises/i) ? 'up' : has(/tilts? down|crane down/i) ? 'down' : has(/orbit|circles? around|360/i) ? 'orbit' : null; return { size, move, night: has(/night|dark|moon/i), warm: has(/sunset|golden|dusk|sunrise|morning|dawn|candle/i), people: has(/\b(no one|nobody|no people)\b/i) ? 0 : has(/\b(two|couple|both|they|friends|pair)\b|\}\s+and\s+\{/i) ? 2 : has(/\b(crowd|group|team|people|audience)\b/i) ? 4 : has(/\{|\b(man|woman|girl|boy|person|he|she|her|his|hand|face|chef|driver|child|woman|walks|smiles)\b/i) ? 1 : 0 }; }
/** Draw a simple frame: light, horizon, figures at the right size, and an arrow for the camera. */
export function frame(s, r, bible) {
  const H = 300, W = Math.round(H * r), k = read(s, bible), [sky, land, fig, ink] = k.night ? ['#24304a', '#18202f', '#a9b7d1', '#fff'] : k.warm ? ['#f6d3a4', '#c98f5f', '#4b2e22', '#4b2e22'] : ['#dbe5e8', '#a9bbbd', '#2f3f44', '#2f3f44'], hz = { ecu: 2, cu: 0.86, ms: 0.74, mls: 0.7, ws: 0.62 }[k.size] * H, sc = { ecu: 5.2, cu: 2.9, ms: 1.75, mls: 1.05, ws: 0.42 }[k.size], man = (x, y, z) => `<g transform="translate(${x} ${y}) scale(${z})" fill="${fig}"><circle r="26" cy="-134"/><path d="M-46 0c0-62 14-100 46-100s46 38 46 100l-10 90h-72z"/></g>`, n = k.people, y = { ecu: H * 0.5 + 134 * sc, cu: H * 0.46 + 134 * sc, ms: H * 0.36 + 134 * sc, mls: H * 0.9 - 90 * sc, ws: H * 0.78 - 90 * sc }[k.size]; let g = ''; if (k.size === 'ws' || !n) g += `<path d="M0 ${hz}l${W * 0.22} -46 ${W * 0.16} 30 ${W * 0.24} -64 ${W * 0.38} 80z" fill="${land}" opacity=".55"/><circle cx="${W * 0.78}" cy="${H * 0.2}" r="${H * 0.07}" fill="${k.night ? '#e9eefb' : '#fff'}" opacity=".85"/>`;
  if (n === 1) g += man(W * (k.size === 'ws' ? 0.38 : 0.44), y, sc); if (n === 2) g += man(W * 0.34, y, sc * 0.94) + man(W * 0.66, y, sc * 0.94); if (n > 2) for (let i = 0; i < 5; i++) g += man(W * (0.16 + i * 0.17), y + (i % 2) * 8, sc * (0.8 + (i % 3) * 0.08)); if (!n) g += `<rect x="${W * 0.36}" y="${H * 0.42}" width="${W * 0.28}" height="${H * 0.3}" rx="6" fill="${fig}" opacity=".85"/>`; const A = { left: `M${W * 0.62} 30H${W * 0.36}`, right: `M${W * 0.38} 30H${W * 0.64}`, up: `M${W - 30} ${H * 0.7}V${H * 0.32}`, down: `M${W - 30} ${H * 0.3}V${H * 0.68}`, orbit: `M${W * 0.3} ${H - 26}q${W * 0.2} 24 ${W * 0.4} 0` }; if (A[k.move]) g += `<path d="${A[k.move]}" fill="none" stroke="#e0352b" stroke-width="7" marker-end="url(#ar)"/>`;
  if (k.move === 'in' || k.move === 'out') { const m = 0.24, box = `<rect x="${W * m}" y="${H * m}" width="${W * (1 - 2 * m)}" height="${H * (1 - 2 * m)}" fill="none" stroke="#e0352b" stroke-width="4" stroke-dasharray="12 9"/>`; g += box; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const p = [a ? W - 14 : 14, b ? H - 14 : 14], q = [W * (a ? 1 - m : m), H * (b ? 1 - m : m)], [s1, e1] = k.move === 'in' ? [p, q] : [q, p]; g += `<path d="M${s1.map(Math.round)}L${e1.map(Math.round)}" stroke="#e0352b" stroke-width="5" marker-end="url(#ar)"/>`; } } return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sketch: ${{ ecu: 'extreme close-up', cu: 'close-up', ms: 'medium shot', mls: 'full figure', ws: 'wide shot' }[k.size]}${k.move ? `, camera ${k.move}` : ''}"><rect width="${W}" height="${H}" fill="${sky}"/><rect y="${hz}" width="${W}" height="${Math.max(0, H - hz)}" fill="${land}"/>${g}</svg>`;
}
export function sheet(d, { ratio = '16:9', title, picture = (f) => f } = {}) {
  const shots = Array.isArray(d) ? d : d.shots || [], b = d.bible || {}, r = RATIO[ratio], total = shots.reduce((s, x) => s + (+x.seconds || 0), 0); let at = 0; const tc = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}${t % 1 ? '.' + Math.round((t % 1) * 10) : ''}`, short = (s) => esc(String(s || '').replace(/\{([\w -]+)\}/g, (_, k) => String(b[k] || k).split(/[,.]| with | who /)[0])); const cards = shots.map((s, i) => { const from = at; at += +s.seconds || 0; return `<li><div class="f">${s.image ? `<img src="${esc(picture(s.image))}" alt="Shot ${esc(s.id ?? i + 1)}">` : frame(s, r, b)}</div><h2><b>${esc(s.id ?? i + 1)}</b><span>${s.seconds ? `${tc(from)}, ${s.seconds}s` : 'no length'}</span></h2><p>${short(s.prompt)}</p>${s.camera ? `<p class="k"><b>Camera</b> ${esc(s.camera)}</p>` : ''}${s.audio ? `<p class="k"><b>Sound</b> ${esc(s.audio)}</p>` : ''}${s.note ? `<p class="k"><b>Note</b> ${esc(s.note)}</p>` : ''}</li>`; }).join('\n'), cols = r < 0.7 ? 5 : r < 1.1 ? 4 : 3;
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>\n<style>*{box-sizing:border-box;min-width:0}body{margin:0;background:#f4f3ef;color:#1b1c1e;font:15px/1.45 "Helvetica Neue",Arial,sans-serif;padding:clamp(16px,3vw,44px)}header{display:flex;flex-wrap:wrap;gap:4px 28px;align-items:baseline;border-bottom:3px solid #1b1c1e;padding-bottom:12px;margin-bottom:26px}h1{font-size:clamp(28px,4vw,46px);line-height:1.04;letter-spacing:-.025em;margin:0;flex:1 1 300px}header p{margin:0}.t{display:flex;height:12px;gap:2px;margin:0 0 26px}.t i{background:#e0352b;min-width:3px}.t i:nth-child(even){background:#1b1c1e}ol{list-style:none;margin:0;padding:0;display:grid;gap:30px 24px;grid-template-columns:repeat(auto-fill,minmax(min(100%,${cols === 3 ? 320 : 210}px),1fr))}.f{aspect-ratio:${r};background:#ddd;overflow:hidden}.f svg,.f img{display:block;width:100%;height:100%;object-fit:cover}h2{display:flex;justify-content:space-between;font-size:15px;font-weight:400;margin:9px 0 3px;font-variant-numeric:tabular-nums}h2 b{font-size:20px;line-height:1}p{margin:0;overflow-wrap:anywhere}.k{color:#5a5b5e;font-size:14px;margin-top:3px}.k b{color:#1b1c1e}@media print{@page{size:A4 landscape;margin:11mm}body{background:none;padding:0;font-size:10pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}h1{font-size:22pt}ol{grid-template-columns:repeat(${cols},1fr);gap:7mm 6mm}li{break-inside:avoid}}</style></head>\n<body><svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><marker id="ar" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#e0352b"/></marker></defs></svg><header><h1>${esc(title)}</h1><p>${plural(shots.length, 'shot')}, ${tc(total)}</p>${d.style ? `<p>${esc(d.style)}</p>` : ''}</header>\n<div class="t" aria-hidden="true">${shots.map((s) => `<i style="flex:${+s.seconds || 0.5}"></i>`).join('')}</div>\n<ol>\n${cards}\n</ol></body></html>\n`;
}
await runCli(import.meta.url, HELP, { out: 'str', ratio: 'str', title: 'str', embed: 'bool' }, (o) => {
  let d; try { d = JSON.parse(readText(o._[0])); } catch (e) { if (e instanceof Usage) throw e; throw new Usage(`The shot file is not valid JSON: ${e.message}`); } const ratio = o.ratio || d.ratio || '16:9'; if (!RATIO[ratio]) throw new Usage(`--ratio is one of ${Object.keys(RATIO).join(', ')}`); const shots = Array.isArray(d) ? d : d.shots || []; if (!shots.length) throw new Usage('The file has no shots'); const dir = o._[0] && o._[0] !== '-' ? path.dirname(o._[0]) : '.', miss = []; for (const s of shots) if (s.image && !/^(https?|data):/.test(s.image) && !fs.existsSync(path.resolve(dir, s.image))) { miss.push(s.image); delete s.image; }
  const outDir = o.out ? path.dirname(path.resolve(o.out)) : process.cwd(), picture = (f) => { if (/^(https?|data):/.test(f)) return f; const p = path.resolve(dir, f); if (!o.embed) return path.relative(outDir, p).split(path.sep).map(encodeURIComponent).join('/'); const t = { '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.webp': 'webp', '.gif': 'gif' }[path.extname(p).toLowerCase()] || 'png'; return `data:image/${t};base64,${fs.readFileSync(p).toString('base64')}`; }, page = sheet(d, { ratio, title: o.title || d.title || 'Storyboard', picture }), json = { shots: shots.length, seconds: shots.reduce((s, x) => s + (+x.seconds || 0), 0), missingImages: miss, out: o.out }; if (!o.out) return { text: page, json }; fs.writeFileSync(o.out, page); return { text: `${plural(shots.length, 'shot')} on the sheet. Wrote ${o.out}.${miss.length ? `\nPictures not found, so a sketch was drawn instead: ${miss.join(', ')}` : ''}`, json };
});
