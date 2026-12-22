export type Verdict = "supported" | "partial" | "contradicted" | "unsupported" | "no claim";
export type Claim = { text: string; comparisonText: string; start: number; end: number };
export type Decision = { verdict: Verdict; reason: string };
export type Result = Decision & { claim: string; references: string[] };
type Candidate = { claim: Claim; words: string[]; matched: number; extra: number };

const NEGATION = new Set(["not", "no", "never", "without", "neither", "nor"]);
// Only grammatical filler is ignored. Qualifiers, pronouns and prepositions stay.
const FILLER = new Set(["a", "an", "the", "do", "does", "did"]);
const UNITS = new Set([
  "second", "minute", "hour", "day", "week", "month", "year", "dollar", "cent", "euro", "pound",
  "gram", "kilogram", "milligram", "liter", "milliliter", "meter", "centimeter", "millimeter", "kilometer",
  "inch", "foot", "yard", "mile", "ounce", "cup", "teaspoon", "tablespoon", "percent", "degree",
  "celsius", "fahrenheit", "volt", "watt", "ampere", "hertz", "byte", "kilobyte", "megabyte", "gigabyte",
  "kg", "g", "mg", "l", "ml", "m", "cm", "mm", "km", "s", "ms", "min", "hr", "v", "w", "hz", "gb", "mb"
]);
const COMMON_VERBS = new Set([
  "is", "are", "was", "were", "be", "am", "has", "have", "had", "do", "does", "did", "can", "could",
  "may", "might", "must", "will", "would", "shall", "should", "get", "gets", "take", "takes", "took",
  "make", "makes", "made", "give", "gives", "gave", "need", "needs", "use", "uses", "go", "goes",
  "come", "comes", "say", "says", "contain", "contains", "include", "includes", "require", "requires"
]);
const CONTRACTIONS: Readonly<Record<string, string>> = {
  "can't": "can not", "cannot": "can not", "won't": "will not", "shan't": "shall not",
  "isn't": "is not", "aren't": "are not", "wasn't": "was not", "weren't": "were not",
  "don't": "do not", "doesn't": "does not", "didn't": "did not", "couldn't": "could not",
  "shouldn't": "should not", "wouldn't": "would not", "mustn't": "must not", "needn't": "need not",
  "hasn't": "has not", "haven't": "have not", "hadn't": "had not", "mightn't": "might not",
  "i'm": "i am", "you're": "you are", "we're": "we are", "they're": "they are",
  "i've": "i have", "you've": "you have", "we've": "we have", "they've": "they have",
  "i'll": "i will", "you'll": "you will", "he'll": "he will", "she'll": "she will",
  "it'll": "it will", "we'll": "we will", "they'll": "they will"
};
const SMALL_NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

export function normalizeText(text: string): string {
  return text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').toLowerCase()
    .replace(/\b[a-z]+(?:'[a-z]+)?\b/g, word => CONTRACTIONS[word] ?? word)
    .replace(/\s+/g, " ").trim();
}

export function normalizeNumbers(text: string): string {
  let normalized = text.replace(/\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/g, value => value.replaceAll(",", ""));
  normalized = normalized.replace(new RegExp(`\\b(${TENS.join("|")})(?:[ -](${SMALL_NUMBERS.slice(1, 10).join("|")}))?\\b`, "g"),
    (_match: string, tens: string, ones: string | undefined) => String((TENS.indexOf(tens) + 2) * 10 + (ones ? SMALL_NUMBERS.indexOf(ones) : 0)));
  normalized = normalized.replace(new RegExp(`\\b(${SMALL_NUMBERS.join("|")})\\b`, "g"), word => String(SMALL_NUMBERS.indexOf(word)));
  return normalized.replace(/\$\s*(\d+(?:\.\d+)?)/g, "$1 dollars")
    .replace(/(\d+(?:\.\d+)?)\s*%/g, "$1 percent");
}

export function normalizeWord(word: string): string {
  const irregular: Readonly<Record<string, string>> = { are: "is", were: "was", children: "child", people: "person", men: "man", women: "woman", feet: "foot", teeth: "tooth", mice: "mouse" };
  if (irregular[word]) return irregular[word];
  if (/^[a-z]+$/.test(word)) {
    if (word.length > 4 && /ies$/.test(word)) return word.slice(0, -3) + "y";
    if (/(ches|shes|xes|zzes)$/.test(word)) return word.slice(0, -2);
    if (word.length > 3 && /s$/.test(word) && !/(ss|us|is|ous)$/.test(word)) return word.slice(0, -1);
  }
  return word;
}

export function normalizeTimes(text: string): string {
  // Keep hours/minutes as numbers so a changed time still reports a number difference.
  return text.replace(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/g,
    (_match: string, hour: string, minute: string | undefined, period: string) =>
      `${Number(hour)}:${minute ?? "00"} ${period.replaceAll(".", "")}`);
}

function hasCommonVerb(text: string): boolean {
  return normalizeText(text).split(/\W+/).some(word => COMMON_VERBS.has(word));
}

function splitJoined(text: string, offset: number): Claim[] {
  const make = (start: number, end: number, comparisonStart = start): Claim => ({
    text: text.slice(start, end), comparisonText: text.slice(comparisonStart, end), start: offset + start, end: offset + end
  });
  if (/\b(if|unless|except|only|when|while|until|provided|as\s+long\s+as|during)\b/i.test(text)) return [make(0, text.length)];
  const claims: Claim[] = [];
  let start = 0;
  let comparisonStart = 0;
  for (const match of text.matchAll(/\b(?:and|but)\b|;/gi)) {
    const position = match.index;
    const after = position + match[0].length;
    if (hasCommonVerb(text.slice(comparisonStart, position)) && hasCommonVerb(text.slice(after))) {
      claims.push(make(start, position, comparisonStart));
      start = position; // Keep the connector in the displayed original text.
      comparisonStart = after;
    }
  }
  claims.push(make(start, text.length, comparisonStart));
  return claims;
}

function continuesOnNextLine(text: string, newline: number, claimStart: number): boolean {
  const previousStart = text.lastIndexOf("\n", newline - 1) + 1;
  const nextEnd = text.indexOf("\n", newline + 1);
  const previous = text.slice(previousStart, newline).trim();
  const nextLine = text.slice(newline + 1, nextEnd < 0 ? text.length : nextEnd);
  const next = nextLine.trim();
  const bullet = /^(?:[-*•]|\d+[.)])\s+/;
  const followsBullet = bullet.test(text.slice(claimStart, newline).trim());
  return previous.length > 0 && !/[.!?;:]["'”’)\]]*$/.test(previous) &&
    !bullet.test(next) && /^[a-z\d]/.test(next) &&
    (!followsBullet || /^[ \t]+/.test(nextLine));
}

export function splitClaims(text: string): Claim[] {
  // Mask periods without changing offsets, so output always uses original slices.
  let masked = text.replace(/\b(?:a\.m\.|p\.m\.|e\.g\.|i\.e\.)/gi, value => value.replaceAll(".", "·"))
    .replace(/\b(?:mr|mrs|ms|dr|prof|vs)\./gi, value => value.replaceAll(".", "·"))
    .replace(/(?<=\d)\.(?=\d)/g, "·");
  masked = masked.replace(/^(\s*(?:\d+\.))(?=\s)/gm, value => value.replaceAll(".", "·"));
  const claims: Claim[] = [];
  let start = 0;
  for (let index = 0; index < masked.length; index++) {
    const char = masked[index];
    const next = masked[index + 1];
    if ((char === "\n" && !continuesOnNextLine(text, index, start)) || ((char === "." || char === "!" || char === "?") && (next === undefined || /\s/.test(next)))) {
      const end = index + 1;
      if (text.slice(start, end).trim()) claims.push(...splitJoined(text.slice(start, end), start));
      start = end;
    }
  }
  if (text.slice(start).trim()) claims.push(...splitJoined(text.slice(start), start));
  return claims;
}

function withoutBullet(text: string): string {
  return text.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, "");
}

export function isCourtesyOnly(text: string): boolean {
  const normalized = normalizeText(withoutBullet(text));
  if (normalized.includes("?")) return false;
  return /^(?:(?:hello|hi|hey|thanks|thank you|please|good morning|good afternoon|good evening|goodbye|bye|you are welcome|welcome|sorry)[\s,.!;:]*)+$/.test(normalized);
}

export function importantWords(text: string): string[] {
  const normalized = normalizeTimes(normalizeNumbers(normalizeText(withoutBullet(text))));
  // Keep unknown symbols too: silently deleting them could manufacture a match.
  const tokens = normalized.match(/\d+(?:\.\d+)?|[\p{L}\p{M}]+(?:'[\p{L}\p{M}]+)*|[^\s\p{L}\p{M}\d]/gu) ?? [];
  return tokens.filter((word, index) => {
    if ([".", ",", "!", ":", ";"].includes(word)) return false;
    // The article changes the quantity in "a few"; preserve it before removing filler.
    if (word === "a" && tokens[index + 1] === "few") return true;
    return !FILLER.has(word);
  }).map(normalizeWord);
}

function isNumber(word: string): boolean { return /^\d+(?:\.\d+)?$/.test(word); }
function scoringWords(words: string[]): string[] {
  return words.filter(word => !isNumber(word) && !UNITS.has(word) && !NEGATION.has(word));
}
function sameWords(left: string[], right: string[]): boolean { return left.join("\u0000") === right.join("\u0000"); }
function missingWords(left: string[], right: string[]): string[] {
  const remaining = [...right];
  return left.filter(word => {
    const index = remaining.indexOf(word);
    if (index < 0) return true;
    remaining.splice(index, 1);
    return false;
  });
}

export function findClosestReferences(claimWords: string[], references: Claim[]): Candidate[] {
  const query = scoringWords(claimWords);
  if (query.length === 0) return [];
  const candidates = references.filter(ref => !isCourtesyOnly(ref.comparisonText)).map(claim => {
    const words = importantWords(claim.comparisonText);
    const scored = scoringWords(words);
    return { claim, words, matched: query.length - missingWords(query, scored).length, extra: missingWords(scored, query).length };
  });
  const mostMatched = Math.max(0, ...candidates.map(candidate => candidate.matched));
  if (mostMatched / query.length < 0.5) return [];
  const closest = candidates.filter(candidate => candidate.matched === mostMatched);
  const fewestExtra = Math.min(...closest.map(candidate => candidate.extra));
  return closest.filter(candidate => candidate.extra === fewestExtra);
}

function difference(label: string, answer: string[], reference: string[]): string {
  return `${label}: answer [${answer.join(", ") || "none"}], reference [${reference.join(", ") || "none"}]`;
}

export function compareClaim(answer: string[], reference: string[]): Decision {
  const answerBase = scoringWords(answer);
  const referenceBase = scoringWords(reference);
  const sameBase = sameWords(answerBase, referenceBase);
  const answerNegation = answer.filter(word => NEGATION.has(word));
  const referenceNegation = reference.filter(word => NEGATION.has(word));
  const answerNumbers = answer.filter(isNumber);
  const referenceNumbers = reference.filter(isNumber);
  const answerUnits = answer.filter(word => UNITS.has(word));
  const referenceUnits = reference.filter(word => UNITS.has(word));
  const negationDiffers = !sameWords(answerNegation, referenceNegation);
  const numberDiffers = !sameWords(answerNumbers, referenceNumbers);
  const unitDiffers = !sameWords(answerUnits, referenceUnits);
  const oneNegated = (answerNegation.length === 0) !== (referenceNegation.length === 0);
  const extraNegation = answerNegation.length !== referenceNegation.length;
  const oneNumbered = (answerNumbers.length === 0) !== (referenceNumbers.length === 0);
  const details: string[] = [];
  if (negationDiffers) details.push(difference("Negation differs", answerNegation, referenceNegation));
  if (numberDiffers) details.push(difference("Numbers differ", answerNumbers, referenceNumbers));
  if (unitDiffers) details.push(difference("Units differ", answerUnits, referenceUnits));
  if (!sameBase) {
    const extra = missingWords(answerBase, referenceBase);
    const missing = missingWords(referenceBase, answerBase);
    if (extra.length) details.push(`Extra answer words: ${extra.join(", ")}`);
    if (missing.length) details.push(`Missing reference words: ${missing.join(", ")}`);
    if (!extra.length && !missing.length) details.push(`Word order differs: answer [${answerBase.join(" ")}], reference [${referenceBase.join(" ")}]`);
  }
  const reason = details.join("; ") + ".";
  if (oneNegated || extraNegation) return { verdict: sameBase ? "contradicted" : "unsupported", reason };
  if (negationDiffers && !sameBase) return { verdict: "unsupported", reason };
  // A missing number alone is uncertainty, not a contradictory quantity.
  if (oneNumbered) return { verdict: "partial", reason };
  if (numberDiffers || unitDiffers) return { verdict: sameBase ? "contradicted" : "unsupported", reason };
  if (negationDiffers || !sameBase) return { verdict: "partial", reason };
  // Same lists in different positions (including negation/quantities) are not equivalent.
  if (!sameWords(answer, reference)) return { verdict: "partial", reason: difference("Important-word order differs", answer, reference) + "." };
  if (["it", "they", "this", "that"].includes(answer[0] ?? "")) return { verdict: "partial", reason: `The claim starts with "${answer[0]}", whose referent is unclear.` };
  return { verdict: "supported", reason: "Important words, order, numbers, units and negation match." };
}

export function checkAnswer(referenceText: string, answerText: string): Result[] {
  const references = splitClaims(referenceText);
  return splitClaims(answerText).map(claim => {
    if (isCourtesyOnly(claim.comparisonText)) return { claim: claim.text, verdict: "no claim", references: [], reason: "This part contains only a greeting or courtesy." };
    const words = importantWords(claim.comparisonText);
    const closest = findClosestReferences(words, references);
    if (!closest.length) return { claim: claim.text, verdict: "unsupported", references: [], reason: "No reference reaches 50% coverage of the claim's scoring words (numbers, recognized units and negation excluded)." };
    const decisions = closest.map(candidate => compareClaim(words, candidate.words));
    const first = decisions[0];
    if (!first) throw new Error("Expected a comparison for the closest reference.");
    const disagree = decisions.some(decision => decision.verdict !== first.verdict);
    return {
      claim: claim.text,
      verdict: disagree ? "partial" : first.verdict,
      references: closest.map(candidate => candidate.claim.text),
      reason: decisions.length === 1 ? first.reason : `${disagree ? "Equally close references give different verdicts." : "Equally close references give the same verdict."} ${decisions.map((decision, index) => `Reference ${index + 1}: ${decision.verdict}; ${decision.reason}`).join(" ")}`
    };
  });
}
