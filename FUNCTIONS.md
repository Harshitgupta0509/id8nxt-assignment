# Function guide

The code compares words. It does not understand facts or extract subject/action fields.

## `lib.ts`: text preparation

| Function | Simple explanation |
| --- | --- |
| `normalizeText` | Makes case, whitespace and curly quotes consistent, removes a starting BOM, and expands the listed unambiguous contractions. |
| `normalizeNumbers` | Converts zero–ninety-nine to digits, removes numeric grouping commas, and expands dollar/percent notation. |
| `normalizeWord` | Equates `is/are` and `was/were` and normalizes regular/irregular plurals. Leaves past-tense suffixes and irregular past forms unchanged; never removes prefixes. |
| `normalizeTimes` | Makes `9:00 AM`, `9 am` and `9 a.m.` comparable, preserving hours, minutes and AM/PM. |
| `hasCommonVerb` | Looks for a word in the general English verb list before allowing a conjunction split. |
| `splitJoined` | Splits at `and`, `but` or `;` when the verb and condition rules allow it. Connectors stay in the displayed original text. |
| `make` (inside `splitJoined`) | Builds a claim from original character positions and a separate comparison slice. |
| `continuesOnNextLine` | Joins an unpunctuated line to a lowercase/digit continuation, excluding new bullets and blank lines. Continuations belonging to a bullet must be indented; non-indented lines remain separate. |
| `splitClaims` | Finds sentence and line boundaries, joining wrapped continuation lines and protecting decimal/abbreviation periods; returns original text and offsets. |
| `withoutBullet` | Removes a leading bullet or numbered-list marker for comparison, without altering displayed text. |
| `isCourtesyOnly` | Recognizes complete greetings/courtesies. A question mark or additional wording prevents this shortcut. |
| `importantWords` | Creates tokens and removes filler before plural normalization. Preserves `a few`, forms of “be,” qualifiers, repetitions, questions and unknown symbols. |

## `lib.ts`: comparison

| Function | Simple explanation |
| --- | --- |
| `isNumber` | Recognizes a numeric token. |
| `scoringWords` | Excludes numbers, recognized measurement units and negation from evidence ranking. |
| `sameWords` | Checks whether two token lists have exactly the same words in the same order. |
| `missingWords` | Finds words on one side that cannot be paired with the other side, counting repeats. |
| `findClosestReferences` | Finds the most word overlap, enforces the 50% threshold, then prefers fewer extra words. Keeps all remaining ties. |
| `difference` | Formats a plain explanation showing the answer's values and the reference's values. |
| `compareClaim` | Applies verdict rules, including extra negation on either side even if both are negated. Contradictions require matching remaining wording in order; omitted numbers remain partial. Also checks order and unclear starting pronouns. |
| `checkAnswer` | Runs the pipeline for each answer segment. It handles courtesy-only text, absent evidence and tied references, returning verdicts and original evidence. |

## CLI and tests

| Function | Simple explanation |
| --- | --- |
| `readTextFile` in `checker.ts` | Reads UTF-8 text and produces a clear error for unreadable or empty files. |
| `main` in `checker.ts` | Requires two paths, runs the checker, and prints claims, verdicts, evidence and reasons. The outer error handler sets exit code 1 on failure. |
| `isCase` in `checker.test.ts` | Checks that each JSON test object has the required fields and valid verdict names. |
| `loadCases` in `checker.test.ts` | Reads either case file and validates it without editing its contents. |
| `run` inside the CLI test | Starts the CLI using the same Node executable as the test runner and captures its output and exit code. |

The remaining inline callbacks apply these functions to lists or assert test expectations; they introduce no separate topic-specific checking rules.
