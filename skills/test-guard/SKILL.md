---
name: test-guard
description: "Catches changes that make tests pass by weakening them: tests removed or skipped, assertions loosened, expected values rewritten, checks switched off. Use after an agent says the tests pass, before a commit, and when reviewing a pull request that touches tests."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# test-guard

`scripts/test-guard.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/test-guard.mjs` in the repository. Use `--base main` for a whole branch, or `--staged` before a commit.
2. For each finding, open that line and decide: did the behaviour really change, or was the test bent to fit?
3. If the test was bent, put it back and fix the source instead. If the change is right, say why in the commit message.

## Reading the result

High findings are the ones that hide a failure. A rewritten expected value is not always wrong, but somebody has to have meant it.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- It reads the diff itself. Do not paste the diff into the conversation too.
- Only send the flagged hunks to your strongest model, with one question: is this the test or the code that is wrong?
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It reads diffs, not meaning. A test that never checked much will not be flagged.
