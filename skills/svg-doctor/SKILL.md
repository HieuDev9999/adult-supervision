---
name: svg-doctor
description: "Checks SVG that a model wrote and fixes what is safe to fix: broken markup, missing viewBox, duplicate ids, gradients that point nowhere, shapes off the canvas, scripts and remote files. Use after generating icons, logos or illustrations as SVG."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# svg-doctor

`scripts/svg-doctor.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/svg-doctor.mjs icon.svg`.
2. Run it with `--write` to fix the safe problems.
3. Redraw only the parts it names that it cannot fix, such as shapes outside the canvas.

## Reading the result

A shape that is off the canvas or paints nothing is a sign that the model lost track of its coordinates.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- Rounded coordinates make the file smaller, which counts each time it goes through a prompt.
- Ask for the one broken shape again, not the whole drawing.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It checks that a drawing is sound, not that it looks good.
