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
import { spawnSync } from 'node:child_process';

// #region audio
/** Decode a WAV buffer to mono samples in -1..1. */
function decodeWav(b) {
  if (b.length < 44 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WAVE') throw new Usage('Not a WAV file'); let p = 12, fmt = null, data = null;
  while (p + 8 <= b.length) { const id = b.toString('latin1', p, p + 4), len = b.readUInt32LE(p + 4), at = p + 8; if (id === 'fmt ') { fmt = { tag: b.readUInt16LE(at), ch: b.readUInt16LE(at + 2), rate: b.readUInt32LE(at + 4), bits: b.readUInt16LE(at + 14) }; if (fmt.tag === 0xfffe && len >= 40) fmt.tag = b.readUInt16LE(at + 24); } else if (id === 'data') { data = b.subarray(at, Math.min(b.length, at + len)); if (fmt) break; } p = at + len + (len & 1); }
  if (!fmt || !data) throw new Usage('Damaged WAV file: no audio data'); const w = fmt.bits / 8, N = Math.floor(data.length / (w * fmt.ch)), x = new Float32Array(N);
  const rd = fmt.tag === 3 ? (w === 8 ? (i) => data.readDoubleLE(i) : (i) => data.readFloatLE(i)) : { 1: (i) => (data[i] - 128) / 128, 2: (i) => data.readInt16LE(i) / 32768, 3: (i) => data.readIntLE(i, 3) / 8388608, 4: (i) => data.readInt32LE(i) / 2147483648 }[w]; if (!rd || (fmt.tag !== 1 && fmt.tag !== 3)) throw new Usage(`Unsupported WAV encoding (tag ${fmt.tag}, ${fmt.bits} bit)`);
  for (let i = 0; i < N; i++) { let s = 0; for (let c = 0; c < fmt.ch; c++) s += rd((i * fmt.ch + c) * w); x[i] = s / fmt.ch; } return { rate: fmt.rate, samples: x, duration: N / fmt.rate };
}
/** Load audio. WAV is read directly; anything else is converted by ffmpeg when it is installed. */
function loadAudio(file, rate = 22050) {
  if (!file) throw new Usage('Give an audio or video file'); if (!fs.existsSync(file)) throw new Usage(`No such file: ${file}`); const b = fs.readFileSync(file); if (b.toString('latin1', 0, 4) === 'RIFF') return decodeWav(b);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(rate), '-c:a', 'pcm_s16le', '-f', 'wav', '-'], { maxBuffer: 1 << 30 }); if (r.error) throw new Usage('This is not a WAV file, and ffmpeg is not installed to convert it'); if (r.status !== 0) throw new Usage(`ffmpeg could not read the audio: ${String(r.stderr).trim().split('\n').pop()}`);
  return decodeWav(r.stdout);
}
const hms = (t, sep = '.') => { const ms = Math.round(t * 1000), p = (v, n = 2) => String(v).padStart(n, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`; };
/** CMX3600 edit list from [{ in, out }] on one source reel. */
function toEdl(segs, title, fps = 25) { const tc = (t) => { const f = Math.round(t * fps), R = Math.round(fps), p = (v) => String(v).padStart(2, '0'); return `${p(Math.floor(f / (R * 3600)))}:${p(Math.floor(f / (R * 60)) % 60)}:${p(Math.floor(f / R) % 60)}:${p(f % R)}`; }; let at = 0; return [`TITLE: ${title}`, 'FCM: NON-DROP FRAME', '', ...segs.map((s, i) => { const a = at; at += s.out - s.in; return `${String(i + 1).padStart(3, '0')}  AX       AA/V  C        ${tc(s.in)} ${tc(s.out)} ${tc(a)} ${tc(at)}`; })].join('\n'); }
// #endregion audio

export const HELP = `
silence-cut: find the dead air in a talking video and build the jump cuts.

  silence-cut talk.mp4                      list what to keep and how much time it saves
  silence-cut talk.mp4 --render out.mp4     cut it with ffmpeg
  silence-cut talk.wav --edl talk.edl       write an edit list for a video editor

  --min S      shortest pause to remove (default 0.6)
  --pad S      air kept on each side of speech (default 0.12)
  --db N       silence level in dB; worked out from the recording when left out
  --fps N      frame rate for the edit list and for clean frame cuts (default 30)
  --json       machine output
`;
/** Loudness in dB for every 10 ms. */
export function levels(x, rate) { const h = Math.round(rate / 100), out = []; for (let i = 0; i + h <= x.length; i += h) { let s = 0; for (let j = i; j < i + h; j++) s += x[j] * x[j]; out.push(10 * Math.log10(s / h + 1e-10)); } return out; }
/** Pick a level between the room noise and the voice. */
export function floorOf(db) { const s = [...db].sort((a, b) => a - b), q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))]; const lo = q(0.1), hi = q(0.92); return hi - lo < 9 ? null : Math.max(lo + 3, Math.min(lo + (hi - lo) * 0.42, hi - 8)); }
export function keepSegments(x, rate, { min = 0.6, pad = 0.12, db } = {}) {
  const L = levels(x, rate), dur = x.length / rate, th = db ?? floorOf(L); if (th === null || !L.length) return { threshold: null, segs: [{ in: 0, out: dur }], dur }; const sm = L.map((_, i) => { let m = -200; for (let k = Math.max(0, i - 1); k <= Math.min(L.length - 1, i + 1); k++) m = Math.max(m, L[k]); return m; }), loud = sm.map((v) => v > th); let segs = []; for (let i = 0; i < loud.length; i++) { if (!loud[i]) continue; let j = i; while (j + 1 < loud.length && loud[j + 1]) j++; if (j - i >= 4) segs.push({ in: i / 100, out: Math.min(dur, (j + 1) / 100) }); i = j; }
  const out = []; for (const s of segs) { const p = out.at(-1); if (p && s.in - p.out < min) p.out = s.out; else out.push({ ...s }); } for (const s of out) { s.in = Math.max(0, s.in - pad); s.out = Math.min(dur, s.out + pad); } return { threshold: th, segs: out, dur };
}
const between = (s) => s.map((x) => `between(t,${x.in.toFixed(3)},${x.out.toFixed(3)})`).join('+');
export const filters = (segs) => ({ video: `select='${between(segs)}',setpts=N/FRAME_RATE/TB`, audio: segs.map((s, i) => `[0:a]atrim=${s.in.toFixed(3)}:${s.out.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.008,afade=t=out:st=${Math.max(0, s.out - s.in - 0.008).toFixed(3)}:d=0.008[a${i}]`).join(';') + `;${segs.map((_, i) => `[a${i}]`).join('')}concat=n=${segs.length}:v=0:a=1[a]` });
await runCli(import.meta.url, HELP, { min: 'num', pad: 'num', db: 'num', fps: 'num', edl: 'str', render: 'str' }, (o) => {
  const file = o._[0], a = loadAudio(file, 16000), fps = o.fps || 30, r = keepSegments(a.samples, a.rate, { min: o.min ?? 0.6, pad: o.pad ?? 0.12, db: o.db }); if (!r.segs.length) return { text: 'The whole recording is below the silence level.', json: { segments: [] }, code: 1 }; const segs = r.segs.map((s) => ({ in: Math.round(s.in * fps) / fps, out: Math.min(r.dur, Math.round(s.out * fps) / fps) })), kept = segs.reduce((s, x) => s + x.out - x.in, 0), T = [];
  if (r.threshold === null) T.push('The voice and the background are too close in level to tell apart. Set --db yourself, for example --db -35.'); T.push(...segs.slice(0, 40).map((s, i) => `${String(i + 1).padStart(3)}  ${hms(s.in)}  ${hms(s.out)}  ${(s.out - s.in).toFixed(2)}s`)); if (segs.length > 40) T.push(`     ... ${segs.length - 40} more`); T.push('', `Keeps ${kept.toFixed(1)}s of ${r.dur.toFixed(1)}s, ${plural(segs.length, 'piece')}. Removes ${(r.dur - kept).toFixed(1)}s (${Math.round((1 - kept / r.dur) * 100)}%).${r.threshold === null ? '' : ` Silence level ${r.threshold.toFixed(0)} dB.`}`); if (o.edl) { fs.writeFileSync(o.edl, toEdl(segs, path.basename(file), fps) + '\n'); T.push(`Wrote ${o.edl}`); }
  if (o.render) { if (path.resolve(o.render) === path.resolve(file)) throw new Usage('--render must be a different file from the source'); const p = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=codec_type:stream_disposition=attached_pic', '-of', 'csv=p=0', file], { encoding: 'utf8' }); if (p.error) throw new Usage('ffmpeg is not installed'); const vid = /video,0/.test(p.stdout), f = filters(segs), g = (vid ? `[0:v]split=${segs.length}${segs.map((_, i) => `[s${i}]`).join('')};${segs.map((s, i) => `[s${i}]trim=${s.in.toFixed(3)}:${s.out.toFixed(3)},setpts=PTS-STARTPTS[v${i}]`).join(';')};${segs.map((_, i) => `[v${i}]`).join('')}concat=n=${segs.length}:v=1:a=0[v];` : '') + f.audio, x = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-filter_complex', g, ...(vid ? ['-map', '[v]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18'] : []), '-map', '[a]', o.render], { encoding: 'utf8', maxBuffer: 1 << 26 }); if (x.status !== 0) throw new Error(`ffmpeg failed: ${x.stderr.trim().split('\n').pop()}`); T.push(`Wrote ${o.render}`); }
  return { text: T.join('\n'), json: { duration: r.dur, kept, thresholdDb: r.threshold, segments: segs, filter: filters(segs) } };
});
