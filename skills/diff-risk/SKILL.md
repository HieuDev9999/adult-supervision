---
name: diff-risk
description: "Puts a large change in reading order, riskiest first, with the reason for each file: secrets, SQL built from strings, login code, deletions, code without tests. Use before reviewing a big or AI-written diff, or to cut a diff down before a review by a strong model."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# diff-risk

`scripts/diff-risk.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/diff-risk.mjs --base main`, or pipe a diff in.
2. Read the files at the top yourself.
3. For a second opinion, run it with `--brief` and give only that to your strongest model.

## Reading the result

The score orders files. It is not a grade for the change.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- `--brief` keeps the risky hunks and drops lock files, generated code and renames.
- Let a small model look over the low-risk rest.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It works from patterns, so a quiet mistake in logic can sit low in the list.
