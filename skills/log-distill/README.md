# log-distill

**3,000 lines of log in. The 20 that matter out.**

Runs a noisy command and returns only the part that matters: errors with context, counts for repeated lines, and where the full log is kept.

```console
$ log-distill build.log
> shop@1.1.0 build
> vite build
  [8 lines left out]
warning: Sourcemap for "/work/node_modules/lib-6/index.js" points to missing source files   (x149)
  [1038 lines left out]
transforming (897) src/modules/part-897.ts
transforming (898) src/modules/part-898.ts
transforming (899) src/modules/part-899.ts
src/checkout/total.ts:42:17 - error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.
  [1 line left out]
42   const due = withTax(form.amount);
                         ~~~~~~~~~~~
  [1 line left out]
  src/checkout/tax.ts:8:25
    8 export function withTax(amount: number) {
  [1 line left out]
Found 1 error in src/checkout/total.ts:42
npm error code ELIFECYCLE
npm error errno 2

1063 lines, about 14161 tokens, shrunk to about 195 (98% less). Full log: examples/log-distill/build.log
```

That is real output. The files are in [`examples/log-distill`](../../examples/log-distill).

## Try it

```sh
npx github:HieuDev9999/adult-supervision log-distill --help
```

Or copy `scripts/log-distill.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill log-distill
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

What matters is judged by patterns and by how rare a line is. The full log always stays on disk.

Part of [adult-supervision](../../README.md). MIT license.
