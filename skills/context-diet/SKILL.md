---
name: context-diet
description: "Weighs everything an agent reads before the first word: CLAUDE.md, AGENTS.md, GEMINI.md, rules, imports and skill descriptions, per tool, and says what to cut. Use when sessions start expensive or slow, when limits run out early, and before adding more rules."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# context-diet

`scripts/context-diet.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/context-diet.mjs .` in the project. Add `--home` for your personal files too.
2. Cut the lines it names. Move rarely used parts into a file that is read only when needed.
3. Run it again, then prompt-lint on what is left.

## Reading the result

The total counts once per turn. Caching makes it cheaper, not free, and it still takes room.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- This is the saving that repeats: a thousand tokens cut here are cut from every turn.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

Token counts are estimates. It does not see what a tool adds by itself.
