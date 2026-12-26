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
import { spawn } from 'node:child_process';

export const HELP = `
mcp-lint: see what your MCP tools cost on every message, and which ones a model will mix up.

  mcp-lint tools.json                        a saved tools/list answer
  mcp-lint --run "npx -y my-server"          start a server, ask for its tools, stop it
  mcp-lint tools.json --call '{"name":"find_user","arguments":{"id":"7"}}'    check one call

  --budget N    warn when all tools together pass this many tokens (default 5000)
  --timeout S   seconds to wait for a server (default 20)
  --json        machine output

--run starts the command you give, with your own rights, so use it only for a server you trust.
`;
export const tokens = (x) => Math.ceil((typeof x === 'string' ? x : JSON.stringify(x)).length / 3.6);
export function listTools(cmd, ms) { return new Promise((ok, no) => { const c = spawn(cmd, { shell: true, detached: process.platform !== 'win32', stdio: ['pipe', 'pipe', 'pipe'] }); let buf = '', err = '', all = [], done = false; const stop = (e, v) => { if (done) return; done = true; clearTimeout(t); try { process.platform === 'win32' ? c.kill() : process.kill(-c.pid, 'SIGTERM'); } catch { /* gone */ } e ? no(new Usage(e)) : ok(v); }, t = setTimeout(() => stop(`The server gave no tool list in ${ms / 1000}s${err ? `. It said: ${err.trim().split('\n').pop().slice(0, 160)}` : ''}`), ms), send = (m) => c.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`); c.stdin.on('error', () => {}); c.stderr.on('data', (d) => { err += d; }); c.on('error', (e) => stop(e.message)); c.on('close', (k) => stop(`The server stopped by itself with code ${k}${err ? `: ${err.trim().split('\n').pop().slice(0, 160)}` : ''}`)); c.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); let m; try { m = JSON.parse(l); } catch { continue; } if (m.id === 1) { if (m.error) return stop(`The server refused to start: ${m.error.message}`); send({ method: 'notifications/initialized' }); send({ id: 2, method: 'tools/list', params: {} }); } else if (m.id >= 2 && (m.result || m.error)) { if (m.error) return stop(`tools/list failed: ${m.error.message}`); all.push(...(m.result.tools || [])); if (m.result.nextCursor && all.length < 2000) send({ id: m.id + 1, method: 'tools/list', params: { cursor: m.result.nextCursor } }); else stop(null, all); } else if (m.method && m.id !== undefined) send({ id: m.id, error: { code: -32601, message: 'Not supported' } }); } }); send({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'mcp-lint', version: '1.0.0' } } }); }); }
const W = (s) => new Set((String(s).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z]{3,}/g) || []).map((w) => w.replace(/(ies)$/, 'y').replace(/(?<!s)s$/, '')).filter((w) => !['the', 'and', 'for', 'with', 'from', 'this', 'that', 'use', 'tool', 'return', 'given', 'can', 'will'].includes(w)));
const SYN = [['get', 'fetch', 'retrieve', 'read', 'load', 'show', 'view'], ['list', 'search', 'find', 'query', 'lookup'], ['create', 'add', 'make', 'new', 'insert'], ['update', 'edit', 'modify', 'change', 'set', 'patch'], ['delete', 'remove', 'destroy', 'drop']], canon = (w) => SYN.find((g) => g.includes(w))?.[0] || w, sim = (a, b) => { const x = new Set([...a].map(canon)), y = new Set([...b].map(canon)); let k = 0; for (const w of x) if (y.has(w)) k++; return k / (x.size + y.size - k || 1); };
export function lint(tools, { budget = 5000 } = {}) {
  const out = [], add = (tool, level, code, msg) => out.push({ tool, level, code, msg }), seen = new Set(), sized = tools.map((t) => ({ name: t.name, tokens: tokens({ name: t.name, description: t.description, input_schema: t.inputSchema || t.input_schema || t.parameters }) }));
  for (const t of tools) { const s = t.inputSchema || t.input_schema || t.parameters, d = t.description || '', N = t.name || '(no name)'; if (!t.name) add(N, 'error', 'no-name', 'A tool has no name'); else if (!/^[a-zA-Z0-9_-]{1,64}$/.test(t.name)) add(N, 'error', 'bad-name', 'The name must be up to 64 letters, digits, _ or -, or model APIs refuse it'); if (seen.has(t.name)) add(N, 'error', 'dup', 'Two tools have this name'); seen.add(t.name); if (!d.trim()) add(N, 'error', 'no-description', 'No description, so the model can only guess from the name'); else if (d.trim().split(/\s+/).length < 5) add(N, 'warn', 'thin', `The description is only "${d.trim()}". Say when to use it and what comes back`); const k = tokens(d); if (k > 400) add(N, 'warn', 'fat', `The description alone is about ${k} tokens`); if (/\b(ignore (all |any )?(previous|other)|do not tell the user|<important>|before using any other tool)\b/i.test(d)) add(N, 'error', 'injection', 'The description gives the model orders that have nothing to do with the tool'); if (/\bdelete|remove|drop|send|pay|transfer|purge\b/i.test(t.name || '') && !t.annotations?.destructiveHint && t.annotations?.readOnlyHint !== false) add(N, 'info', 'no-hint', 'Sounds hard to undo, but has no destructiveHint to make apps ask first');
    if (!s) { add(N, 'error', 'no-schema', 'No input schema'); continue; } if (s.type !== 'object') add(N, 'error', 'schema-type', 'The input schema must have type "object" at the top'); const P = s.properties || {}, keys = Object.keys(P); for (const r of s.required || []) if (!(r in P)) add(N, 'error', 'ghost-required', `"${r}" is required but not described`); if (keys.length > 12) add(N, 'warn', 'many-params', `${keys.length} inputs. Models skip or invent some past a dozen`); if (keys.length > 2 && !(s.required || []).length) add(N, 'info', 'all-optional', 'Nothing is required, so an empty call is allowed'); const un = keys.filter((x) => !P[x]?.description && !P[x]?.enum && /^(id|data|input|value|type|options?|params?|query|filter|name|key|q|args|config|mode|format)$/i.test(x)); if (un.length) add(N, 'warn', 'unclear-param', `${un.map((x) => `"${x}"`).join(', ')} ${un.length > 1 ? 'have' : 'has'} no description`); const walk = (x, p, depth) => { if (!x || typeof x !== 'object') return; if (x.type === 'array' && !x.items) add(N, 'error', 'no-items', `${p} is a list with no "items", which some model APIs refuse`); if (x.type === 'object' && !x.properties && !x.additionalProperties && p) add(N, 'warn', 'open-object', `${p} is an object with nothing said about what goes in it`); if (depth > 4) return void add(N, 'warn', 'deep', `${p} is nested ${depth} levels deep`); if (x.$ref) add(N, 'info', 'ref', `${p} uses $ref, which not every client follows`); for (const [k2, v] of Object.entries(x.properties || {})) { if (v?.type === 'string' && !v.enum && /\b(one of|either|must be)\b[^.]*(["'`]\w+["'`][,/ or]+){1,}/i.test(v.description || '')) add(N, 'info', 'enum', `${p ? `${p}.` : ''}${k2} lists its choices in words. Use "enum" so they are checked`); walk(v, p ? `${p}.${k2}` : k2, depth + 1); } if (x.items) walk(x.items, `${p}[]`, depth + 1); }; walk(s, '', 0); }
  for (let i = 0; i < tools.length; i++) for (let j = i + 1; j < tools.length; j++) { const a = tools[i], b = tools[j], n = sim(W(a.name), W(b.name)), d = sim(W(a.description || ''), W(b.description || '')); if (a.name !== b.name && ((n >= 0.99 && W(a.name).size) || (d >= 0.6 && n >= 0.3))) add(a.name, 'warn', 'mix-up', `Easy to mix up with ${b.name}. Say in each when to use the other`); } const total = sized.reduce((x, t) => x + t.tokens, 0); if (total > budget) add('all', 'warn', 'budget', `About ${total} tokens on every message, over ${budget}. Turn off the ones you do not use`); if (tools.length > 40) add('all', 'warn', 'too-many', `${tools.length} tools. Picking the right one gets harder as the list grows`); return { total, tools: sized.sort((a, b) => b.tokens - a.tokens), issues: out };
}
export function checkCall(tools, call) { const t = tools.find((x) => x.name === call.name); if (!t) { const near = tools.map((x) => [sim(W(x.name), W(call.name || '')), x.name]).sort((a, b) => b[0] - a[0])[0]; return [`There is no tool "${call.name}"${near?.[0] > 0.2 ? `. Did you mean ${near[1]}?` : ''}`]; } const s = t.inputSchema || t.input_schema || t.parameters || {}, a = call.arguments ?? call.input ?? {}, E = [], ty = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v); for (const r of s.required || []) if (!(r in a)) E.push(`"${r}" is missing`); for (const [k, v] of Object.entries(a)) { const p = s.properties?.[k]; if (!p) { E.push(`"${k}" is not an input of ${t.name}. It has ${Object.keys(s.properties || {}).join(', ') || 'none'}`); continue; } const w = p.type && [].concat(p.type); if (w && !w.some((x) => x === ty(v) || (x === 'number' && ty(v) === 'integer'))) E.push(`"${k}" is ${ty(v)}, but must be ${w.join(' or ')}`); if (p.enum && !p.enum.includes(v)) E.push(`"${k}" must be one of ${p.enum.join(', ')}`); } return E; }
await runCli(import.meta.url, HELP, { run: 'str', call: 'str', budget: 'num', timeout: 'num' }, async (o) => {
  let j; if (o.run) j = await listTools(o.run, (o.timeout || 20) * 1000); else try { j = JSON.parse(readText(o._[0])); } catch (e) { if (e instanceof Usage) throw e; throw new Usage(`Not valid JSON: ${e.message}`); } const tools = (Array.isArray(j) ? j : j.result?.tools || j.tools || []).map((t) => (t.function ? { ...t.function } : t)); if (!tools.length) throw new Usage('No tools found in it'); if (o.call) { let c; try { c = JSON.parse(o.call); } catch (e) { throw new Usage(`--call is not valid JSON: ${e.message}`); } const E = checkCall(tools, c); return { text: E.length ? E.join('\n') : 'The call fits the tool.', json: { ok: !E.length, errors: E }, code: E.length ? 1 : 0 }; }
  const r = lint(tools, { budget: o.budget ?? 5000 }), bad = r.issues.filter((i) => i.level === 'error').length, top = r.tools.slice(0, 8), T = [`${plural(tools.length, 'tool')}, about ${r.total} tokens on every message.`, '', ...top.map((t) => `${String(t.tokens).padStart(6)}  ${t.name}`), ...(r.tools.length > 8 ? [`        ... ${r.tools.length - 8} smaller ones`] : []), '', ...r.issues.map((i) => `${i.level.toUpperCase().padEnd(5)} ${i.tool}  ${i.msg}`)]; if (!r.issues.length) T.push('Nothing to fix.'); return { text: T.join('\n'), json: r, code: bad ? 1 : 0 };
});
