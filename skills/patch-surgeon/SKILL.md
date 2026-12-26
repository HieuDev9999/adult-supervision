---
name: patch-surgeon
description: "Applies patches written by chat models even when line numbers, counts or indentation are wrong, all or nothing. Use when git apply or patch refuses a model's diff, or to paste an answer from ChatGPT, Gemini or another chat into a repository."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# patch-surgeon

`scripts/patch-surgeon.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Save the answer to a file and run `node scripts/patch-surgeon.mjs answer.md --root .`. Nothing is written yet.
2. Read the list. "exact" needs no look. "indent" and "fuzzy" are matches to check.
3. Run it again with `--write`. If any part fails, nothing is written.

## Reading the result

A failed block names the closest place in the file and what differs there.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- Ask chat models for SEARCH/REPLACE blocks or a diff instead of whole files. On a long file that is a small part of the output tokens.
- When a block fails, send back only the message for that block, not the file.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It does not check that the change is right. Run your tests after.
