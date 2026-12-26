---
name: token-mine
description: "Reads the colours, spacing, radii, type sizes and shadows that a codebase really uses, finds near duplicates, and writes design tokens. Use before restyling an existing project, when a model must match an existing look, or to start a token file."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# token-mine

`scripts/token-mine.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/token-mine.mjs src/` and read what is used most and what is almost the same.
2. Write tokens with `--css tokens.css` or `--out tokens.json` (W3C design tokens format).
3. Give the model the token file, not the stylesheets.

## Reading the result

Two colours that no eye can tell apart are usually one colour typed twice.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- A token file of a page replaces thousands of lines of CSS in the prompt.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It reads CSS and style-like values in source files. Values worked out at run time are not seen.
