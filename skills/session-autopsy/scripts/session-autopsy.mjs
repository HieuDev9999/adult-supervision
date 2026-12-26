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
session-autopsy: read a finished coding session and show where the tokens went.

  session-autopsy                       the newest Claude Code or Codex session on this computer
  session-autopsy path/to/session.jsonl
  session-autopsy --last 10             add up the last ten sessions
  session-autopsy --rules               print lines for your rules file that would have prevented it

  --here        only sessions that were started in this folder
  --json        machine output

Everything stays on your computer. "Carried" counts an output once for every later step that had to read it again.
`;
const tok = (s) => Math.ceil(String(s ?? '').length / 3.8);
const textOf = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => (typeof b === 'string' ? b : b.text ?? (b.type === 'image' ? '[image]' : b.content ? textOf(b.content) : ''))).join('\n') : c && typeof c === 'object' ? c.output ?? c.content ?? JSON.stringify(c) : '');
/** Turn either tool's log into one list of steps. */
export function parse(src) {
  const steps = [], by = new Map(), use = { input: 0, cached: 0, output: 0, peak: 0 }, seen = new Map(); let turns = 0, tool = null, cwd = null, bad = 0;
  const call = (id, name, input) => { const s = { i: steps.length, turn: turns, name, input: input || {}, out: '', tokens: 0, error: false }; steps.push(s); if (id) by.set(id, s); };
  const result = (id, out, err) => { const s = by.get(id); if (!s) return; s.out = out; s.tokens = tok(out); s.error = !!err || /^(Error|error:|Exit code:? [1-9]|Process exited with code [1-9]|<tool_use_error>)|"exit_code":\s*[1-9]/m.test(out.slice(0, 400)); };
  for (const l of src.split('\n')) {
    if (!l.trim()) continue; let d; try { d = JSON.parse(l); } catch { bad++; continue; } if (d.cwd && !cwd) cwd = d.cwd; const p = d.payload; if (d.type === 'session_meta') { tool = 'Codex'; cwd = p?.cwd || cwd; }
    if (p && d.type === 'response_item') { tool = 'Codex'; if (p.type === 'function_call') { let a = {}; try { a = JSON.parse(p.arguments); } catch { a = { raw: p.arguments }; } turns++; call(p.call_id, p.name, a); } else if (p.type === 'custom_tool_call') { turns++; call(p.call_id, p.name, { raw: p.input }); } else if (p.type === 'local_shell_call') { turns++; call(p.call_id, 'shell', { command: p.action?.command }); } else if (/_output$/.test(p.type || '')) result(p.call_id, textOf(p.output), p.output?.success === false); continue; }
    if (p && d.type === 'event_msg') { if (p.type === 'token_count' && p.info?.total_token_usage) { const u = p.info.total_token_usage; use.cached = u.cached_input_tokens || 0; use.input = (u.input_tokens || 0) - use.cached; use.output = u.output_tokens || 0; use.peak = Math.max(use.peak, p.info.last_token_usage?.input_tokens || 0); } continue; }
    const m = d.message; if (!m || !['assistant', 'user'].includes(d.type)) continue; tool ||= 'Claude Code'; if (d.type === 'assistant') { const k = m.id || `l${turns}`; if (!seen.has(k)) turns++; seen.set(k, m.usage || seen.get(k) || null); } if (Array.isArray(m.content)) for (const b of m.content) { if (b.type === 'tool_use') call(b.id, b.name, b.input); if (b.type === 'tool_result') result(b.tool_use_id, textOf(b.content), b.is_error); }
  }
  for (const u of seen.values()) if (u) { const fresh = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0), old = u.cache_read_input_tokens || 0; use.input += fresh; use.cached += old; use.output += u.output_tokens || 0; use.peak = Math.max(use.peak, fresh + old); } return { tool, cwd, steps, turns, use, bad };
}
const cmdOf = (s) => { const c = s.input.command ?? s.input.cmd; return (Array.isArray(c) ? c.filter((x, i) => !(i < 2 && /^(\S*\/)?(ba|z)?sh$|^-l?c$/.test(x))).join(' ') : c || '').trim(); };
const fileOf = (s) => s.input.file_path || s.input.path || s.input.notebook_path || (/^(?:cat|sed -n\s+\S+|(?:head|tail)(?:\s+-\S+(?:\s+\d+)?)?)\s+([^\s|;&>]+)$/.exec(cmdOf(s)) || [])[1];
const isRead = (s) => /^(Read|read_file|view)$/i.test(s.name) || (!!cmdOf(s) && !!fileOf(s)), isEdit = (s) => /^(Edit|Write|MultiEdit|NotebookEdit|apply_patch|write_file|replace|str_replace.*)$/i.test(s.name) || /\bapply_patch\b|\bsed -i\b/.test(cmdOf(s));
const short = (s, n = 70) => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 3)}...` : s; };
export function study(p) {
  const F = [], S = p.steps, carried = (s) => s.tokens * Math.max(1, p.turns - s.turn), reads = new Map(), runs = new Map(); let edits = 0;
  for (const s of S) { if (isEdit(s)) { edits++; const f = fileOf(s), raw = JSON.stringify(s.input); for (const [k, v] of reads) if (!f || k.startsWith(`${f}|`) || raw.includes(path.basename(k.split('|')[0]))) v.stale = true; continue; } if (isRead(s)) { const f = fileOf(s), k = `${f}|${s.input.offset ?? ''}|${s.input.limit ?? ''}|${/^(sed|head|tail)/.test(cmdOf(s)) ? cmdOf(s) : ''}`, r = reads.get(k); if (r && !r.stale) r.again.push(s); else reads.set(k, { f, again: r ? r.again : [], stale: false }); continue; } const c = cmdOf(s); if (c) { const r = runs.get(c) || []; r.push({ s, edits }); runs.set(c, r); } }
  const sum = (a) => a.reduce((t, s) => t + carried(s), 0), again = [...reads.values()].filter((r) => r.again.length).sort((a, b) => b.again.length - a.again.length); if (again.length) F.push({ code: 'reread', waste: sum(again.flatMap((r) => r.again)), title: `Read the same unchanged file again, ${plural(again.reduce((t, r) => t + r.again.length, 0), 'time')}`, items: again.slice(0, 5).map((r) => `${r.f} (${r.again.length + 1}x)`), rule: 'Do not read a file again unless it was changed since. Search for the line you need instead.' });
  const loops = [...runs].map(([c, r]) => ({ c, bad: r.filter((x, i) => i && x.s.error && r[i - 1].s.error && x.edits === r[i - 1].edits) })).filter((x) => x.bad.length).sort((a, b) => b.bad.length - a.bad.length); if (loops.length) F.push({ code: 'fail-loop', waste: sum(loops.flatMap((x) => x.bad.map((b) => b.s))), title: 'Ran a failing command again with nothing changed in between', items: loops.slice(0, 5).map((x) => `${short(x.c)} (${x.bad.length + 1}x)`), rule: 'When a command fails, change something before you run it again. After two failures of the same kind, stop and write down what you know.' });
  const same = [...runs].map(([c, r]) => ({ c, d: r.filter((x, i) => i && !x.s.error && x.s.out === r[i - 1].s.out && x.s.tokens > 150) })).filter((x) => x.d.length); if (same.length) F.push({ code: 'same-output', waste: sum(same.flatMap((x) => x.d.map((b) => b.s))), title: 'Ran a command again and got the very same output', items: same.slice(0, 5).map((x) => `${short(x.c)} (${x.d.length + 1}x)`), rule: 'Do not run a read-only command twice. Its output is still above.' });
  const big = S.filter((s) => s.tokens > 2500).sort((a, b) => carried(b) - carried(a)); if (big.length) F.push({ code: 'big-output', waste: big.reduce((t, s) => t + carried(s) * (1 - 1200 / s.tokens), 0), title: `${plural(big.length, 'output')} over 2500 tokens stayed in the conversation`, items: big.slice(0, 5).map((s) => `${short(cmdOf(s) || `${s.name} ${fileOf(s) || short(JSON.stringify(s.input), 50)}`)}: ${s.tokens} tokens, carried ${Math.round(carried(s) / 1000)}k`), rule: 'Never print a long log or a whole big file. Filter it first (log-distill, rg, head) or read only the lines you need.' });
  const imgs = S.filter((s) => /\[image\]/.test(s.out)).length; if (imgs > 5) F.push({ code: 'images', waste: imgs * 1200, title: `${imgs} pictures were sent to the model`, items: [], rule: 'Take one screenshot after a group of changes, not after each one.' }); if (p.use.peak > 150000) F.push({ code: 'long-session', waste: 0, title: `The conversation grew to ${Math.round(p.use.peak / 1000)}k tokens`, items: [], rule: 'Start a new session for a new task. Write down the plan and what was decided first.' });
  const per = new Map(); for (const s of S) { const v = per.get(s.name) || { calls: 0, tokens: 0, errors: 0 }; v.calls++; v.tokens += s.tokens; if (s.error) v.errors++; per.set(s.name, v); } return { findings: F.sort((a, b) => b.waste - a.waste), tools: [...per].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.tokens - a.tokens) };
}
export function sessions(home) { const out = [], go = (d, n) => { let L = []; try { L = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of L) { const f = path.join(d, e.name); if (e.isDirectory()) { if (n) go(f, n - 1); } else if (e.name.endsWith('.jsonl') && !e.name.startsWith('agent-')) out.push({ f, t: fs.statSync(f).mtimeMs }); } }; go(path.join(process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'), 'projects'), 1); go(path.join(process.env.CODEX_HOME || path.join(home, '.codex'), 'sessions'), 3); return out.sort((a, b) => b.t - a.t).map((x) => x.f); }
await runCli(import.meta.url, HELP, { last: 'num', here: 'bool', rules: 'bool' }, (o) => {
  let files = o._; if (!files.length) { files = sessions(process.env.HOME || process.env.USERPROFILE || '.'); if (!files.length) throw new Usage('No Claude Code or Codex sessions found here. Give the path of a .jsonl file'); if (o.here) files = files.filter((f) => { const c = /"cwd":"((?:[^"\\]|\\.)*)"/.exec(fs.readFileSync(f, 'utf8').slice(0, 20000)); return c && path.resolve(JSON.parse(`"${c[1]}"`)) === process.cwd(); }); files = files.slice(0, o.last || 1); if (!files.length) throw new Usage('No sessions were started in this folder'); }
  const all = files.map((f) => { const p = parse(readText(f)); return { file: f, ...p, ...study(p) }; }).filter((x) => x.steps.length); if (!all.length) throw new Usage('No tool calls in there'); const k = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(Math.round(n))), F = new Map(); for (const a of all) for (const x of a.findings) { const v = F.get(x.code); if (v) { v.waste += x.waste; v.count++; v.items.push(...x.items.slice(0, 2)); } else F.set(x.code, { ...x, items: [...x.items], count: 1 }); }
  const list = [...F.values()].sort((a, b) => b.waste - a.waste), json = { sessions: all.map(({ steps, ...a }) => ({ ...a, calls: steps.length })), findings: list }; if (o.rules) return { text: list.map((x) => `- ${x.rule}`).join('\n') || 'Nothing to add.', json }; const u = all.reduce((t, a) => ({ input: t.input + a.use.input, cached: t.cached + a.use.cached, output: t.output + a.use.output, peak: Math.max(t.peak, a.use.peak) }), { input: 0, cached: 0, output: 0, peak: 0 });
  const T = [`${all.length === 1 ? `${all[0].tool} session` : plural(all.length, 'session')}, ${plural(all.reduce((t, a) => t + a.steps.length, 0), 'tool call')}.`]; if (u.input + u.output) T.push(`Tokens: ${k(u.input)} new input, ${k(u.cached)} read from cache, ${k(u.output)} written. Longest prompt ${k(u.peak)}.`); if (all.length === 1) T.push('', 'tool                 calls  failed  output tokens', ...all[0].tools.slice(0, 6).map((t) => `${t.name.slice(0, 20).padEnd(20)} ${String(t.calls).padStart(5)} ${String(t.errors).padStart(7)} ${String(t.tokens).padStart(14)}`)); T.push(''); if (!list.length) T.push('No waste of the kinds it knows.');
  list.forEach((x, i) => { T.push(`${i + 1}. ${all.length > 1 && x.count > 1 ? `In ${x.count} sessions: ` : ''}${all.length > 1 ? x.title.replace(/, \d+ times?$/, '') : x.title}${x.waste ? `. About ${k(x.waste)} tokens carried` : ''}`, ...x.items.slice(0, 5).map((y) => `     ${y}`)); }); if (list.length) T.push('', 'Run again with --rules for lines to add to your rules file.'); return { text: T.join('\n'), json };
});
