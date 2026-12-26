# model-router

**Stop using your best model to rename variables.**

Learns from logged results which model to use for which kind of work, weighing price against failures.

```console
$ model-router simulate
Made-up success rates, 400 tasks. What it picked in the second half:

tests      small 62, mid 1
debugging  mid 24, large 24, small 10
rename     small 79

Cost with failures counted: 1082. Always the large model: 1764. Best possible: 952.
```

```console
$ model-router report
kind                      small         medium          large   use now
debugging                0 of 3         2 of 6         8 of 8   large
rename                   9 of 9         2 of 2              -   small
tests                    4 of 6         9 of 9         2 of 2   medium

45 results. Price of these runs: 149, against 360 with the dearest model every time.
```

That is real output. The files are in [`examples/model-router`](../../examples/model-router).

## Try it

```sh
npx github:HieuDev9999/adult-supervision model-router --help
```

Or copy `scripts/model-router.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill model-router
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It is as honest as what you log. It does not call any model by itself.

Part of [adult-supervision](../../README.md). MIT license.
