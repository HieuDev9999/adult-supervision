import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { run, folder, load, has, wav } from './helper.mjs';

const FF = has('ffmpeg') && has('ffprobe');
const read = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');
const seconds = (f, kind) => +spawnSync('ffprobe', ['-v', 'error', '-select_streams', kind, '-show_entries', 'stream=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout;

// beat-cut
/** A click track with a little noise. The first beat is at `lead` seconds. */
const clicks = (bpm, sec, lead = 0.15, rate = 8000) => { let s = 5; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5, x = Array.from({ length: sec * rate }, () => rnd() * 0.03); for (let b = 0; lead + (b * 60) / bpm < sec; b++) { const at = Math.round((lead + (b * 60) / bpm) * rate); for (let i = 0; i < 700 && at + i < x.length; i++) x[at + i] += 0.6 * Math.sin(i * 0.5) * Math.exp(-i / 120); } return wav(x, rate); };
for (const bpm of [80, 96, 110, 124, 138]) test(`beat-cut: finds ${bpm} BPM and puts beats where they are`, () => {
  const d = folder({ 's.wav': clicks(bpm, 20) }), j = run('beat-cut', ['s.wav', '--json'], { cwd: d }).json(), one = 60 / bpm;
  assert.ok(Math.abs(j.bpm - bpm) < 1, `${j.bpm}`);
  const off = j.beats.slice(2, -2).map((t) => { const p = (t - 0.15) / one; return Math.abs(p - Math.round(p)) * one; });
  assert.ok(Math.max(...off) < 0.06, `${Math.max(...off)}`);
});
test('beat-cut: cuts sit on whole frames, touch each other and fill the length', () => {
  const d = folder({ 's.wav': clicks(120, 20) }), s = run('beat-cut', ['s.wav', '--json', '--every', '4', '--length', '16', '--fps', '25'], { cwd: d }).json().shots;
  assert.equal(s[0].in, 0);
  assert.ok(Math.abs(s.at(-1).out - 16) < 0.05);
  s.forEach((x, i) => { assert.ok(Math.abs(x.in * 25 - Math.round(x.in * 25)) < 1e-6); if (i) assert.equal(x.in, s[i - 1].out); });
  assert.equal(run('beat-cut', ['s.wav', '--json', '--clips', '7'], { cwd: d }).json().shots.length, 7);
});
test('beat-cut: writes an edit list, and says so when there is no beat', () => {
  const d = folder({ 's.wav': clicks(120, 12), 'quiet.wav': wav(new Array(80000).fill(0)) });
  run('beat-cut', ['s.wav', '--edl', 'c.edl'], { cwd: d });
  assert.match(read(d, 'c.edl'), /^TITLE:[\s\S]*001 /);
  assert.equal(run('beat-cut', ['quiet.wav'], { cwd: d }).code, 1);
});

// silence-cut
const talk = (parts, rate = 8000) => { let s = 9; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5; return wav(parts.flatMap(([sec, on]) => Array.from({ length: Math.round(sec * rate) }, (_, i) => rnd() * 0.004 + (on ? 0.3 * Math.sin(i * 0.12) * (0.6 + 0.4 * Math.sin(i / 500)) : 0))), rate); };
test('silence-cut: keeps speech, drops long pauses, leaves short ones', () => {
  const d = folder({ 't.wav': talk([[1, 0], [2, 1], [0.3, 0], [1, 1], [2, 0], [1.5, 1], [1, 0]]) }), j = run('silence-cut', ['t.wav', '--json', '--pad', '0.1'], { cwd: d }).json();
  assert.equal(j.segments.length, 2);
  assert.ok(Math.abs(j.segments[0].in - 0.9) < 0.06 && Math.abs(j.segments[0].out - 4.4) < 0.06, JSON.stringify(j.segments));
  assert.ok(Math.abs(j.segments[1].in - 6.2) < 0.06 && Math.abs(j.segments[1].out - 7.9) < 0.06, JSON.stringify(j.segments));
});
test('silence-cut: renders a file as long as it promised', { skip: !FF }, () => {
  const d = folder({ 't.wav': talk([[1, 0], [2, 1], [2, 0], [1.5, 1], [1, 0]]) });
  spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=160x90:r=30:d=7.5', '-i', 't.wav', '-shortest', '-pix_fmt', 'yuv420p', 't.mp4'], { cwd: d });
  const r = run('silence-cut', ['t.mp4', '--render', 'o.mp4', '--json'], { cwd: d });
  assert.equal(r.code, 0, r.err);
  for (const k of ['v', 'a']) assert.ok(Math.abs(seconds(path.join(d, 'o.mp4'), k) - r.json().kept) < 0.12, `${k}: ${seconds(path.join(d, 'o.mp4'), k)} of ${r.json().kept}`);
  assert.equal(run('silence-cut', ['t.mp4', '--render', 't.mp4'], { cwd: d }).code, 2);
});

// caption-fit
const { readWords, fit, wrap } = await load('caption-fit');
const W = (text, step = 0.3) => text.split(' ').map((w, i) => ({ word: w, start: i * step, end: (i + 1) * step - 0.05 }));
const LONG = 'When we moved into the house in the spring of that year, nobody had lived there for a long time and the garden had grown right up to the windows. We cut a path to the door first. Then we slept.';
test('caption-fit: reads the formats of four speech services', () => {
  const w = W('Hello there my friend');
  const shapes = { whisper: { segments: [{ words: w }] }, openai: { text: 'x', words: w }, deepgram: { results: { channels: [{ alternatives: [{ words: w.map((x) => ({ ...x, punctuated_word: x.word })) }] }] } }, assembly: { audio_duration: 9, words: w.map((x) => ({ text: x.word, start: x.start * 1000, end: x.end * 1000 })) }, segmentsOnly: { segments: [{ start: 0, end: 1.2, text: ' Hello there my friend' }] } };
  for (const [k, j] of Object.entries(shapes)) { const r = readWords(JSON.stringify(j)); assert.equal(r.length, 4, k); assert.equal(r[3].text, 'friend', k); assert.ok(r[3].end < 2, k); }
});
test('caption-fit: every caption fits its style, no word is lost, times never overlap', () => {
  for (const [style, chars, lines] of [['web', 37, 2], ['film', 42, 2], ['short', 18, 1]]) {
    const { captions } = fit(readWords(JSON.stringify({ words: W(LONG) })), { style });
    assert.equal(captions.flatMap((c) => c.lines).join(' '), LONG, style);
    captions.forEach((c, i) => { assert.ok(c.lines.length <= lines); for (const l of c.lines) assert.ok(l.length <= chars, `${style}: ${l}`); assert.ok(c.end > c.start); if (i) assert.ok(c.start >= captions[i - 1].end - 1e-9); });
  }
});
test('caption-fit: does not leave small words hanging at the end of a line', () => {
  assert.deepEqual(wrap('she gave the key to the man next door'.split(' '), 24, 2), ['she gave the key', 'to the man next door']);
  for (const c of fit(readWords(JSON.stringify({ words: W(LONG) })), { style: 'web' }).captions) for (const l of c.lines) assert.doesNotMatch(l, / (the|a|of|to|in|and)$/);
});
test('caption-fit: a new sentence starts a new caption', () => {
  const { captions } = fit(readWords(JSON.stringify({ words: W('Yes. No. Maybe we should ask first.') })), { style: 'web' });
  assert.equal(captions.length, 3);
});
test('caption-fit: writes SRT, VTT and ASS, and reads its own SRT back', () => {
  const d = folder({ 'w.json': { words: W(LONG) } });
  for (const e of ['srt', 'vtt', 'ass']) assert.equal(run('caption-fit', ['w.json', '--out', `o.${e}`], { cwd: d }).code, 0);
  assert.match(read(d, 'o.srt'), /^1\n00:00:00,000 --> 00:00:0\d,\d{3}\n/);
  assert.match(read(d, 'o.vtt'), /^WEBVTT\n\n00:00:00\.000 --> /);
  assert.match(read(d, 'o.ass'), /\{\\kf\d+\}When/);
  assert.equal(readWords(read(d, 'o.srt')).map((x) => x.text).join(' '), LONG);
  assert.equal(run('caption-fit', ['o.srt', '--out', 'o.srt'], { cwd: d }).code, 2);
  assert.equal(run('caption-fit', ['w.json', '--out', 'o.txt'], { cwd: d }).code, 2);
});
test('caption-fit: ffmpeg accepts the karaoke file', { skip: !FF }, () => {
  const d = folder({ 'w.json': { words: W('Look at this {odd} one: 50% off') } });
  run('caption-fit', ['w.json', '--style', 'short', '--out', 'k.ass'], { cwd: d });
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', 'k.ass', '-f', 'ass', '-'], { cwd: d, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Dialogue/);
});

// cutlist
const { compile, toArgs } = await load('cutlist');
test('cutlist: transitions overlap clips, and the total is right', () => {
  const p = compile({ clips: [{ file: 'a.mp4', out: 4 }, { file: 'b.mp4', out: 4, transition: { type: 'fade', length: 1 } }, { file: 'c.mp4', out: 4 }, { file: 'd.mp4', out: 6, speed: 2, transition: 'dissolve' }] });
  assert.deepEqual(p.errs, []);
  assert.deepEqual(p.clips.map((c) => c.at), [0, 3, 7, 10.5]);
  assert.equal(p.duration, 13.5);
});
test('cutlist: refuses edits that cannot work, with a reason', () => {
  const bad = (e, re, info) => { const p = compile(e, info); assert.ok(p.errs.some((x) => re.test(x)), JSON.stringify(p.errs)); };
  bad({ clips: [] }, /empty/);
  bad({ clips: [{ file: 'a.mp4', in: 3, out: 2 }] }, /after/);
  bad({ clips: [{ file: 'a.mp4', out: 9 }] }, /only 5s/, { 'a.mp4': { duration: 5, audio: true } });
  bad({ clips: [{ file: 'a.mp4', out: 2 }, { file: 'b.mp4', out: 1, transition: { length: 2 } }] }, /too short/);
  bad({ clips: [{ file: 'a.mp4', out: 2 }, { file: 'b.mp4', out: 2, transition: 'sparkle' }] }, /not known/);
  bad({ size: '101x99', clips: [{ file: 'a.mp4', out: 2 }] }, /even/);
});
test('cutlist: titles cannot break out of the filter', () => {
  const a = toArgs(compile({ clips: [{ file: 'a.mp4', out: 2, title: "It's 50%: a [b], c; d\\e" }] })).join(' ');
  assert.match(a, /drawtext/);
  assert.ok(a.includes("text=It\\\\\\'s 50%\\\\: a \\[b\\]\\, c\\; d\\\\\\\\e:"), a);
});
test('cutlist: a real render has the promised length, size and sound', { skip: !FF }, () => {
  const d = folder({ 'e.json': { size: '270x480', output: 'o.mp4', clips: [{ file: 'a.mp4', in: 0.5, out: 2.5, title: "It's 50%: a [b], c; d" }, { file: 'silent.mp4', out: 3, speed: 1.5, fit: 'blur', transition: { type: 'wipeleft', length: 0.4 } }, { file: 'p.png', out: 1.5, zoom: true }, { file: 'a.mp4', out: 1, fit: 'pad', speed: 0.5, transition: 'fade' }], music: { file: 's.wav', duck: true, loop: true } }, 's.wav': clicks(120, 2) });
  const ff = (...a) => assert.equal(spawnSync('ffmpeg', ['-v', 'error', ...a], { cwd: d }).status, 0);
  ff('-f', 'lavfi', '-i', 'testsrc=s=320x180:r=25:d=3', '-f', 'lavfi', '-i', 'sine=d=3', '-shortest', 'a.mp4');
  ff('-f', 'lavfi', '-i', 'testsrc2=s=200x300:r=24:d=4', 'silent.mp4');
  ff('-f', 'lavfi', '-i', 'testsrc=s=300x200', '-frames:v', '1', 'p.png');
  const r = run('cutlist', ['e.json', '--render', '--json'], { cwd: d });
  assert.equal(r.code, 0, r.err);
  const want = r.json().duration, o = path.join(d, 'o.mp4');
  for (const k of ['v', 'a']) assert.ok(Math.abs(seconds(o, k) - want) < 0.1, `${k}: ${seconds(o, k)} of ${want}`);
  assert.match(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', o], { encoding: 'utf8' }).stdout, /270,480/);
});
test('cutlist: its own example is valid, and it will not write over a source', () => {
  assert.deepEqual(compile(JSON.parse(run('cutlist', ['--example']).out)).errs, []);
  const d = folder({ 'e.json': { output: 'a.mp4', clips: [{ file: 'a.mp4', out: 2 }] } });
  assert.equal(run('cutlist', ['e.json', '--no-probe'], { cwd: d }).code, 2);
});

// shot-lint
const { lint } = await load('shot-lint');
const bible = { mai: 'Mai, a woman with black hair and a cream shirt', kitchen: 'a green kitchen' };
const codes = (shots) => lint({ bible, style: 'film', shots }).issues.filter((i) => i.shot !== '-').map((i) => i.code);
test('shot-lint: a careful list passes, and its example too', () => {
  assert.deepEqual(codes([{ id: 1, seconds: 4, time: 'morning', camera: 'slow push in', prompt: '{mai} pours tea in {kitchen}.' }]), []);
  assert.equal(run('shot-lint', ['-'], { input: run('shot-lint', ['--example']).out }).code, 0);
});
for (const [code, shot] of [['drift', { prompt: 'Mai pours tea.' }], ['look-clash', { prompt: '{mai} in a red dress shows blond hair.' }], ['unknown-ref', { prompt: '{tom} waits.' }], ['light-clash', { time: 'night', prompt: '{mai} walks on a sunny street.' }], ['many-moves', { prompt: '{mai} sits. Pan left, then zoom in.' }], ['too-long', { seconds: 20, prompt: '{mai} sits.' }], ['negative', { prompt: '{mai} walks, no cars around.' }], ['text', { prompt: 'A sign that says "Welcome to the harbour".' }]]) test(`shot-lint: finds ${code}`, () => assert.ok(codes([{ id: 1, seconds: 4, ...shot }]).includes(code), codes([{ id: 1, seconds: 4, ...shot }]).join()));
test('shot-lint: --compile writes the same words for the same person every time', () => {
  const r = run('shot-lint', ['-', '--compile'], { input: JSON.stringify({ bible, style: 'film', shots: [{ id: 1, seconds: 4, prompt: '{mai} sits.' }, { id: 2, seconds: 4, prompt: 'Close on {mai}.' }] }) });
  assert.equal(r.code, 0);
  assert.equal(r.out.split(bible.mai).length, 3);
});

// storyboard-sheet
const { frame, sheet } = await load('storyboard-sheet');
const { diagnose } = await load('svg-doctor');
test('storyboard-sheet: every drawn frame is sound SVG', () => {
  for (const r of [16 / 9, 9 / 16, 1]) for (const p of ['wide shot, pan left', 'close-up of {mai}, push in', 'medium, two friends, tilt up', 'crowd at night, pull back', 'orbit around the cup']) {
    const svg = frame({ prompt: p }, r, bible).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replaceAll('url(#ar)', 'none');
    assert.deepEqual(diagnose(svg).issues.filter((i) => ['parse', 'bad-data', 'missing-ref'].includes(i.code)), [], p);
  }
});
test('storyboard-sheet: text is escaped, pictures are embedded, missing ones are drawn', () => {
  const html = sheet({ shots: [{ id: 1, seconds: 2, prompt: '<script>alert(1)</script>' }] }, { title: 'A & B' });
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /A &amp; B/);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const d = folder({ 'p.png': png, 's.json': { shots: [{ id: 1, image: 'p.png', prompt: 'a' }, { id: 2, image: 'gone.png', prompt: 'b' }] } });
  const r = run('storyboard-sheet', ['s.json', '--out', 'o.html', '--embed'], { cwd: d });
  assert.match(r.out, /gone\.png/);
  assert.match(read(d, 'o.html'), /src="data:image\/png;base64,/);
  assert.match(read(d, 'o.html'), /aria-label="Sketch/);
});
