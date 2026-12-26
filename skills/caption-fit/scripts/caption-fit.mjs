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
caption-fit: turn raw speech-to-text into captions people can read, with karaoke timing when you want it.

  caption-fit words.json --out talk.srt           from Whisper-style JSON with word times
  caption-fit rough.srt --out clean.vtt           from an existing caption file
  caption-fit words.json --style short --out k.ass   big two-to-four word captions, each word lit as it is said

  --style NAME   film (42 letters, 2 lines), web (default: 37 letters, 2 lines) or short (18 letters, 1 line)
  --chars N      letters per line
  --lines N      lines per caption
  --cps N        fastest reading speed, letters per second (default 20)
  --json         machine output

The output format follows the file ending: .srt, .vtt or .ass. Without --out it prints SRT.
`;
const STYLES = { film: { chars: 42, lines: 2, cps: 17, min: 0.83, max: 7, gap: 0.6 }, web: { chars: 37, lines: 2, cps: 20, min: 0.8, max: 6, gap: 0.7 }, short: { chars: 18, lines: 1, cps: 30, min: 0.25, max: 2, gap: 0.35 } };
const T = (s) => { const m = /(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})/.exec(s); return m ? +(m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, '0') / 1000 : null; }, F = (t, sep) => { const ms = Math.max(0, Math.round(t * 1000)), p = (v, n = 2) => String(v).padStart(n, '0'); return `${p(Math.floor(ms / 36e5))}:${p(Math.floor(ms / 6e4) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`; }, size = (s) => [...s].length;
/** Read words with times from Whisper, OpenAI, Deepgram or AssemblyAI JSON, or from SRT and VTT. */
export function readWords(src) {
  const t = src.trim(); if (/^[[{]/.test(t)) { let j; try { j = JSON.parse(t); } catch (e) { throw new Usage(`The JSON does not parse: ${e.message}`); } const ms = Array.isArray(j.words) && j.audio_duration !== undefined && !j.segments, seg = j.segments || j.transcription || (Array.isArray(j) ? j : []); const list = j.results?.channels?.[0]?.alternatives?.[0]?.words || (seg.some?.((s) => s.words) ? seg.flatMap((s) => s.words || split(s)) : Array.isArray(j.words) ? j.words : seg.flatMap(split)); const w = list.map((x) => ({ text: String(x.punctuated_word ?? x.word ?? x.text ?? '').trim(), start: +(x.start ?? x.start_time) / (ms ? 1000 : 1), end: +(x.end ?? x.end_time) / (ms ? 1000 : 1) })).filter((x) => x.text); if (!w.length) throw new Usage('No words with times found in the JSON'); return tidy(w); }
  const out = []; for (const b of t.replace(/\r/g, '').split(/\n\s*\n/)) { const L = b.split('\n'), i = L.findIndex((l) => l.includes('-->')); if (i < 0) continue; const [a, z] = L[i].split('-->').map(T); if (a === null || z === null) continue; out.push(...split({ start: a, end: z, text: L.slice(i + 1).join(' ').replace(/<[^>]+>|\{\\[^}]*\}/g, '') })); } if (!out.length) throw new Usage('No captions found. Give JSON with word times, SRT or VTT.'); return tidy(out);
}
function split(s) { const w = String(s.text || '').trim().split(/\s+/).filter(Boolean), a = +(s.start ?? 0), z = +(s.end ?? a), n = w.reduce((k, x) => k + size(x) + 1, 0); let at = a; return w.map((x) => { const d = ((z - a) * (size(x) + 1)) / n, r = { text: x, start: at, end: at + d }; at += d; return r; }); }
function tidy(w) { let last = 0; for (let i = 0; i < w.length; i++) { const x = w[i]; if (!Number.isFinite(x.start)) x.start = last; if (!Number.isFinite(x.end)) x.end = w[i + 1]?.start > x.start ? w[i + 1].start : x.start + 0.2; x.start = Math.max(x.start, last); x.end = Math.max(x.end, x.start + 0.02); last = x.start; } for (let i = 0; i + 1 < w.length; i++) if (w[i].end > w[i + 1].start) w[i].end = Math.max(w[i].start + 0.01, w[i + 1].start); return w; }
const SOFT = new Set('a an the of to in on at for and or but with from by as is are was were be been that this my your his her its our their if so not no i we you he she they it'.split(' '));
/** Break words into lines of even length, not leaving small words hanging at a line end. */
export function wrap(words, chars, lines) { const n = words.length, L = words.map(size), memo = new Map(), go = (i, k) => { if (i === n) return [0, []]; if (!k) return [Infinity, []]; const key = i * 9 + k; if (memo.has(key)) return memo.get(key); let best = [Infinity, []], len = -1; for (let j = i; j < n; j++) { len += L[j] + 1; if (len > chars && j > i) break; const [c, r] = go(j + 1, k - 1); if (c === Infinity) continue; const hang = j + 1 < n && SOFT.has(words[j].toLowerCase()) ? 60 : 0, punct = j + 1 < n && /[,.;:?!]$/.test(words[j]) ? -40 : 0, cost = c + ((chars - len) / 4) ** 2 + hang + punct + (len > chars ? 1e4 : 0); if (cost < best[0]) best = [cost, [words.slice(i, j + 1).join(' '), ...r]]; } memo.set(key, best); return best; }; for (let k = 1; k <= lines; k++) { const r = go(0, k); if (r[0] < 1e4) return r[1]; } const r = go(0, lines); return r[0] === Infinity ? null : r[1]; }
export function fit(words, o = {}) {
  const S = { ...STYLES[o.style || 'web'], ...Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) }, caps = []; let cur = []; const flush = () => { if (cur.length) caps.push(cur); cur = []; };
  for (let i = 0; i < words.length; i++) {
    const w = words[i], p = cur.at(-1); if (p) { const next = [...cur, w], gap = w.start - p.end, fits = wrap(next.map((x) => x.text), S.chars, S.lines), long = w.end - cur[0].start > S.max, stop = /[.?!…]["')\]]*$/.test(p.text) && !/^(mr|mrs|ms|dr|st|vs|e\.g|i\.e|etc)\.$/i.test(p.text) && !(/^no\.$/i.test(p.text) && /^\d/.test(w.text)), comma = /[,;:]$/.test(p.text) && size(cur.map((x) => x.text).join(' ')) > S.chars * S.lines * 0.55; if (!fits || long || gap > S.gap || stop || comma) { if (!fits && cur.length > 2 && !stop) { let k = cur.length; while (k > 1 && cur.length - k < 3 && SOFT.has(cur[k - 1].text.toLowerCase())) k--; const tail = cur.slice(k); cur = cur.slice(0, k); flush(); cur = tail; } else flush(); } } cur.push(w);
  } flush();
  for (let i = 1; i < caps.length; i++) { const a = caps[i - 1], b = caps[i], len = (c) => size(c.map((x) => x.text).join(' ')); if (len(b) >= S.chars * 0.4 || b[0].start - a.at(-1).end > S.gap || /[.?!\u2026]["')\]]*$/.test(a.at(-1).text)) continue; const both = [...a, ...b]; let best = null; for (let k = 1; k < both.length; k++) { const l = both.slice(0, k), r = both.slice(k); if (!wrap(l.map((x) => x.text), S.chars, S.lines) || !wrap(r.map((x) => x.text), S.chars, S.lines) || both.at(-1).end - r[0].start > S.max) continue; const cost = Math.abs(len(l) - len(r)) - (/[,;:]$/.test(l.at(-1).text) ? S.chars * 0.7 : 0) + (SOFT.has(l.at(-1).text.toLowerCase()) ? S.chars * 0.4 : 0); if (!best || cost < best[0]) best = [cost, l, r]; } if (best) { caps[i - 1] = best[1]; caps[i] = best[2]; } }
  const out = caps.map((c) => ({ start: c[0].start, end: c.at(-1).end, words: c, lines: wrap(c.map((x) => x.text), S.chars, S.lines) || [c.map((x) => x.text).join(' ')] })); out.forEach((c, i) => { const next = out[i + 1]?.start ?? Infinity, need = Math.max(S.min, size(c.lines.join(' ')) / S.cps), want = Math.min(next - 0.04, c.start + need); if (want > c.end) c.end = want; const spare = next - c.end; if (spare > 0 && spare < 0.25) c.end = Math.max(c.start + 0.1, next - 0.04); if (c.end > next) c.end = next; c.cps = +(size(c.lines.join(' ')) / Math.max(0.1, c.end - c.start)).toFixed(1); c.fast = c.cps > S.cps + 0.5; }); return { captions: out, style: S };
}
export const srt = (c) => c.map((x, i) => `${i + 1}\n${F(x.start, ',')} --> ${F(x.end, ',')}\n${x.lines.join('\n')}\n`).join('\n'), vtt = (c) => `WEBVTT\n\n${c.map((x) => `${F(x.start, '.')} --> ${F(x.end, '.')}\n${x.lines.map((l) => l.replace(/&/g, '&amp;').replace(/</g, '&lt;')).join('\n')}\n`).join('\n')}`;
export function ass(c, st) { const t = (s) => { const cs = Math.max(0, Math.round(s * 100)); return `${Math.floor(cs / 36e4)}:${String(Math.floor(cs / 6000) % 60).padStart(2, '0')}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`; }, tall = st.lines === 1, [w, h, f, mv] = tall ? [1080, 1920, 96, 620] : [1920, 1080, 60, 70], esc = (s) => s.replace(/[{}]/g, '').replace(/\\/g, '/'); return `[Script Info]\nScriptType: v4.00+\nPlayResX: ${w}\nPlayResY: ${h}\nWrapStyle: 2\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Main,Arial,${f},&H0000E5FF,&H00FFFFFF,&H00101010,&H80000000,-1,0,0,0,100,100,0,0,1,${tall ? 6 : 3},0,2,60,60,${mv},1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${c.map((x) => { let k = 0, at = x.start; const body = x.lines.map((l) => l.split(' ').map((_, i, a) => { const q = x.words[k++], lead = Math.round((q.start - at) * 100), d = Math.max(1, Math.round((q.end - q.start) * 100)); at = q.start + d / 100; return `${lead > 0 ? `{\\k${lead}}` : ''}{\\kf${d}}${esc(q.text)}${i < a.length - 1 ? ' ' : ''}`; }).join('')).join('\\N'); return `Dialogue: 0,${t(x.start)},${t(x.end)},Main,,0,0,0,,${body}`; }).join('\n')}\n`; }
await runCli(import.meta.url, HELP, { style: 'str', chars: 'num', lines: 'num', cps: 'num', out: 'str' }, (o) => {
  if (o.style && !STYLES[o.style]) throw new Usage('--style is film, web or short'); const ext = o.out ? path.extname(o.out) : '.srt'; if (!['.srt', '.vtt', '.ass'].includes(ext)) throw new Usage('--out ends in .srt, .vtt or .ass'); if (o._[0] && o.out && path.resolve(o._[0]) === path.resolve(o.out)) throw new Usage('--out must be a different file from the source'); const w = readWords(readText(o._[0])), r = fit(w, { style: o.style, chars: o.chars, lines: o.lines, cps: o.cps }), body = ext === '.srt' ? srt(r.captions) : ext === '.vtt' ? vtt(r.captions) : ass(r.captions, r.style), fast = r.captions.filter((c) => c.fast), json = { words: w.length, captions: r.captions.map(({ words, ...c }) => c), tooFast: fast.length };
  if (!o.out) return { text: body.trimEnd(), json }; fs.writeFileSync(o.out, body); return { text: `${plural(w.length, 'word')} in ${plural(r.captions.length, 'caption')}. Wrote ${o.out}.${fast.length ? `\n${plural(fast.length, 'caption')} read faster than ${r.style.cps} letters a second, because the speaker does: ${fast.slice(0, 5).map((c) => F(c.start, '.')).join(', ')}` : ''}`, json };
});
