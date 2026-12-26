---
name: overflow-hunt
description: "Finds the CSS that will push a page sideways on a phone, without a browser. Use after writing or changing layout CSS, and when a page scrolls sideways on mobile."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# overflow-hunt

`scripts/overflow-hunt.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/overflow-hunt.mjs src/`. It checks at 320, 390 and 768 px.
2. Fix the rule it names. The message says what to change.
3. Run it again until it is quiet.

## Reading the result

It works out which media query wins at each width, so a wide rule that a phone rule overrides is not reported.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- It needs no screenshot, and a screenshot costs a vision model far more than a line of text.
- Clear these first, then take one screenshot at the end.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It reads CSS, not the page. Text that cannot wrap and widths set by scripts can still overflow.
