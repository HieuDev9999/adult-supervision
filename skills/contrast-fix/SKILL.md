---
name: contrast-fix
description: "Finds text and background pairs that fail WCAG contrast and computes the nearest colour that passes. Use after a model picks colours, when building themes or dark mode, and for accessibility checks."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# contrast-fix

`scripts/contrast-fix.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/contrast-fix.mjs src/` on your styles, or check one pair with `--fg` and `--bg`.
2. Take the suggested colour. It is the closest one that passes, with the same hue.
3. Use `--write` to replace failing literal colours in place, then look at the page once.

## Reading the result

4.5 is needed for body text and 3 for large text. `--level AAA` asks for more.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- Models guess at contrast ratios. This computes them, so there is no back and forth.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It checks rules that set both colours, or one pair you name. Text over pictures needs eyes.
