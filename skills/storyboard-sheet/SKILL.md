---
name: storyboard-sheet
description: "Turns a shot list into a storyboard page that prints well, with drawn frames for shots that have no picture yet. Use to show a video plan to a client or team, or to check the flow before generating clips."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# storyboard-sheet

`scripts/storyboard-sheet.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Use the same JSON file as shot-lint.
2. Run `node scripts/storyboard-sheet.mjs shots.json --out board.html`, with `--ratio 9:16` for phone video.
3. Open it in a browser and print, or add `--embed` to send it as one file.

## Reading the result

The red bar shows how long each shot is next to the others.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- The sketches are drawn by code, so a first board needs no image model at all.
- Make pictures only for the shots that survive the review.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

The sketches show size, movement and light. They are not art.
