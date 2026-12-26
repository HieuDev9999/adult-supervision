---
name: prompt-lint
description: "Finds the lines in a prompt, rules file or skill that waste tokens or pull against each other: contradictions, repeats, rules nobody can check, filler, leftovers. Use when writing or trimming CLAUDE.md, AGENTS.md, a system prompt or a skill."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# prompt-lint

`scripts/prompt-lint.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/prompt-lint.mjs CLAUDE.md`.
2. Settle each conflict by saying which rule wins.
3. Replace words nobody can check, like "clean code", with something you can point at.

## Reading the result

Errors break the prompt. Warnings cost tokens or make results swing.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- Every line you cut is saved on every turn of every session.
- After trimming, run prompt-regress to see that nothing got worse.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It knows English patterns best.
