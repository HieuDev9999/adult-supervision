---
name: beat-cut
description: "Finds the tempo and beats in a music track and lays out cuts on them, on whole frames. Use when editing clips to music, making reels, or timing AI video shots to a song."
license: MIT
compatibility: Needs Node.js 18 or newer, and ffmpeg for formats other than WAV
---

# beat-cut

`scripts/beat-cut.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/beat-cut.mjs song.mp3 --every 4 --length 30`, or `--clips 12` for an exact number of shots.
2. Use the length of each shot when you ask the video model for clips. Ask for a little more and trim.
3. Write an edit list with `--edl cuts.edl`, or put the times into cutlist.

## Reading the result

If it says the beat is weak, check the first two cuts by ear before you trust the rest.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- Knowing the exact length of each shot first means fewer clips to pay for again.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It is made for steady music. Rubato, free jazz and speech have no grid to find. Formats other than WAV need ffmpeg.
