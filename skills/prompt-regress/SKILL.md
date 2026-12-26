---
name: prompt-regress
description: "Runs the same cases against any model command and shows what a prompt change or model change broke, with repeats to tell bad luck from a real change. Use after editing a prompt, before moving to a cheaper or newer model, and for prompts that must return strict formats."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# prompt-regress

`scripts/prompt-regress.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Get a sample with `node scripts/prompt-regress.mjs --example`. Write three to ten cases with checks.
2. Save how things are now: `node scripts/prompt-regress.mjs cases.json --runs 5 --save base.json`.
3. Change the prompt or use `--cmd` with another model, then run it with `--against base.json`.

## Reading the result

FLAKY means that it passes only some of the time. "could be chance" means that you need more runs to know.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- Test the small model first. If it passes every case, that is the one to use for this job.
- Checks run on your computer and cost nothing. Only the prompt itself does.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It runs the command in the case file, so read a file from someone else before you run it. Each run is a real call to your model.
