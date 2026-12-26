---
name: cutlist
description: "Turns a short JSON description of an edit into an ffmpeg command whose timing is right: crossfade offsets, mixed sizes and frame rates, silent clips, titles, music that ducks under speech. Use whenever a video has to be put together from clips, in place of writing filter graphs by hand."
license: MIT
compatibility: Needs Node.js 18 or newer and ffmpeg
---

# cutlist

`scripts/cutlist.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Get a sample with `node scripts/cutlist.mjs --example` and write the edit as JSON.
2. Run `node scripts/cutlist.mjs edit.json`. It checks every clip and prints the timeline.
3. Run it with `--render`.

## Reading the result

The timeline shows when each clip really starts, with transitions counted.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- The JSON is a fraction of the filter graph, and there is nothing to debug.
- A small model can write the JSON. Keep the strong one for the story.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It needs ffmpeg. Titles use the default font of your system.
