# prompt-lint

**Your CLAUDE.md is arguing with itself.**

Finds the lines in a prompt, rules file or skill that waste tokens or pull against each other: contradictions, repeats, rules nobody can check, filler, leftovers.

```console
$ prompt-lint RULES.md
RULES.md  about 109 tokens, 10 instructions
     3  info  "You are an expert senior engineer with 20 years " can go without changing what is asked
     6  warn  Pulls against line 5 about length. Say which one wins, or when each applies
     8  warn  "best practices" cannot be checked. Name what you would look for
    10  error Says the opposite of line 7
    11  warn  Says the same as line 9
    13  error "TODO" was left in
```

That is real output. The files are in [`examples/prompt-lint`](../../examples/prompt-lint).

## Try it

```sh
npx github:HieuDev9999/adult-supervision prompt-lint --help
```

Or copy `scripts/prompt-lint.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill prompt-lint
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It knows English patterns best.

Part of [adult-supervision](../../README.md). MIT license.
