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

export const HELP = `
cutlist: describe an edit in a short JSON file and get an ffmpeg command whose timing is right.

  cutlist edit.json                 check the edit and print the command
  cutlist edit.json --render        run it
  cutlist --example                 print a sample edit file

  --no-probe    do not look inside the media files (then every clip needs "out")
  --json        machine output

It works out crossfade offsets, keeps sound and picture the same length, mixes sizes and frame rates, adds silence to
clips that have no sound, and lowers the music under speech.
`;
export const SIZES = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350] }, FADES = new Set('fade dissolve wipeleft wiperight wipeup wipedown slideleft slideright slideup slidedown circlecrop circleopen circleclose fadeblack fadewhite smoothleft smoothright smoothup smoothdown radial pixelize zoomin hblur coverleft coverright revealleft revealright'.split(' '));
const EXAMPLE = { size: '9:16', fps: 30, output: 'final.mp4', clips: [{ file: 'shot1.mp4', in: 0.5, out: 3.5, title: 'Coffee at 6 am' }, { file: 'shot2.mp4', in: 0, out: 4, speed: 1.5, fit: 'blur', transition: { type: 'dissolve', length: 0.5 } }, { file: 'photo.jpg', out: 2.5, zoom: true }], music: { file: 'song.mp3', volume: 0.5, duck: true, fadeOut: 1.5 } };
const n3 = (v) => String(+v.toFixed(3)), img = (f) => /\.(png|jpe?g|webp|bmp)$/i.test(f);
export function probe(file) { const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height,duration', '-of', 'json', file], { encoding: 'utf8' }); if (r.error) throw new Usage('ffprobe is not installed. Install ffmpeg, or use --no-probe'); if (r.status !== 0) return null; const j = JSON.parse(r.stdout), v = j.streams.find((s) => s.codec_type === 'video'), a = j.streams.find((s) => s.codec_type === 'audio'); return { duration: +(v?.duration || j.format?.duration || 0), width: v?.width, height: v?.height, video: !!v, audio: !!a, length: +(j.format?.duration || 0) }; }
/** Check an edit and work out the timeline. */
export function compile(e, info = {}, dir = '.') {
  const errs = [], warn = [], size = Array.isArray(e.size) ? e.size : typeof e.size === 'string' && /^\d+x\d+$/.test(e.size) ? e.size.split('x').map(Number) : SIZES[e.size || '16:9'], fps = e.fps || 30; if (!size) errs.push(`size "${e.size}" is not known. Use ${Object.keys(SIZES).join(', ')} or 1280x720`); else if (size.some((v) => v % 2)) errs.push('Width and height must be even numbers'); if (!Array.isArray(e.clips) || !e.clips.length) return { errs: [...errs, '"clips" is empty'], warn }; const clips = [], KEYS = new Set(['file', 'in', 'out', 'speed', 'fit', 'transition', 'title', 'volume', 'zoom', 'mute']);
  e.clips.forEach((c, i) => { const N = `clip ${i + 1}`; for (const k of Object.keys(c)) if (!KEYS.has(k)) warn.push(`${N}: "${k}" is not used`); if (!c.file) return errs.push(`${N}: no file`); const p = info[c.file], still = img(c.file); if (p === null) return errs.push(`${N}: cannot read ${c.file}`); const a = still ? 0 : c.in ?? 0, full = still ? Infinity : p?.duration, z = c.out ?? (still ? 3 : full), sp = c.speed ?? 1; if (z === undefined) return errs.push(`${N}: give "out", because the file was not probed`); if (!(z > a)) return errs.push(`${N}: "out" (${z}) must be after "in" (${a})`); if (full && z > full + 0.05) return errs.push(`${N}: "out" is ${z}s but the file is only ${n3(full)}s long`); if (!(sp >= 0.25 && sp <= 8)) return errs.push(`${N}: speed must be between 0.25 and 8`); if (c.fit && !['crop', 'pad', 'blur'].includes(c.fit)) errs.push(`${N}: fit is crop, pad or blur`); const len = Math.round(((z - a) / sp) * fps) / fps, t = i && c.transition ? (typeof c.transition === 'string' ? { type: c.transition } : c.transition) : null; if (!i && c.transition) warn.push('clip 1: a transition needs a clip before it, so it was dropped'); if (t && !FADES.has(t.type || 'fade')) errs.push(`${N}: transition "${t.type}" is not known. Try ${[...FADES].slice(0, 8).join(', ')}`); clips.push({ ...c, i, still, in: a, out: z, speed: sp, len, fade: t ? Math.round((t.length ?? 0.5) * fps) / fps : 0, type: t?.type || 'fade', sound: !still && !c.mute && (p ? p.audio : true) }); });
  if (errs.length) return { errs, warn }; let at = 0; clips.forEach((c, i) => { if (i) at -= c.fade; c.at = Math.round(at * fps) / fps; at = c.at + c.len; const eat = c.fade + (clips[i + 1]?.fade || 0); if (eat > c.len - 1 / fps) errs.push(`clip ${i + 1} is ${n3(c.len)}s long, too short for ${n3(eat)}s of transitions`); }); const M = e.music; if (M && !M.file) errs.push('music: no file'); if (M && info[M.file] === null) errs.push(`music: cannot read ${M.file}`); if (M && info[M.file] && info[M.file].length < at - (M.in || 0) && !M.loop) warn.push(`The music ends at ${n3(info[M.file].length - (M.in || 0))}s, before the edit does (${n3(at)}s). Add "loop": true to repeat it`); return { errs, warn, clips, size, fps, duration: +at.toFixed(3), music: M, output: e.output || 'out.mp4' };
}
/** Escape a value twice, as ffmpeg asks: once for the filter's options, once for the graph. */
const esc = (s) => String(s).trim().replace(/[\\':]/g, '\\$&').replace(/[\\'[\],;]/g, '\\$&');
export function toArgs(p, { font } = {}) {
  const [W, H] = p.size, f = p.fps, a = ['-y'], G = []; for (const c of p.clips) { if (c.still) a.push('-loop', '1', '-framerate', String(f), '-t', n3(c.len + 0.2), '-i', c.file); else a.push('-ss', n3(c.in), '-t', n3(c.out - c.in), '-i', c.file); } if (p.music) { if (p.music.loop) a.push('-stream_loop', '-1'); if (p.music.in) a.push('-ss', n3(p.music.in)); a.push('-i', p.music.file); }
  p.clips.forEach((c, i) => {
    const big = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`, small = `scale=${W}:${H}:force_original_aspect_ratio=decrease`, fit = c.fit || 'crop', head = `[${i}:v]setpts=(PTS-STARTPTS)/${c.speed},fps=${f}`; const tail = `${c.zoom ? `,scale=${W * 2}:${H * 2},zoompan=z='min(1+0.0008*on,1.15)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${f}` : ''},setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=1,trim=duration=${n3(c.len)},setpts=PTS-STARTPTS${c.title ? `,drawtext=text=${esc(c.title)}:expansion=none:${font ? `fontfile=${esc(font)}:` : ''}fontsize=${Math.round(Math.min(W, H) * 0.065)}:fontcolor=white:borderw=${Math.round(Math.min(W, H) * 0.005)}:bordercolor=black@0.6:x=(w-text_w)/2:y=h*0.78` : ''},settb=AVTB[v${i}]`;
    G.push(fit === 'blur' ? `${head},split[a${i}][b${i}];[a${i}]${big},boxblur=24:2[c${i}];[b${i}]${small}[d${i}];[c${i}][d${i}]overlay=(W-w)/2:(H-h)/2${tail}` : fit === 'pad' ? `${head},${small},pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2${tail}` : `${head},${big}${tail}`); let tempo = c.speed, chain = ''; while (tempo > 2) { chain += ',atempo=2'; tempo /= 2; } while (tempo < 0.5) { chain += ',atempo=0.5'; tempo /= 0.5; } if (Math.abs(tempo - 1) > 1e-6) chain += `,atempo=${n3(tempo)}`;
    G.push(c.sound ? `[${i}:a]asetpts=PTS-STARTPTS${chain},aresample=48000,aformat=channel_layouts=stereo${c.volume !== undefined ? `,volume=${c.volume}` : ''},apad,atrim=duration=${n3(c.len)},asetpts=PTS-STARTPTS[s${i}]` : `anullsrc=r=48000:cl=stereo,atrim=duration=${n3(c.len)}[s${i}]`);
  });
  let v = 'v0', s = 's0'; for (let i = 1; i < p.clips.length; i++) { const c = p.clips[i]; if (c.fade) { G.push(`[${v}][v${i}]xfade=transition=${c.type}:duration=${n3(c.fade)}:offset=${n3(c.at)},settb=AVTB[x${i}]`, `[${s}][s${i}]acrossfade=d=${n3(c.fade)}:c1=tri:c2=tri[y${i}]`); } else G.push(`[${v}][v${i}]concat=n=2:v=1:a=0,settb=AVTB[x${i}]`, `[${s}][s${i}]concat=n=2:v=0:a=1[y${i}]`); v = `x${i}`; s = `y${i}`; }
  if (p.music) { const k = p.clips.length, m = p.music, out = m.fadeOut ?? 1; G.push(`[${k}:a]asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,volume=${m.volume ?? 0.6},apad,atrim=duration=${n3(p.duration)}${out ? `,afade=t=out:st=${n3(Math.max(0, p.duration - out))}:d=${out}` : ''}[mu]`); if (m.duck) G.push(`[${s}]asplit[k1][k2]`, `[mu][k2]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350[md]`, `[k1][md]amix=inputs=2:duration=first:normalize=0[am]`); else G.push(`[${s}][mu]amix=inputs=2:duration=first:normalize=0[am]`); s = 'am'; } G.push(`[${s}]alimiter=limit=0.95[aout]`);
  return [...a, '-filter_complex', G.join(';'), '-map', `[${v}]`, '-map', '[aout]', '-t', n3(p.duration), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', p.output];
}
const sh = (x) => (/^[\w@%+=:,./-]+$/.test(x) ? x : `'${x.replace(/'/g, `'\\''`)}'`);
await runCli(import.meta.url, HELP, { render: 'bool', 'no-probe': 'bool', example: 'bool' }, (o) => {
  if (o.example) return { text: JSON.stringify(EXAMPLE, null, 2) }; let e; const src = readText(o._[0]); try { e = JSON.parse(src); } catch (x) { throw new Usage(`The edit file is not valid JSON: ${x.message}`); } const info = {}, dir = o._[0] && o._[0] !== '-' ? path.dirname(o._[0]) : '.', fix = (f) => (f && !path.isAbsolute(f) && dir !== '.' ? path.join(dir, f) : f); for (const c of e.clips || []) c.file = fix(c.file); if (e.music) e.music.file = fix(e.music.file); if (e.output) e.output = fix(e.output);
  if (!o['no-probe']) for (const f of new Set([...(e.clips || []).map((c) => c.file), e.music?.file].filter(Boolean))) info[f] = fs.existsSync(f) ? probe(f) : null; const p = compile(e, info); if (p.errs.length) return { text: ['The edit cannot be built:', ...p.errs.map((x) => `  ${x}`)].join('\n'), json: p, code: 1 }; if ([...p.clips.map((c) => c.file), p.music?.file].some((f) => f && path.resolve(f) === path.resolve(p.output))) throw new Usage('The output would overwrite one of the clips'); const args = toArgs(p), T = ['clip   starts   length  file', ...p.clips.map((c) => `${String(c.i + 1).padStart(4)} ${n3(c.at).padStart(8)} ${n3(c.len).padStart(8)}  ${path.basename(c.file)}${c.fade ? `  (${c.type}, ${n3(c.fade)}s)` : ''}`), '', `Total ${n3(p.duration)}s, ${p.size.join('x')} at ${p.fps} fps.`, ...p.warn.map((w) => `Note: ${w}`)];
  if (o.render) { const r = spawnSync('ffmpeg', ['-v', 'error', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 }); if (r.status !== 0) throw new Error(`ffmpeg failed: ${(r.stderr || r.error?.message || '').trim().split('\n').slice(-3).map((l) => l.slice(0, 260)).join(' | ')}`); const got = probe(p.output); T.push(`Wrote ${p.output}, ${n3(got.length)}s.`); if (Math.abs(got.length - p.duration) > 0.15) T.push(`Expected ${n3(p.duration)}s. Check the end of the file.`); } else T.push('', ['ffmpeg', ...args].map(sh).join(' ')); return { text: T.join('\n'), json: { duration: p.duration, clips: p.clips, warnings: p.warn, args } };
});
