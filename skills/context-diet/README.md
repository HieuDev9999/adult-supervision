# context-diet

**What your agent reads before you type a word, on a scale.**

Weighs everything an agent reads before the first word: CLAUDE.md, AGENTS.md, GEMINI.md, rules, imports and skill descriptions, per tool, and says what to cut.

```console
$ context-diet .
   175  CLAUDE.md
    22  AGENTS.md

Claude Code reads about 175 tokens before your first word: 5,250 over 30 turns, before caching.
Codex reads about 22 tokens before your first word: 660 over 30 turns, before caching.
Cursor reads about 22 tokens before your first word: 660 over 30 turns, before caching.
Copilot reads about 22 tokens before your first word: 660 over 30 turns, before caching.

Worth cutting (about 85 tokens in all):
    54  CLAUDE.md:27  History the agent does not need. Git already has it.
    17  CLAUDE.md:7  Says the same as line 5.
     8  CLAUDE.md:3  "You are an expert senior engineer." says nothing a strong model does not already do.
     6  CLAUDE.md:8  "- Follow best practices." says nothing a strong model does not already do.
```

That is real output. The files are in [`examples/context-diet`](../../examples/context-diet).

## Try it

```sh
npx github:HieuDev9999/adult-supervision context-diet --help
```

Or copy `scripts/context-diet.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill context-diet
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

Token counts are estimates. It does not see what a tool adds by itself.

Part of [adult-supervision](../../README.md). MIT license.
