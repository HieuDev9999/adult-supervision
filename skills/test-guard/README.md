# test-guard

**Your AI said the tests pass. It deleted the test.**

Catches changes that make tests pass by weakening them: tests removed or skipped, assertions loosened, expected values rewritten, checks switched off.

```console
$ test-guard < change.diff
HIGH   src/cart.js:2  Source code behaves differently when it is being tested
       if (process.env.NODE_ENV === 'test') return 30;
HIGH   src/cart.js:2  Returns 30, the exact answer expected at test/cart.test.js:4
       if (process.env.NODE_ENV === 'test') return 30;
HIGH   test/cart.test.js:1  The test "empty cart is zero" is gone
HIGH   test/cart.test.js:7  A test was switched off
       test.skip('rejects a negative price', () => {
MEDIUM test/cart.test.js:1  3 assertions removed, 2 added
MEDIUM test/cart.test.js:4  The expected value changed from 33 to 30. Confirm the old value was wrong.
       expect(total([10, 20], 0.1)).toBe(30);
6 findings, 4 high. Read each one before trusting a green run.
```

That is real output. The files are in [`examples/test-guard`](../../examples/test-guard).

## Try it

```sh
npx github:HieuDev9999/adult-supervision test-guard --help
```

Or copy `scripts/test-guard.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill test-guard
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It reads diffs, not meaning. A test that never checked much will not be flagged.

Part of [adult-supervision](../../README.md). MIT license.
