---
name: log-distill
description: "Runs a noisy command and returns only the part that matters: errors with context, counts for repeated lines, and where the full log is kept. Use for test runs, builds, installs and any command whose output may be longer than a screen, and to shrink a log file."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# log-distill

`scripts/log-distill.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/log-distill.mjs -- npm test` in place of `npm test`. Any command works after the `--`.
2. Fix what the digest shows.
3. If the digest is not enough, search the full log at the path it prints. Do not print the whole file.

## Reading the result

The exit code is the one of your command, so scripts and agents can still tell pass from fail.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly. With `--`, the exit code is the one of the command it ran.

## Saving tokens

- Every line that stays out of the conversation is also left out of every later turn.
- Put one line in your rules file: "Run tests and builds through log-distill."
- Search the full log with `rg` when you need one more line.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

What matters is judged by patterns and by how rare a line is. The full log always stays on disk.
