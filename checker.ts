import { readFileSync } from "node:fs";
import { checkAnswer } from "./lib.ts";

function readTextFile(path: string, label: string): string {
  let text: string;
  try { text = readFileSync(path, "utf8"); }
  catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Cannot read ${label} file "${path}": ${detail}`);
  }
  if (!text.trim()) throw new Error(`The ${label} file "${path}" is empty.`);
  return text;
}

function main(): void {
  const args = process.argv.slice(2);
  const [referencePath, answerPath] = args;
  if (args.length !== 2 || !referencePath || !answerPath) throw new Error("Usage: node checker.ts reference.txt answer.txt");
  const results = checkAnswer(readTextFile(referencePath, "reference"), readTextFile(answerPath, "answer"));
  console.log("Wording support check (not a truth check)\n");
  for (const [index, result] of results.entries()) {
    console.log(`${index + 1}. ${JSON.stringify(result.claim.trim())}\n   Verdict: ${result.verdict}`);
    for (const [refIndex, reference] of result.references.entries()) console.log(`   Reference ${refIndex + 1}: ${JSON.stringify(reference.trim())}`);
    if (!result.references.length) console.log("   Reference: none");
    console.log(`   Reason: ${result.reason}\n`);
  }
}

try { main(); }
catch (error: unknown) {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
