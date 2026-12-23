# Wording support checker

Checks an AI answer against a reference TXT file, claim by claim: **wording support, not truth**. Works across topics with no models, APIs, runtime dependencies or build step.

Codex wrote the code and all test cases under my direction.

## Run

**Node 24+ required.** No dependency installation needed:

```sh
node checker.ts reference.txt answer.txt
node --test
```

Optional type check: `npm ci`, then `npm run typecheck`. Use `npm.cmd` if PowerShell blocks npm scripts. Invalid arguments or unreadable/empty files exit with a clear error.

Example from the included files:

```text
3. "Standard shipping takes 8 days."
   Verdict: contradicted
   Reference 1: "Standard shipping takes 5 days."
   Reason: Numbers differ: answer [8], reference [5].
```

## Decisions

- **Prepare:** normalize formatting, listed contractions, plurals, numbers and times. Preserve tense, qualifiers and distinctions such as `a few` versus `few`.
- **Split:** keep original claim text; handle sentences, bullets and wrapped lines. Split joined claims conservatively around conditions. Questions still count as claims.
- **Compare:** require at least 50% word coverage, excluding numbers, units and negation from ranking. Prefer fewer extra words, then check all remaining ties. Show evidence and specific differences; never execute input text.

| Verdict | Meaning |
|---|---|
| **supported** | Every comparison matches; initial `it/they/this/that` blocks approval. |
| **partial** | Extra/missing words, changed order, a missing number, equal counts of different negations, unclear pronouns, or disagreeing ties. |
| **contradicted** | Changed numbers/units or extra negation, with remaining wording matching in order. |
| **unsupported** | No close evidence, or number/unit/negation changes alongside other wording differences. |
| **no claim** | Greeting or courtesy only. |

## How it improved

Each version was tested on new sentences and tricky
false claims. The goal was to stop false claims from being marked
`supported`. These extra checks were run separately and are not all in
this repo.

| Version | Problem found | Fix |
|---|---|---|
| First draft | Approved 13 of 25 tricky false claims. A condition on the next line was missed, "was free" matched "is free", and "does not" was not always seen as a contradiction. | Joined wrapped lines, kept is/was different, fixed the "does" bug and stopped splitting sentences with words like "until". |
| Second version | Down to 6 of 25. But 18 new tricks found 9 more wrong approvals, such as wrapped bullets and "offered" matching "offers". | Joined indented bullet lines and stopped treating past and present tense as equal. |
| Final version | 6 of the first 25 and 4 of the 18 newer tricks still get through, mostly because of headings and context. | Left as known limits, because fixing them needs an understanding of context, not more word rules. |

## Tests and limits

- **Coverage:** `cases.json` has three everyday topics; `extra-cases.json` covers regressions. Tests check verdicts, incorrect approvals, text preservation and CLI errors.
- **Expectations:** set before running tests. Only “simple past form” intentionally changed from `supported` to `partial` when the tense rule changed.
- **Wrong approvals:** headings like “Old policy,” later cancellations, unequal-length conflicts, “Inc.” abbreviations, capital-letter wrapped lines and shared conditions can cause false `supported` results.
- **Other limits:** unit conversions can be wrongly `contradicted`; paraphrases, unfamiliar units and limited word lists can fail. No heading/context understanding or detection of left-out facts. No accuracy guarantee. [Function walkthrough](FUNCTIONS.md).

**One thing I would change:** The checker reads each sentence alone, so it can approve “Returns are free” under a heading like “Old policy”. I would make it use headings as context.
