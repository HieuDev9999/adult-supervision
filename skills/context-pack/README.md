# context-pack

**The right files for one question, in one paste, inside a budget.**

Collects the files that answer one question, within a token budget, as one text for any chat model.

```console
$ context-pack "why is the discount applied twice" shop --list
   119  whole   shop/discount.js  (matches discount)
   130  whole   shop/checkout.js  (matches discount)
    50  outline shop/money.js  (imported by shop/discount.js)

3 of 6 files, about 449 tokens.
```

That is real output. The files are in [`examples/context-pack`](../../examples/context-pack).

## Try it

```sh
npx github:HieuDev9999/adult-supervision context-pack --help
```

Or copy `scripts/context-pack.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill context-pack
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It ranks by words and imports. Name the feature the way the code does and it works better.

Part of [adult-supervision](../../README.md). MIT license.
