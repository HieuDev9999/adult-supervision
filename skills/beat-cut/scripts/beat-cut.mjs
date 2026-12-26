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
beat-cut: find the beats in a track and lay out cuts on them, so an AI edit lands on the music.

  beat-cut song.wav                          tempo, beats and a cut list
  beat-cut song.mp3 --every 4 --length 30    one cut every 4 beats, for 30 seconds
  beat-cut song.wav --clips 12 --edl cuts.edl

  --every N     beats per shot (default 4)
  --clips N     exact number of shots instead of --every
  --length S    stop after this many seconds
  --start S     skip this much of the track first
  --energy      cut faster where the music is louder
  --edl FILE    write an edit list for video editors
  --fps N       frame rate of the edit (default 30); cuts are rounded to whole frames
  --json        machine output

WAV files need nothing else. Other formats are converted by ffmpeg when it is installed.
`;
/** In-place radix-2 FFT. */
export function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } } for (let len = 2; len <= n; len <<= 1) { const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr; re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti; const x = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = x; } } } }
/** Onset strength: how much each band grew since the last frame, on a log scale. */
export function onsets(x, rate) {
  const N = 1024, hop = Math.max(1, Math.round(rate / 100)), n = Math.max(0, Math.floor((x.length - N) / hop) + 1), env = new Float64Array(n), loud = new Float64Array(n), win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)), B = 24, edges = Array.from({ length: B + 1 }, (_, i) => Math.max(1, Math.round(((40 * (Math.min(rate / 2.2, 9000) / 40) ** (i / B)) * N) / rate))); let prev = null;
  for (let f = 0; f < n; f++) { const re = new Float64Array(N), im = new Float64Array(N); let e = 0; for (let i = 0; i < N; i++) { const v = x[f * hop + i]; e += v * v; re[i] = v * win[i]; } loud[f] = Math.sqrt(e / N); fft(re, im); const cur = new Float64Array(B); for (let b = 0; b < B; b++) { let s = 0; const hi = Math.max(edges[b] + 1, edges[b + 1]); for (let k = edges[b]; k < hi; k++) s += Math.hypot(re[k], im[k]); cur[b] = Math.log1p(10 * (s / (hi - edges[b]))); } if (prev) for (let b = 0; b < B; b++) env[f] += Math.max(0, cur[b] - prev[b]); prev = cur; }
  const w = 50, out = new Float64Array(n); let s = 0; const pre = new Float64Array(n + 1); for (let i = 0; i < n; i++) pre[i + 1] = s += env[i]; for (let i = 0; i < n; i++) { const a = Math.max(0, i - w), b = Math.min(n, i + w + 1); out[i] = Math.max(0, env[i] - (pre[b] - pre[a]) / (b - a)); } const sd = Math.sqrt(out.reduce((t, v) => t + v * v, 0) / (n || 1)) || 1; return { env: out.map((v) => v / sd), loud, fps: rate / hop, offset: N / 2 / rate };
}
/** Tempo from autocorrelation, with a gentle preference for tempos near 115. */
export function tempo(env, fps) { const ac = (lag) => { let s = 0; const a = Math.floor(lag), t = lag - a; for (let i = 0; i + a + 1 < env.length; i++) s += env[i] * (env[i + a] * (1 - t) + env[i + a + 1] * t); return s / Math.max(1, env.length - a); }; let best = [0, 0]; for (let bpm = 55; bpm <= 210; bpm += 0.25) { const lag = (60 * fps) / bpm; if (lag * 2 > env.length) continue; const s = (ac(lag) + 0.5 * ac(lag * 2) + 0.25 * ac(lag * 4)) * Math.exp(-0.5 * (Math.log2(bpm / 115) / 0.9) ** 2); if (s > best[1]) best = [bpm, s]; } const flat = ac(0) || 1; return { bpm: best[0], strength: best[1] / flat }; }
/** Beat tracking by dynamic programming (Ellis, 2007). */
export function beats(env, fps, bpm, tight = 100) { const P = (60 * fps) / bpm, n = env.length, D = new Float64Array(n), B = new Int32Array(n).fill(-1); if (!n || !bpm) return []; for (let i = 0; i < n; i++) { let m = -Infinity, at = -1; for (let j = Math.max(0, Math.round(i - 2 * P)); j <= i - P / 2; j++) { const v = D[j] - tight * Math.log((i - j) / P) ** 2; if (v > m) { m = v; at = j; } } D[i] = env[i] + (at >= 0 && m > 0 ? m : 0); if (at >= 0 && m > 0) B[i] = at; } let e = n - 1, top = -Infinity; for (let i = Math.max(0, Math.floor(n - P * 1.2)); i < n; i++) if (D[i] > top) { top = D[i]; e = i; } const out = []; for (let i = e; i >= 0; i = B[i]) out.push(i); return out.reverse(); }
export function analyse(audio, { start = 0, length } = {}) { const a = Math.round(start * audio.rate), b = length ? Math.min(audio.samples.length, a + Math.round((length + 2) * audio.rate)) : audio.samples.length, x = audio.samples.subarray(a, b), o = onsets(x, audio.rate), t = tempo(o.env, o.fps); let bt = t.bpm ? beats(o.env, o.fps, t.bpm).map((f) => f / o.fps + o.offset) : []; const end = length ? Math.min(x.length / audio.rate, length) : x.length / audio.rate; bt = bt.filter((v) => v <= end + 0.01); if (bt.length > 3) { const n = bt.length, mx = (n - 1) / 2, my = bt.reduce((s, v) => s + v, 0) / n, sl = bt.reduce((s, v, i) => s + (i - mx) * (v - my), 0) / bt.reduce((s, _, i) => s + (i - mx) ** 2, 0); t.bpm = 60 / sl; } const lv = (p) => o.loud[Math.min(o.loud.length - 1, Math.max(0, Math.round((p - o.offset) * o.fps)))] || 0; return { bpm: Math.round(t.bpm * 10) / 10, strength: +t.strength.toFixed(3), beats: bt, level: lv, end }; }
/** Turn beats into shots whose edges sit on whole frames. */
export function cuts(an, { every = 4, clips, energy, fps = 30 } = {}) {
  const b = [...an.beats], q = (t) => Math.round(t * fps) / fps; if (b.length < 2) return []; if (b[0] > 0.25) b.unshift(0); else b[0] = 0; let idx = [0];
  if (clips) { if (clips > b.length) throw new Usage(`Only ${b.length} beats there, which is fewer than ${clips} shots`); idx = Array.from({ length: clips }, (_, i) => Math.round((i * (b.length - (an.end - b.at(-1) < 0.2 ? 1 : 0))) / clips)); } else { const lv = b.map((t, i) => { let s = 0, n = 0; for (let k = t; k < (b[i + 1] ?? an.end); k += 0.05) { s += an.level(k); n++; } return n ? s / n : 0; }), sorted = [...lv].sort((x, y) => x - y), med = sorted[sorted.length >> 1] || 1; let i = 0; while (true) { const step = energy ? (lv[i] > med * 1.25 ? Math.max(1, every / 2) : lv[i] < med * 0.7 ? every * 2 : every) : every; i += Math.max(1, Math.round(step)); if (i >= b.length) break; idx.push(i); } }
  const edge = idx.map((i) => q(b[i])), end = q(an.end); if (end - edge.at(-1) < 0.3 && edge.length > 1 && !clips) edge.pop(); return edge.map((t, i) => ({ shot: i + 1, in: t, out: edge[i + 1] ?? end })).map((s) => ({ ...s, length: +(s.out - s.in).toFixed(4), frames: Math.round((s.out - s.in) * fps) }));
}
await runCli(import.meta.url, HELP, { every: 'num', clips: 'num', length: 'num', start: 'num', energy: 'bool', edl: 'str', fps: 'num' }, (o) => {
  const a = loadAudio(o._[0]), an = analyse(a, { start: o.start || 0, length: o.length }), fps = o.fps || 30; if (an.beats.length < 4) return { text: 'No steady beat found. Cut by ear, or give a track with clear drums.', json: { bpm: null, beats: [] }, code: 1 }; if (o.every !== undefined && !(o.every >= 1)) throw new Usage('--every is 1 or more'); const c = cuts(an, { every: o.every || 4, clips: o.clips, energy: o.energy, fps }); if (o.edl) fs.writeFileSync(o.edl, toEdl(c, path.basename(o._[0]), fps) + '\n');
  const T = [`${an.bpm} BPM, ${plural(an.beats.length, 'beat')} in ${an.end.toFixed(1)}s${an.strength < 0.12 ? '. The beat is weak, so check the first cuts by ear' : ''}.`, '', 'shot      in     out  length  frames', ...c.map((s) => `${String(s.shot).padStart(4)} ${s.in.toFixed(3).padStart(7)} ${s.out.toFixed(3).padStart(7)} ${s.length.toFixed(3).padStart(7)} ${String(s.frames).padStart(7)}`)]; if (o.edl) T.push('', `Wrote ${o.edl}`); return { text: T.join('\n'), json: { bpm: an.bpm, strength: an.strength, offset: o.start || 0, beats: an.beats.map((b) => +b.toFixed(3)), shots: c } };
});
