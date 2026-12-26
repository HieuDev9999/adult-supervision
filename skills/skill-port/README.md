# skill-port

**Write a skill once. Use it in every AI tool you pay for.**

Checks an agent skill against the shared standard and copies it to Claude Code, Codex, Gemini CLI, Antigravity, Cursor, Copilot, Windsurf and ChatGPT in the shape each expects.

```console
$ skill-port check skills/meeting-notes
ok   meeting-notes  about 39 tokens
1 of 1 skill will load.
```

```console
$ skill-port sync skills --to all --dry
claude       1 skill, 1 file (not written)
codex        1 skill, 1 file (not written)
gemini       1 skill, 1 file (not written)
antigravity  1 skill, 1 file (not written)
cursor       1 skill, 1 file (not written)
copilot      1 skill, 1 file (not written)
windsurf     1 skill, 1 file (not written)
chatgpt      1 skill, 1 file (not written)
```

That is real output. The files are in [`examples/skill-port`](../../examples/skill-port).

## Try it

```sh
npx github:HieuDev9999/adult-supervision skill-port --help
```

Or copy `scripts/skill-port.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill skill-port
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It checks form. Whether a skill helps is for you to try.

Part of [adult-supervision](../../README.md). MIT license.
