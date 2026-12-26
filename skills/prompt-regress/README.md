# prompt-regress

**Unit tests for prompts. Yes, you need them.**

Runs the same cases against any model command and shows what a prompt change or model change broke, with repeats to tell bad luck from a real change.

```console
$ prompt-regress cases.json
PASS  plain order
FAIL  number in words
        does not match /"qty":\s*12/
        got: {"item": "eggs", "qty": "a dozen"}
FAIL  nothing ordered
        is not valid JSON
        got: We open at 9, but I can not take an order from that!

1 of 3 cases passed.
```

That is real output. The files are in [`examples/prompt-regress`](../../examples/prompt-regress).

## Try it

```sh
npx github:HieuDev9999/adult-supervision prompt-regress --help
```

Or copy `scripts/prompt-regress.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill prompt-regress
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It runs the command in the case file, so read a file from someone else before you run it. Each run is a real call to your model.

Part of [adult-supervision](../../README.md). MIT license.
