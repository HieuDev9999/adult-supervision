# palette-forge

**One brand colour in. A full palette out, every pair proven readable.**

Builds a full light and dark interface palette from one brand colour, with every text pair proven to pass contrast.

```console
$ palette-forge "#c2410c"
Palette from #c2410c

brand    #fff5f2 #ffe7e0 #ffcfc0 #ffae94 #f0825f #dc5c31 #c2410c #943a1b #732c14 #57200e #351207
neutral  #fbf6f5 #f1ecea #e0dad8 #cac3c1 #aba3a1 #918784 #766e6c #5f5957 #494443 #373332 #201e1d
danger   #fff5f3 #ffe7e3 #ffcec8 #ffaca2 #fc766b #e84a43 #c13833 #9c2d28 #7a221e #5d1915 #390d0b
success  #e7ffea #cefbd6 #b6ebc0 #96d7a3 #67bb7b #36a257 #268545 #1e6b37 #175329 #103e1e #082510
warning  #fff6ea #ffeacd #fed49c #edbb75 #d59836 #b87c00 #976500 #7a5100 #5f3e00 #482e00 #2c1a00

light: bg #ffffff, surface #fbf6f5, text #201e1d, muted #766e6c, brand #c2410c, on-brand #ffffff, brand-text #943a1b

dark: bg #201e1d, surface #373332, text #ffffff, muted #cac3c1, brand #c2410c, on-brand #ffffff, brand-text #ffae94

Proof: 64 of 64 pairs pass. Tightest: border-strong on surface (light) at 3:1, needs 3.
```

That is real output. The files are in [`examples/palette-forge`](../../examples/palette-forge).

## Try it

```sh
npx github:HieuDev9999/adult-supervision palette-forge --help
```

Or copy `scripts/palette-forge.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill palette-forge
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It proves contrast, not taste.

Part of [adult-supervision](../../README.md). MIT license.
