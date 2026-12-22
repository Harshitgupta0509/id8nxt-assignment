import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { checkAnswer, importantWords, normalizeWord, splitClaims } from "./lib.ts";
import type { Verdict } from "./lib.ts";

type Case = { name: string; reference: string; answer: string; expected: Verdict[] };
const verdicts: readonly string[] = ["supported", "partial", "contradicted", "unsupported", "no claim"];

function isCase(value: unknown): value is Case {
  if (typeof value !== "object" || value === null) return false;
  return "name" in value && typeof value.name === "string" &&
    "reference" in value && typeof value.reference === "string" &&
    "answer" in value && typeof value.answer === "string" &&
    "expected" in value && Array.isArray(value.expected) &&
    value.expected.every((verdict: unknown) => typeof verdict === "string" && verdicts.includes(verdict));
}

function loadCases(filename: string): Case[] {
  const parsed: unknown = JSON.parse(readFileSync(new URL(filename, import.meta.url), "utf8"));
  if (!Array.isArray(parsed) || !parsed.every(isCase)) throw new Error(`${filename} must contain objects with name, reference, answer and expected verdicts.`);
  return parsed;
}

for (const filename of ["cases.json", "extra-cases.json"]) {
  const cases = loadCases(filename);
  if (!cases.length) test(`${filename}: waiting for your three cases`, { todo: "Add your cases; this empty file is not validation." }, () => {});
  for (const example of cases) {
    test(`${filename}: ${example.name}`, () => {
      const results = checkAnswer(example.reference, example.answer);
      const incorrectApprovals = results.filter((result, index) => result.verdict === "supported" && example.expected[index] !== "supported");
      assert.deepEqual(incorrectApprovals, [], `Incorrect approval in ${example.name}: ${JSON.stringify(results)}`);
      assert.deepEqual(results.map(result => result.verdict), example.expected, JSON.stringify(results, null, 2));
      const claims = splitClaims(example.answer);
      // Every non-whitespace character, including connectors and bullets, remains visible.
      assert.equal(claims.map(claim => claim.text).join("").replace(/\s/g, ""), example.answer.replace(/\s/g, ""));
      for (const result of results) for (const reference of result.references) assert.ok(example.reference.includes(reference));
    });
  }
}

test("conflicting ties show both evidence sentences and their differences", () => {
  const [result] = checkAnswer("The dough needs 20 minutes. The dough needs 30 minutes.", "The dough needs 20 minutes.");
  assert.equal(result?.references.length, 2);
  assert.match(result?.reason ?? "", /answer \[20\], reference \[30\]/);
});

test("splitter offsets preserve original text", () => {
  const answer = "Hello!\r\n- Admission is free and tours are free.\nA and B are free.";
  for (const claim of splitClaims(answer)) assert.equal(answer.slice(claim.start, claim.end), claim.text);
});

test("wrapped lines preserve original text and offsets without crossing blank lines", () => {
  const answer = "The cake does not\r\n  contain nuts.\r\n\r\nThe filling is cold\n\nthe icing is warm.";
  const claims = splitClaims(answer);
  assert.equal(claims.length, 3);
  assert.match(claims[0]?.text ?? "", /does not\r\n  contain nuts/);
  for (const claim of claims) assert.equal(answer.slice(claim.start, claim.end), claim.text);
  assert.equal(claims.map(claim => claim.text).join("").replace(/\s/g, ""), answer.replace(/\s/g, ""));
});

test("filler is removed before stemming while tense and quantity words stay", () => {
  assert.deepEqual(importantWords("does do did"), []);
  assert.deepEqual(importantWords("is are was were be been being"), ["is", "is", "was", "was", "be", "been", "being"]);
  assert.deepEqual(importantWords("a few"), ["a", "few"]);
  assert.deepEqual(importantWords("few"), ["few"]);
});

test("past-tense suffixes and irregular past forms remain unchanged", () => {
  const pastWords = ["returned", "carried", "walked", "went", "gone", "made", "took", "taken", "gave", "given"];
  assert.deepEqual(pastWords.map(normalizeWord), pastWords);
  assert.deepEqual(["items", "children", "bags"].map(normalizeWord), ["item", "child", "bag"]);
});

test("digit and bullet wrapping preserve text without joining unindented bullet continuations", () => {
  const wrapped = "- The dough needs\r\n  20 minutes.\r\n- The cake does not\r\n  contain nuts\r\nthe filling is cold.";
  const claims = splitClaims(wrapped);
  assert.equal(claims.length, 3);
  for (const claim of claims) assert.equal(wrapped.slice(claim.start, claim.end), claim.text);
  assert.equal(claims.map(claim => claim.text).join("").replace(/\s/g, ""), wrapped.replace(/\s/g, ""));
  assert.equal(splitClaims("- The dough needs\n20 minutes.").length, 2);
  assert.equal(splitClaims("- The dough needs.\n  20 minutes.").length, 2);
});

test("CLI: sample, missing arguments, missing file, empty file", () => {
  const directory = mkdtempSync(join(tmpdir(), "wording-checker-"));
  const cli = fileURLToPath(new URL("checker.ts", import.meta.url));
  const reference = join(directory, "reference.txt");
  const answer = join(directory, "answer.txt");
  try {
    writeFileSync(reference, "Admission is free.");
    writeFileSync(answer, "Admission is free.");
    const run = (args: string[]) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
    const success = run([reference, answer]);
    assert.equal(success.status, 0, success.stderr);
    assert.match(success.stdout, /Verdict: supported/);
    const missingArguments = run([]);
    assert.equal(missingArguments.status, 1);
    assert.match(missingArguments.stderr, /Usage:/);
    const missingFile = run([join(directory, "missing.txt"), answer]);
    assert.equal(missingFile.status, 1);
    assert.match(missingFile.stderr, /Cannot read reference file/);
    writeFileSync(answer, "\ufeff \r\n");
    const empty = run([reference, answer]);
    assert.equal(empty.status, 1);
    assert.match(empty.stderr, /answer file.*empty/);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
