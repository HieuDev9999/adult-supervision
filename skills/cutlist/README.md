# cutlist

**ffmpeg commands your AI cannot get wrong, because it does not write them.**

Turns a short JSON description of an edit into an ffmpeg command whose timing is right: crossfade offsets, mixed sizes and frame rates, silent clips, titles, music that ducks under speech.

```console
$ cutlist edit.json --no-probe
clip   starts   length  file
   1        0        3  shot1.mp4
   2      2.5    2.667  shot2.mp4  (dissolve, 0.5s)
   3    4.667      2.5  photo.jpg  (fade, 0.5s)

Total 7.167s, 1080x1920 at 30 fps.

ffmpeg -y -ss 0.5 -t 3 -i shot1.mp4 -ss 0 -t 4 -i shot2.mp4 -loop 1 -framerate 30 -t 2.7 -i photo.jpg -i song.mp3 -filter_complex '[0:v]setpts=(PTS-STARTPTS)/1,fps=30,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=1,trim=duration=3,setpts=PTS-STARTPTS,drawtext=text=Coffee at 6 am:expansion=none:fontsize=70:fontcolor=white:borderw=5:bordercolor=black@0.6:x=(w-text_w)/2:y=h*0.78,settb=AVTB[v0];[0:a]asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,apad,atrim=duration=3,asetpts=PTS-STARTPTS[s0];[1:v]setpts=(PTS-STARTPTS)/1.5,fps=30,split[a1][b1];[a1]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:2[c1];[b1]scale=1080:1920:force_original_aspect_ratio=decrease[d1];[c1][d1]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=1,trim=duration=2.667,setpts=PTS-STARTPTS,settb=AVTB[v1];[1:a]asetpts=PTS-STARTPTS,atempo=1.5,aresample=48000,aformat=channel_layouts=stereo,apad,atrim=duration=2.667,asetpts=PTS-STARTPTS[s1];[2:v]setpts=(PTS-STARTPTS)/1,fps=30,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,scale=2160:3840,zoompan=z='\''min(1+0.0008*on,1.15)'\'':x='\''iw/2-(iw/zoom/2)'\'':y='\''ih/2-(ih/zoom/2)'\'':d=1:s=1080x1920:fps=30,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=1,trim=duration=2.5,setpts=PTS-STARTPTS,settb=AVTB[v2];anullsrc=r=48000:cl=stereo,atrim=duration=2.5[s2];[v0][v1]xfade=transition=dissolve:duration=0.5:offset=2.5,settb=AVTB[x1];[s0][s1]acrossfade=d=0.5:c1=tri:c2=tri[y1];[x1][v2]xfade=transition=fade:duration=0.5:offset=4.667,settb=AVTB[x2];[y1][s2]acrossfade=d=0.5:c1=tri:c2=tri[y2];[3:a]asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,volume=0.5,apad,atrim=duration=7.167,afade=t=out:st=5.667:d=1.5[mu];[y2]asplit[k1][k2];[mu][k2]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350[md];[k1][md]amix=inputs=2:duration=first:normalize=0[am];[am]alimiter=limit=0.95[aout]' -map '[x2]' -map '[aout]' -t 7.167 -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart final.mp4
```

That is real output. The files are in [`examples/cutlist`](../../examples/cutlist).

## Try it

```sh
npx github:HieuDev9999/adult-supervision cutlist --help
```

Or copy `scripts/cutlist.mjs` anywhere. It is one file and needs nothing but Node.js 18, plus ffmpeg for video.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill cutlist
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It needs ffmpeg. Titles use the default font of your system.

Part of [adult-supervision](../../README.md). MIT license.
