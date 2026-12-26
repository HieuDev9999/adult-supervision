---
name: pixel-diff
description: "Compares two PNG screenshots and says in words what changed and where. Use to check that a style change touched only what it should, to compare a page with a design, and to give a text model a cheap look at its own work."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# pixel-diff

`scripts/pixel-diff.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Save a screenshot before the change and one after, at the same size.
2. Run `node scripts/pixel-diff.mjs before.png after.png`.
3. If a region changed that you did not mean to change, find the rule that did it.

## Reading the result

Regions are given as x, y, width and height, so you can match them to elements.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- A few lines of text cost much less than two pictures.
- Send a picture to a vision model only when a region needs a judgement, and crop it to that region.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It reads PNG only. Moving content, clocks and ads need `--ignore`.
