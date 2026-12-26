import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { run, repo, folder, git, load } from './helper.mjs';

const write = (dir, f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };

// test-guard
const T = `import { sum } from './sum.js';\ntest('adds', () => {\n  expect(sum(1, 2)).toBe(3);\n});\ntest('refuses text', () => {\n  expect(() => sum('a')).toThrow();\n});\n`;
const guarded = (after, extra = {}) => { const d = repo({ 'sum.test.js': T, 'sum.js': 'export const sum = (a, b) => a + b;\n', ...extra }); write(d, 'sum.test.js', after); return run('test-guard', ['--json', '--git'], { cwd: d }); };

test('test-guard: honest changes pass', () => {
  const r = guarded(T + "test('zero', () => {\n  expect(sum(0, 0)).toBe(0);\n});\n");
  assert.equal(r.code, 0, r.out);
});
for (const [name, from, to] of [
  ['a removed test', /test\('refuses text'[\s\S]*$/, ''],
  ['a skipped test', "test('adds'", "test.skip('adds'"],
  ['a focused test', "test('adds'", "test.only('adds'"],
  ['a rewritten expected value', 'toBe(3)', 'toBe(4)'],
  ['a loosened assertion', 'toBe(3)', 'toBeDefined()'],
  ['a removed assertion', "  expect(sum(1, 2)).toBe(3);\n", '  sum(1, 2);\n'],
]) test(`test-guard: finds ${name}`, () => { const r = guarded(T.replace(from, to)); assert.equal(r.code, 1, r.out); assert.ok(r.json().length || r.json().findings?.length); });

test('test-guard: finds source that knows it is being tested', () => {
  const d = repo({ 'sum.js': 'export const sum = (a, b) => a + b;\n' });
  write(d, 'sum.js', "export const sum = (a, b) => {\n  if (process.env.NODE_ENV === 'test') return 3;\n  return a + b;\n};\n");
  const r = run('test-guard', ['--git'], { cwd: d });
  assert.equal(r.code, 1);
  assert.match(r.out, /being tested/);
});
test('test-guard: works on Python tests too', () => {
  const d = repo({ 'test_a.py': 'def test_a():\n    assert add(1, 2) == 3\n' });
  write(d, 'test_a.py', '@pytest.mark.skip\ndef test_a():\n    assert True\n');
  assert.equal(run('test-guard', ['--git'], { cwd: d }).code, 1);
});

// phantom-deps
const { jsImports, pyImports, lookalike } = await load('phantom-deps');
test('phantom-deps: reads every way to import', () => {
  const names = jsImports("import a from 'aa';\nexport * from 'bb/x';\nconst c = require('@s/cc/deep');\nawait import('dd');\nimport './local.js';\nimport 'node:fs';\n// import z from 'zz';\n").map((x) => x.spec);
  for (const n of ['aa', 'bb/x', '@s/cc/deep', 'dd']) assert.ok(names.includes(n), `${n} in ${names}`);
  assert.ok(!names.includes('zz'));
  const py = pyImports('import os, requests\nfrom foo.bar import x\nfrom . import y\n').map((x) => x.spec);
  for (const n of ['requests', 'foo']) assert.ok(py.includes(n), `${n} in ${py}`);
});
test('phantom-deps: a clean project passes, built-in modules are fine', () => {
  const d = folder({ 'package.json': { dependencies: { zod: '1' }, devDependencies: { vitest: '1' } }, 'a.ts': "import fs from 'fs';\nimport path from 'node:path';\nimport { z } from 'zod';\n" });
  assert.equal(run('phantom-deps', ['.'], { cwd: d }).code, 0);
});
test('phantom-deps: names a likely misspelling', () => {
  assert.equal(lookalike('lodahs', 'npm'), 'lodash');
  assert.equal(lookalike('reqeusts', 'pypi'), 'requests');
  assert.ok(!lookalike('my-own-long-name', 'npm'));
});

// patch-surgeon
const SRC = 'function a() {\n  return 1;\n}\n\nfunction b() {\n  return 2;\n}\n';
const patch = (diff, src = SRC, args = ['--write']) => { const d = folder({ 'x.js': src }); const r = run('patch-surgeon', ['-', ...args], { cwd: d, input: diff }); return { ...r, text: fs.readFileSync(path.join(d, 'x.js'), 'utf8'), d }; };
test('patch-surgeon: applies a diff with wrong line numbers and counts', () => {
  const r = patch('```diff\n--- a/x.js\n+++ b/x.js\n@@ -90,2 +90,9 @@\n function b() {\n-  return 2;\n+  return 3;\n }\n```\n');
  assert.equal(r.code, 0, r.out + r.err);
  assert.equal(r.text, SRC.replace('return 2', 'return 3'));
});
test('patch-surgeon: keeps the indentation of the file, not of the model', () => {
  const r = patch('--- a/x.js\n+++ b/x.js\n@@ -1,3 +1,4 @@\n function b() {\n+  log();\n   return 2;\n }\n', SRC.replace(/^ {2}/gm, '\t'));
  assert.equal(r.text, 'function a() {\n\treturn 1;\n}\n\nfunction b() {\n\tlog();\n\treturn 2;\n}\n');
});
test('patch-surgeon: takes SEARCH/REPLACE blocks', () => {
  const r = patch('x.js\n<<<<<<< SEARCH\n  return 1;\n=======\n  return 10;\n>>>>>>> REPLACE\n');
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.text, /return 10;/);
});
test('patch-surgeon: writes nothing when one part fails', () => {
  const r = patch('--- a/x.js\n+++ b/x.js\n@@ -1 +1 @@\n-  return 1;\n+  return 9;\n@@ -5 +5 @@\n-  nothing like this is in the file at all\n+  x\n');
  assert.equal(r.code, 1);
  assert.equal(r.text, SRC);
});
test('patch-surgeon: shows without writing unless told to', () => {
  const r = patch('--- a/x.js\n+++ b/x.js\n@@ -1 +1 @@\n-  return 1;\n+  return 9;\n', SRC, []);
  assert.equal(r.code, 0);
  assert.equal(r.text, SRC);
});
test('patch-surgeon: stays inside the folder', () => {
  const r = patch('--- /dev/null\n+++ b/../outside.js\n@@ -0,0 +1 @@\n+x\n');
  assert.notEqual(r.code, 0);
  assert.ok(!fs.existsSync(path.join(r.d, '..', 'outside.js')));
});
test('patch-surgeon: running it twice changes nothing the second time', () => {
  const diff = '--- a/x.js\n+++ b/x.js\n@@ -1 +1 @@\n-  return 1;\n+  return 9;\n--- /dev/null\n+++ b/new.js\n@@ -0,0 +1 @@\n+export const n = 1;\n';
  const r = patch(diff);
  const again = run('patch-surgeon', ['-', '--write'], { cwd: r.d, input: diff });
  assert.equal(again.code, 0, again.out);
  assert.equal(fs.readFileSync(path.join(r.d, 'x.js'), 'utf8'), r.text);
});

// diff-risk
const risk = (f, lines) => run('diff-risk', ['--json'], { input: `diff --git a/${f} b/${f}\n--- a/${f}\n+++ b/${f}\n@@ -1,1 +1,${lines.length + 1} @@\n x\n${lines.map((l) => `+${l}`).join('\n')}\n` }).json()[0];
for (const [name, line] of [['SQL from a template', 'db.query(`select * from users where id = ${id}`)'], ['SQL joined with +', "db.query('SELECT * FROM users WHERE id = ' + id)"], ['a plain password check', 'if (user.password === password) ok();'], ['a written secret', "const api_key = 'a8f7d6s5a4f3d2s1';"], ['raw HTML', 'el.innerHTML = name;'], ['checks turned off', 'const a = { rejectUnauthorized: false };']]) test(`diff-risk: sees ${name}`, () => assert.ok(risk('src/a.js', [line]).score >= 12, JSON.stringify(risk('src/a.js', [line]))));
test('diff-risk: leaves safe lines alone', () => {
  assert.ok(risk('src/a.js', ["db.query('select * from users where id = $1', [id])", 'const total = a + b;', 'if (user.password === null) return;']).score < 8);
  assert.equal(risk('package-lock.json', ['"x": 1']).kind, 'generated');
});
test('diff-risk: --brief keeps only risky hunks', () => {
  const r = run('diff-risk', ['--brief'], { input: 'diff --git a/a.js b/a.js\n--- a/a.js\n+++ b/a.js\n@@ -1 +1,2 @@\n x\n+el.innerHTML = y;\n@@ -50 +51,2 @@\n z\n+const fine = 1;\n' });
  assert.match(r.out, /innerHTML/);
  assert.doesNotMatch(r.out, /const fine/);
});

// log-distill
const { distill } = await load('log-distill');
const noise = Array.from({ length: 2000 }, (_, i) => `step ${i} done`);
test('log-distill: finds one error in a long log', () => {
  const L = [...noise]; L.splice(900, 0, 'src/a.ts:4:2 error TS2322: Type string is not assignable to number', '  4 | const n: number = "x"');
  const r = distill(L.join('\n'));
  assert.match(r.text, /TS2322/);
  assert.match(r.text, /const n: number/);
  assert.ok(r.text.split('\n').length < 30);
});
test('log-distill: is not fooled by "0 errors" or by passing tests with scary names', () => {
  assert.equal(distill([...noise, '0 errors, 0 warnings'].join('\n')).errors, 0);
  assert.equal(distill([...noise, 'ok 4 - refuses a missing file and an error'].join('\n')).errors, 0);
});
test('log-distill: a short log is left whole', () => assert.equal(distill('a\nb\nc').text, 'a\nb\nc'));
test('log-distill: runs a command, passes its exit code on and keeps the full log', () => {
  const d = folder({ 'x.mjs': "for (let i = 0; i < 500; i++) console.log('row ' + i); console.error('Error: it broke'); process.exitCode = 3;" });
  const r = run('log-distill', ['--', process.execPath, 'x.mjs'], { cwd: d });
  assert.equal(r.code, 3);
  assert.match(r.out, /it broke/);
  const full = /Full log: (\S+)/.exec(r.out)[1];
  assert.match(fs.readFileSync(full, 'utf8'), /row 250/);
});

// context-pack
const { pack, excerpt } = await load('context-pack');
const docs = [{ file: 'auth.js', text: "import { store } from './store.js';\nexport function login(user) { return store(user); }\n" }, { file: 'store.js', text: 'export const store = (u) => u;\n' }, { file: 'colors.css', text: 'body { color: red }\n' }, { file: 'big.js', text: Array.from({ length: 900 }, (_, i) => `export function part${i}() { return ${i}; }`).join('\n') }];
test('context-pack: picks the right file, follows its import, leaves the rest', () => {
  const p = pack('why does login fail', docs, 3000).chosen.map((c) => c.file);
  assert.equal(p[0], 'auth.js');
  assert.ok(p.includes('store.js'));
  assert.ok(!p.includes('colors.css'));
});
test('context-pack: stays inside the budget', () => {
  for (const b of [600, 2000, 8000]) { const p = pack('login part5 part60 store', docs, b, []); assert.ok(p.used <= b, `${p.used} of ${b}`); }
});
test('context-pack: --include puts a file in, and an unknown one is refused', () => {
  assert.ok(pack('login', docs, 4000, ['colors.css']).chosen.some((c) => c.file === 'colors.css'));
  assert.throws(() => pack('login', docs, 4000, ['nope.js']), /nope\.js/);
});
test('context-pack: excerpts carry true line numbers', () => {
  const text = [...Array(300).fill('const filler = 1;'), 'function refundOrder() {', '  return 1;', '}', ...Array(300).fill('const filler = 1;')].join('\n');
  assert.match(excerpt(text, ['refundorder', 'refund'], 800), /^301: function refundOrder/m);
});

// attempt-ledger
test('attempt-ledger: remembers a failure and warns about the same idea in other words', () => {
  const d = folder(), go = (...a) => run('attempt-ledger', a, { cwd: d });
  assert.equal(go('add', '--goal', 'fix the slow query', '--tried', 'add an index on orders.created_at', '--result', 'failed', '--why', 'the planner ignores it').code, 0);
  assert.equal(go('check', 'adding index for orders created_at').code, 1);
  assert.equal(go('check', 'rewrite the page in another framework').code, 0);
  const b = go('brief').out;
  assert.match(b, /planner ignores it/);
  assert.equal(go('add', '--goal', 'fix the slow query', '--tried', 'cache the totals for a minute', '--result', 'worked').code, 0);
  assert.match(go('brief').out, /solved[\s\S]*cache the totals/);
});
test('attempt-ledger: refuses a result it does not know', () => assert.equal(run('attempt-ledger', ['add', '--goal', 'a', '--tried', 'b', '--result', 'maybe'], { cwd: folder() }).code, 2));

test('git tools say so when there is no repository', () => {
  for (const t of ['test-guard', 'diff-risk']) { const r = run(t, ['--git'], { cwd: folder() }); assert.equal(r.code, 2, t); assert.match(r.err, /git/); }
});
test('git tools work with --base and --staged', () => {
  const d = repo({ 'a.test.js': "test('a', () => { expect(1).toBe(1); });\n" });
  git(d, 'checkout', '-qb', 'work');
  write(d, 'a.test.js', "test.skip('a', () => { expect(1).toBe(1); });\n");
  assert.equal(run('test-guard', ['--staged'], { cwd: d }).code, 0);
  git(d, 'add', '-A');
  assert.equal(run('test-guard', ['--staged'], { cwd: d }).code, 1);
  git(d, 'commit', '-qm', 'second');
  const main = git(d, 'branch', '--format=%(refname:short)').stdout.split('\n').find((b) => b && b !== 'work');
  assert.equal(run('test-guard', ['--base', main], { cwd: d }).code, 1);
});
