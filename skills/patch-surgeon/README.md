# patch-surgeon

**Applies the broken diffs that "git apply" throws back.**

Applies patches written by chat models even when line numbers, counts or indentation are wrong, all or nothing.

```console
$ patch-surgeon answer.md --root .
ok   src/price.js:1  indent
ok   src/log.js  new file
All 2 edits fit 2 files. Add --write to apply.
```

That is real output. The files are in [`examples/patch-surgeon`](../../examples/patch-surgeon).

## Try it

```sh
npx github:HieuDev9999/adult-supervision patch-surgeon --help
```

Or copy `scripts/patch-surgeon.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill patch-surgeon
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It does not check that the change is right. Run your tests after.

Part of [adult-supervision](../../README.md). MIT license.
