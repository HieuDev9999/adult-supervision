# diff-risk

**A 60-file AI diff, in the order you should read it.**

Puts a large change in reading order, riskiest first, with the reason for each file: secrets, SQL built from strings, login code, deletions, code without tests.

```console
$ diff-risk < change.diff
 54  src/accounts.js  +6 -1
       compares a password as plain text (line 15)
       builds SQL from variables (line 10)
       handles accounts

4 files, 12 changed lines. Read accounts.js first. 3 can be skimmed (1 generated).
```

That is real output. The files are in [`examples/diff-risk`](../../examples/diff-risk).

## Try it

```sh
npx github:HieuDev9999/adult-supervision diff-risk --help
```

Or copy `scripts/diff-risk.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill diff-risk
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It works from patterns, so a quiet mistake in logic can sit low in the list.

Part of [adult-supervision](../../README.md). MIT license.
