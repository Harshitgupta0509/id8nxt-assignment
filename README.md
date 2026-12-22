# Wording support checker

Checks **wording support, not truth**. Supply any two English TXT files; the same rules run for every topic. No models, APIs, runtime dependencies or build step. Codex wrote the code and all test cases, including the three in `cases.json`, under my direction.

## Run

Requires Node 24 or newer. No installation is needed to run the checker or tests:

```sh
node checker.ts reference.txt answer.txt
node --test
```

For development-only type checking: `npm ci`, then `npm run typecheck` (use `npm.cmd` if PowerShell blocks npm scripts). Missing arguments, unreadable files and empty files produce errors and exit code 1.

Example from the included files:

```text
3. "Standard shipping takes 8 days."
   Verdict: contradicted
   Reference 1: "Standard shipping takes 5 days."
   Reason: Numbers differ: answer [8], reference [5].
```

## Decisions

Both files use identical normalization for case, spacing, quotes, listed contractions, plurals, numbers (zero–ninety-nine, comma groups and dollar amounts), and AM/PM time formats. Past-tense forms are not converted to present. Filler is removed before plural normalization; `a few` differs from `few`. `is/are` and `was/were` match within each pair, but present and past differ.

Sentences and bullets become claims while retaining original text. Unpunctuated lines join lowercase/digit continuations; bullet continuations must be indented. New bullets and blank lines stay separate. Conjunctions split only with common verbs on both sides and no listed condition marker (`if`, `unless`, `except`, `only`, `when`, `while`, `until`, `provided`, `as long as`, `during`). Questions remain claims.

Reference ranking counts matching important-word occurrences, excluding numbers, a general measurement-unit list and negation. At least 50% claim coverage is required. Ties prefer fewer extra words, then compare every remaining candidate. Important qualifiers and word order are retained.

- **supported:** all comparisons match; initial `it/they/this/that` prevents approval.
- **partial:** missing/extra words, changed order, missing number, different negation words with equal negation counts and otherwise matching wording, or tied evidence gives different verdicts.
- **contradicted:** numbers/recognized units differ or one side has extra negation (even when both sides are negated), while all remaining important words match in order.
- **unsupported:** no close evidence, or number/unit/negation differences accompany other wording differences.
- **no claim:** greeting/courtesy only.

Reasons list differing words, numbers, units or negation. Tied evidence is shown. Inputs are never executed or treated as instructions.

## Tests and limits

Tests load `cases.json` (three everyday topics) and `extra-cases.json` (regressions and edge cases). Expectations are set before execution, not changed to make tests pass. One expected verdict (the “simple past form” case) was intentionally changed from `supported` to `partial` when the past-tense rule changed. Tests check verdicts, unexpected approvals, text preservation and CLI errors. See `FUNCTIONS.md` for the function walkthrough.

Wrong **supported** verdicts can come from headings such as “Old policy,” later sentences cancelling earlier ones, conflicting sentences of different lengths, abbreviations such as “Inc.,” capital-letter wrapped continuations, or a condition shared by two joined claims. Unit conversions can be wrongly **contradicted**. Paraphrases, complex context, unfamiliar units and limited word lists also cause mistakes. There is no heading analysis, unit conversion or detection of left-out facts, and no universal accuracy guarantee.

**One thing I would change:** The checker reads each sentence alone, so it can approve “Returns are free” under a heading like “Old policy”. I would make it use headings as context.
