---
name: silence-cut
description: "Finds the dead air in a talking video or voice recording and builds the jump cuts, as a finished file or an edit list. Use for tutorials, podcasts, vlogs and screen recordings with pauses."
license: MIT
compatibility: Needs Node.js 18 or newer, and ffmpeg for video and for rendering
---

# silence-cut

`scripts/silence-cut.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/silence-cut.mjs talk.mp4` and look at how much it would remove.
2. Too tight? Raise `--pad`. Too loose? Lower `--min`.
3. Run it with `--render out.mp4`, or `--edl talk.edl` to finish in a video editor.

## Reading the result

The silence level is worked out from the recording. Set `--db` yourself when music plays under the voice.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- Cut the silence before you transcribe. Many speech services charge by the minute.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It hears loudness, not words, so it leaves "um" in when it is as loud as speech.
