---
name: palette-forge
description: "Builds a full light and dark interface palette from one brand colour, with every text pair proven to pass contrast. Use when starting a design, adding dark mode, or when a model keeps inventing colours."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# palette-forge

`scripts/palette-forge.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/palette-forge.mjs "#c2410c" --css theme.css`.
2. Use only the variables in that file. Do not add new colours by hand.
3. Open a preview with `--html preview.html` if a person wants to choose.

## Reading the result

The proof table lists each pair and its ratio.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- A theme file of variables is shorter than colours repeated through components, in every later prompt.
- Fix the palette once by script. Spend the strong model on layout and words.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It proves contrast, not taste.
