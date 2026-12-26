<p align="center"><img src="docs/hero.svg" width="100%" alt="An agent says that all tests pass and the bug is fixed. test-guard answers that one test is gone, one was switched off, and the code returns the expected answer by hand."></p>

# adult-supervision

**30 small tools that catch what Claude, ChatGPT, Gemini and Codex get wrong.**

Models are good at ideas and bad at counting. They say the tests pass after deleting the test. They import packages that nobody wrote. They change a character's jacket between two video shots. Asking the model to "be careful" costs tokens and does not help.

So each of these is a short program that does the counting, and a skill that tells your agent when to run it.

- **No model calls.** Everything is computed on your computer, so checks cost nothing and give the same answer twice.
- **Nothing to install.** Each tool is one file of plain Node.js. No packages, no account, no tracking.
- **Works where you work.** Claude Code, Codex, Gemini CLI, Antigravity, Cursor, Copilot, and plain chat through the command line.

## Try one now

In any repository that an AI has touched:

```sh
npx github:HieuDev9999/adult-supervision test-guard
npx github:HieuDev9999/adult-supervision phantom-deps .
npx github:HieuDev9999/adult-supervision session-autopsy
```

The last one reads your newest Claude Code or Codex session and shows where the tokens went.

## Give them to your agent

```sh
npx skills add HieuDev9999/adult-supervision
```

It asks which skills and which tools. To take only one, add `--skill test-guard`.

<details>
<summary>Claude Code plugin, Codex, Gemini CLI, Antigravity, ChatGPT</summary>

**Claude Code**, as a plugin:

```
/plugin marketplace add HieuDev9999/adult-supervision
/plugin install everything@adult-supervision
```

In Claude Code 2.1.275 or later one line does it: `/plugin install everything --marketplace HieuDev9999/adult-supervision`.

There are smaller sets too: `just-code`, `just-design`, `just-video`, `just-ai` and `just-auto`.

**Codex**: put the folders that you want from `skills/` into `.agents/skills` in your project, or `~/.agents/skills` for all projects.

**Gemini CLI**: `gemini skills install https://github.com/HieuDev9999/adult-supervision.git`, or use `.gemini/skills`.

**Antigravity**: use `.agents/skills` in your workspace.

**ChatGPT and other chats**: run the tools yourself and paste the short result. `skill-port sync skills --to chatgpt` also makes text files to upload to a project.

One command does all of it from a clone: `node bin/adult-supervision.mjs skill-port sync skills --to all --into /path/to/project`.

</details>

## The tools

Every page shows real output, made by running the tool on the files in [`examples`](examples).

<!-- tools -->

### Code

| Tool | |
| --- | --- |
| [**test-guard**](skills/test-guard) | Your AI said the tests pass. It deleted the test. |
| [**phantom-deps**](skills/phantom-deps) | That package your AI just imported? It does not exist. |
| [**patch-surgeon**](skills/patch-surgeon) | Applies the broken diffs that "git apply" throws back. |
| [**diff-risk**](skills/diff-risk) | A 60-file AI diff, in the order you should read it. |
| [**log-distill**](skills/log-distill) | 3,000 lines of log in. The 20 that matter out. |
| [**context-pack**](skills/context-pack) | The right files for one question, in one paste, inside a budget. |
| [**attempt-ledger**](skills/attempt-ledger) | So tomorrow's session stops retrying yesterday's bad idea. |

### Design

| Tool | |
| --- | --- |
| [**overflow-hunt**](skills/overflow-hunt) | Finds the sideways scroll before your phone does. |
| [**contrast-fix**](skills/contrast-fix) | Grey text on grey, fixed with maths. |
| [**palette-forge**](skills/palette-forge) | One brand colour in. A full palette out, every pair proven readable. |
| [**token-mine**](skills/token-mine) | Your codebase already has a design system. It is just hiding. |
| [**svg-doctor**](skills/svg-doctor) | For SVGs drawn by something that cannot see. |
| [**pixel-diff**](skills/pixel-diff) | Screenshot comparison for models that read words, not pixels. |

### Video and sound

| Tool | |
| --- | --- |
| [**cutlist**](skills/cutlist) | ffmpeg commands your AI cannot get wrong, because it does not write them. |
| [**beat-cut**](skills/beat-cut) | Cuts that land on the beat, without listening to it 40 times. |
| [**silence-cut**](skills/silence-cut) | Jump cuts for people who say "um" for a living. |
| [**caption-fit**](skills/caption-fit) | Captions people can finish reading. |
| [**shot-lint**](skills/shot-lint) | Why does her jacket change colour every four seconds? |
| [**storyboard-sheet**](skills/storyboard-sheet) | See the whole film on one page before you pay for a second of it. |

### Prompts, skills and tools for models

| Tool | |
| --- | --- |
| [**prompt-lint**](skills/prompt-lint) | Your CLAUDE.md is arguing with itself. |
| [**prompt-regress**](skills/prompt-regress) | Unit tests for prompts. Yes, you need them. |
| [**json-mender**](skills/json-mender) | Stop paying for a second call because of one trailing comma. |
| [**skill-audit**](skills/skill-audit) | You just gave a stranger's markdown file shell access. |
| [**skill-port**](skills/skill-port) | Write a skill once. Use it in every AI tool you pay for. |
| [**mcp-lint**](skills/mcp-lint) | See what your MCP servers cost before you say hello. |

### Agents and automation

| Tool | |
| --- | --- |
| [**blast-radius**](skills/blast-radius) | Know what a command will destroy before your agent runs it. |
| [**context-diet**](skills/context-diet) | What your agent reads before you type a word, on a scale. |
| [**session-autopsy**](skills/session-autopsy) | Find out where your tokens went. You will not like it. |
| [**model-router**](skills/model-router) | Stop using your best model to rename variables. |
| [**voice-match**](skills/voice-match) | Does this sound like you, or like everyone? |

<!-- /tools -->

## Spend less on the expensive models

Let scripts do the heavy lifting, let a small model do the typing, and keep the strong model for thinking. [How to spend fewer tokens](docs/save-tokens.md) shows how the tools here fit together with ripgrep, jq and friends, and which work to give to which model.

The short version for your rules file:

```markdown
- Run tests and builds through `log-distill --`. Never print a whole log.
- Before saying that the tests pass, run `test-guard`.
- After adding an import, run `phantom-deps .`.
- When a fix fails, note it with `attempt-ledger add` before trying the next one.
```

## What this is not

It does not make a model smarter, and a clean result is not a promise. These tools find known kinds of mistakes. Each page has a section on what its tool cannot do. Token counts are estimates.

## Use it at work, or earn with it

It is MIT licensed. You may use it in paid work, change it and sell what you build on it. Some honest ways people could do that, with no promise of income:

- Offer a review of AI-written code or of a team's agent setup, using `diff-risk`, `test-guard`, `context-diet` and `session-autopsy`.
- Make videos for clients with `shot-lint`, `storyboard-sheet`, `cutlist` and `caption-fit`.
- Build a hosted version of one tool for people who do not use a terminal.

If a tool saved you an afternoon, a star helps the next person find it.

## Contributing

Found something that a model keeps getting wrong? [Open an issue](https://github.com/HieuDev9999/adult-supervision/issues) with an example. That is the most useful thing there is.

Changing a tool: edit `skills/<name>/scripts/<name>.mjs`, then run `npm run build` and `npm test`. The tests run every tool, with real ffmpeg renders where ffmpeg is installed. Code that several tools share lives in `tools/kit.mjs`, and the words for every page live in `tools/catalog.mjs`. The code was written with the help of an AI model, and yes, it was supervised by these tools.

## License

[MIT](LICENSE)
