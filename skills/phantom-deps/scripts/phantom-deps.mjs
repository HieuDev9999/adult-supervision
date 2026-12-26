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
import { builtinModules } from 'node:module';

export const HELP = `
phantom-deps: find imports of packages that are not declared, and names that look invented or misspelled.

  phantom-deps .                 check a JavaScript, TypeScript or Python project (no network)
  phantom-deps . --online        also ask npm and PyPI whether each undeclared package exists, and how old it is

  --json    machine output

--online sends the undeclared package names to registry.npmjs.org and pypi.org. Nothing else leaves the machine.
`;
const PYSTD = new Set('__future__ abc aifc argparse array ast asyncio atexit base64 bdb binascii bisect builtins bz2 calendar cgi cgitb chunk cmath cmd code codecs codeop collections colorsys compileall concurrent configparser contextvars copy copyreg cProfile csv ctypes curses dataclasses datetime dbm decimal difflib dis distutils doctest email encodings ensurepip enum errno faulthandler fcntl filecmp fileinput fnmatch fractions ftplib functools gc genericpath getopt getpass gettext glob graphlib grp gzip hashlib heapq hmac html http imaplib imp importlib inspect io ipaddress itertools json keyword lib2to3 linecache locale logging lzma mailbox marshal math mimetypes mmap modulefinder msvcrt multiprocessing netrc nntplib ntpath numbers opcode operator optparse os pathlib pdb pickle pickletools pkgutil platform plistlib poplib posix posixpath pprint profile pstats pty pwd py_compile pyclbr pydoc queue quopri random re readline reprlib resource rlcompleter runpy sched secrets select selectors shelve shlex shutil signal site smtplib socket socketserver sqlite3 ssl stat statistics string stringprep struct subprocess sunau symtable sys sysconfig syslog tabnanny tarfile telnetlib tempfile termios test textwrap threading time timeit tkinter token tokenize tomllib trace traceback tracemalloc tty turtle types typing unicodedata unittest urllib uuid venv warnings wave weakref webbrowser winreg winsound wsgiref xdrlib xml xmlrpc zipapp zipfile zipimport zlib zoneinfo'.split(' '));
const PYMAP = Object.fromEntries('yaml:pyyaml cv2:opencv-python PIL:pillow sklearn:scikit-learn bs4:beautifulsoup4 dotenv:python-dotenv dateutil:python-dateutil jwt:pyjwt OpenSSL:pyopenssl Crypto:pycryptodome serial:pyserial usb:pyusb git:gitpython github:pygithub skimage:scikit-image attr:attrs docx:python-docx pptx:python-pptx fitz:pymupdf magic:python-magic slugify:python-slugify telegram:python-telegram-bot jose:python-jose multipart:python-multipart MySQLdb:mysqlclient psycopg2:psycopg2-binary zmq:pyzmq google:google-api-python-client pkg_resources:setuptools ruamel:ruamel-yaml win32api:pywin32 faiss:faiss-cpu Levenshtein:python-levenshtein mpl_toolkits:matplotlib flask_cors:flask-cors rest_framework:djangorestframework'.split(' ').map((x) => x.split(':')));
const POPULAR = { npm: 'react react-dom next vue svelte express lodash axios typescript vite webpack jest vitest eslint prettier tailwindcss zod chalk commander dotenv cors uuid moment dayjs date-fns redux zustand mongoose prisma sequelize socket.io puppeteer playwright cheerio sharp nodemailer bcrypt jsonwebtoken passport helmet morgan winston pino async bluebird rxjs three d3 chart.js framer-motion gsap classnames clsx immer formik yup ajv fastify koa graphql apollo-server ws ioredis redis pg mysql2 sqlite3 stripe openai langchain rimraf glob minimist yargs inquirer ora nanoid qs debug semver'.split(' '), pypi: 'requests numpy pandas flask django fastapi pydantic scipy matplotlib seaborn pytest sqlalchemy celery redis boto3 pillow beautifulsoup4 lxml selenium scrapy tensorflow torch transformers scikit-learn openai anthropic langchain httpx aiohttp click typer rich uvicorn gunicorn jinja2 pyyaml python-dotenv cryptography paramiko psycopg2 pymongo tqdm black mypy ruff poetry networkx sympy opencv-python nltk spacy plotly streamlit gradio'.split(' ') };
const dist1 = (a, b) => { if (a === b || Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)); return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1); }, py = (n) => n.toLowerCase().replace(/[-_.]+/g, '-');
export const lookalike = (name, eco) => (name.length < 5 || POPULAR[eco].includes(name) ? null : POPULAR[eco].find((p) => p.length > 4 && dist1(name, p)) || null);
const blank = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/^(\s*)\/\/.*$/gm, '$1');
export function jsImports(src) { const out = [], s = blank(src); for (const r of [/\b(?:import|export)\s+(?:type\s+)?(?:[\w*{}\s,$]+?\s+from\s+)?(['"])([^'"\n]+)\1/g, /\b(?:require|import)\s*\(\s*(['"])([^'"\n]+)\1\s*[,)]/g, /\brequire\.resolve\(\s*(['"])([^'"\n]+)\1/g]) for (const m of s.matchAll(r)) out.push({ spec: m[2], line: s.slice(0, m.index + m[0].lastIndexOf(m[2])).split('\n').length, type: /^(import|export)\s+type\b/.test(m[0]) }); return out; }
export function pyImports(src) { const out = [], L = src.replace(/("""|''')[\s\S]*?\1/g, (m) => m.replace(/[^\n]/g, ' ')).split('\n'); let guard = -1; L.forEach((l, i) => { const ind = /^\s*/.exec(l)[0].length; if (/^\s*try\s*:/.test(l)) guard = ind; else if (l.trim() && ind <= guard && !/^\s*(except|finally|else)/.test(l)) guard = -1; let m = /^\s*from\s+([A-Za-z_][\w.]*)\s+import\b/.exec(l); if (m) out.push({ spec: m[1].split('.')[0], line: i + 1, optional: guard >= 0 }); m = /^\s*import\s+([^#]+)/.exec(l); if (m) for (const p of m[1].split(',')) { const n = /^\s*([A-Za-z_]\w*)/.exec(p); if (n) out.push({ spec: n[1], line: i + 1, optional: guard >= 0 }); } }); return out; }
export function scan(root) {
  const files = listFiles([root], ['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts', '.vue', '.svelte', '.py']), find = new Map(), rel = (f) => path.relative(root, f) || path.basename(f), builtin = new Set(builtinModules), cache = new Map(), J = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  const loose = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/("(?:\\.|[^"\\])*")|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, s) => s || '').replace(/,(\s*[}\]])/g, '$1')); } catch { return null; } }, top = path.resolve(root);
  const local = new Set(listFiles([root], ['package.json']).map((f) => J(f)?.name).filter(Boolean));
  const ctx = (dir) => { if (cache.has(dir)) return cache.get(dir); const up = path.dirname(dir), base = path.resolve(dir) !== top && up !== dir ? ctx(up) : { deps: new Set(), alias: [], has: false }, c = { deps: new Set(base.deps), alias: [...base.alias], has: base.has }, p = J(path.join(dir, 'package.json')); if (p) { c.has = true; for (const k of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) for (const d of Object.keys(p[k] || {})) c.deps.add(d); if (p.name) c.deps.add(p.name); for (const k of Object.keys(p.imports || {})) c.alias.push(k.replace(/\*.*$/, '')); } for (const n of ['tsconfig.json', 'jsconfig.json']) { const t = loose(path.join(dir, n)); if (t) { for (const k of Object.keys(t.compilerOptions?.paths || {})) c.alias.push(k.replace(/\*.*$/, '')); if (t.compilerOptions?.baseUrl) c.base = path.resolve(dir, t.compilerOptions.baseUrl); } } c.base ||= base.base; cache.set(dir, c); return c; };
  const pyDeps = new Set(); let pyDecl = false; for (const f of listFiles([root], ['.txt', '.toml', '.cfg', 'setup.py', 'Pipfile', '.yml', '.yaml'])) { const b = path.basename(f); let t; if (/^requirements.*\.txt$|^constraints.*\.txt$/.test(b)) { pyDecl = true; t = fs.readFileSync(f, 'utf8'); for (const l of t.split('\n')) { const m = /^\s*([A-Za-z0-9][\w.-]*)/.exec(l); if (m) pyDeps.add(py(m[1])); } } else if (/^(pyproject\.toml|setup\.cfg|setup\.py|Pipfile|environment\.ya?ml)$/.test(b)) { pyDecl = true; t = fs.readFileSync(f, 'utf8'); for (const m of t.matchAll(/["']([A-Za-z0-9][\w.-]*)\s*(?:\[[^\]]*\])?\s*(?:[<>=!~;@ ][^"']*)?["']/g)) pyDeps.add(py(m[1])); for (const m of t.matchAll(/^\s*-?\s*([A-Za-z0-9][\w.-]*)\s*(?:=|[<>=~]|$)/gm)) pyDeps.add(py(m[1])); } }
  const pyLocal = new Set(); for (const f of files) if (f.endsWith('.py')) { pyLocal.add(path.basename(f, '.py')); for (const s of path.relative(root, path.dirname(f)).split(path.sep)) if (s) pyLocal.add(s); }
  const add = (eco, name, f, i, extra) => { const k = `${eco}:${name}`; if (!find.has(k)) find.set(k, { eco, name, at: [], ...extra }); const e = find.get(k); if (e.at.length < 5) e.at.push(`${rel(f)}:${i.line}`); e.uses = (e.uses || 0) + 1; };
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8'); if (src.length > 2e6) continue; if (f.endsWith('.py')) { for (const i of pyImports(src)) { if (PYSTD.has(i.spec) || pyLocal.has(i.spec) || i.optional) continue; const d = PYMAP[i.spec] || py(i.spec); if (pyDeps.has(d) || pyDeps.has(py(i.spec)) || [...pyDeps].some((x) => x === d.replace(/-binary$/, '') || x.replace(/^(python|py)-?/, '') === py(i.spec) || (i.spec === 'google' && x.startsWith('google-')))) continue; add('pypi', d, f, i, { module: i.spec }); } continue; }
    const c = ctx(path.dirname(f)); for (const i of jsImports(src)) { const s = i.spec; if (/^[./]|^(node|bun|https?|data|file|virtual|astro|\$|#|~|@\/)/.test(s) && !/^(node|bun|astro|virtual|data|file)[\w-]*(\/|$)/.test(s)) continue; if (/^(node|bun|npm|jsr|astro|virtual|https?|data|file):/.test(s) || s.includes('${')) continue; const n = s[0] === '@' ? s.split('/').slice(0, 2).join('/') : s.split('/')[0]; if (!/^(@[\w.-]+\/)?[\w.-]+$/.test(n) || builtin.has(n) || c.deps.has(n) || local.has(n) || c.deps.has(`@types/${n.replace(/^@/, '').replace('/', '__')}`) || c.alias.some((a) => a && (a.endsWith('/') || a.endsWith('-') ? s.startsWith(a) : s === a || s.startsWith(a + '/')))) continue; if (c.base && ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.js'].some((x) => fs.existsSync(path.join(c.base, s + x)))) continue; add('npm', n, f, i, {}); }
  }
  const out = [...find.values()]; for (const e of out) { const l = lookalike(e.name, e.eco); if (l) e.lookalike = l; } for (const [d] of [...new Set([...cache.values()].flatMap((c) => [...c.deps]))].map((x) => [x])) { const l = lookalike(d, 'npm'); if (l) out.push({ eco: 'npm', name: d, declared: true, lookalike: l, at: ['package.json'], uses: 0 }); } for (const d of pyDeps) { const l = lookalike(d, 'pypi'); if (l) out.push({ eco: 'pypi', name: d, declared: true, lookalike: l, at: ['Python requirements'], uses: 0 }); } return { files: files.length, manifests: { npm: [...cache.values()].some((c) => c.has), pypi: pyDecl }, found: out };
}
async function online(e, get = fetch) { try { const r = await get(e.eco === 'npm' ? `https://registry.npmjs.org/${e.name.replace('/', '%2f')}` : `https://pypi.org/pypi/${e.name}/json`, { signal: AbortSignal.timeout(15000) }); if (r.status === 404) return { exists: false }; if (!r.ok) return { error: `registry answered ${r.status}` }; const j = await r.json(), first = e.eco === 'npm' ? j.time?.created : Object.values(j.releases || {}).flat().map((x) => x.upload_time_iso_8601).filter(Boolean).sort()[0]; return { exists: true, created: first?.slice(0, 10), days: first ? Math.round((Date.now() - Date.parse(first)) / 864e5) : null }; } catch (x) { return { error: x.message }; } }
await runCli(import.meta.url, HELP, { online: 'bool' }, async (o) => {
  const r = scan(o._[0] || '.'); if (o.online) for (let i = 0; i < r.found.length; i += 8) await Promise.all(r.found.slice(i, i + 8).map(async (e) => Object.assign(e, { registry: await online(e) }))); const T = [];
  for (const e of r.found.sort((a, b) => (b.registry?.exists === false) - (a.registry?.exists === false) || !!b.lookalike - !!a.lookalike || b.uses - a.uses)) { const g = e.registry, why = [e.declared ? 'declared' : `not declared, used ${plural(e.uses, 'time')}`]; if (e.lookalike) why.push(`one letter away from "${e.lookalike}"`); if (g?.exists === false) why.push(`DOES NOT EXIST on ${e.eco === 'npm' ? 'npm' : 'PyPI'}: likely invented`); else if (g?.exists) why.push(g.days !== null && g.days < 60 ? `exists but is only ${g.days} days old: check who made it` : `exists since ${g.created}`); else if (g?.error) why.push(`could not check: ${g.error}`); T.push(`${e.eco.padEnd(4)} ${e.name}${e.module && e.module !== e.name ? ` (import ${e.module})` : ''}\n     ${why.join('; ')}\n     ${e.at.join(', ')}`); }
  T.push(r.found.length ? `${plural(r.found.length, 'package')} to look at in ${plural(r.files, 'file')}.${o.online ? '' : ' Add --online to ask the registries.'}` : `${plural(r.files, 'file')} checked. Every import is declared.`); return { text: T.join('\n'), json: r, code: r.found.length ? 1 : 0 };
});
