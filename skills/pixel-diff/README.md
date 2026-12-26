# pixel-diff

**Screenshot comparison for models that read words, not pixels.**

Compares two PNG screenshots and says in words what changed and where.

```console
$ pixel-diff before.png after.png
4.51% of pixels changed, in 2 regions.
  bottom left: x=24 y=184 110x34, average #cb5d30 -> #37846f
  middle right: x=234 y=70 36x20, average #faf9f6 -> #1b1c1e
```

That is real output. The files are in [`examples/pixel-diff`](../../examples/pixel-diff).

## Try it

```sh
npx github:HieuDev9999/adult-supervision pixel-diff --help
```

Or copy `scripts/pixel-diff.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill pixel-diff
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It reads PNG only. Moving content, clocks and ads need `--ignore`.

Part of [adult-supervision](../../README.md). MIT license.
