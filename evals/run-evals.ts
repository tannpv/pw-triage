/**
 * Measures classification quality against hand-labelled failures.
 *
 *   npm run eval            rules only: free, runs in CI
 *   npm run eval -- --llm   rules + Claude: costs API calls, run before changing prompts or models
 *
 * Two numbers matter and are gated separately:
 * - rule precision: a confident rule verdict skips the LLM, so it must be right.
 * - overall accuracy: what a user sees after the full pipeline.
 */
import Anthropic from "@anthropic-ai/sdk";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadConfig } from "../src/config.js";
import { AttemptStatus, TestOutcome, type TestFailure } from "../src/report/types.js";
import { ALL_CATEGORIES, parseCategory } from "../src/triage/categories.js";
import { ClassificationSource } from "../src/triage/classification.js";
import { ClaudeClassifier } from "../src/triage/llm-classifier.js";
import { classifyFailure } from "../src/triage/triage.js";

const MIN_RULE_PRECISION = 1;
const MIN_LLM_ACCURACY = 0.8;
const DATASET = path.join(path.dirname(fileURLToPath(import.meta.url)), "dataset.jsonl");

interface EvalCase {
  id: string;
  expected: string;
  outcome: TestOutcome.Unexpected | TestOutcome.Flaky;
  title: string;
  /** One entry per attempt; an empty string is an attempt that passed. */
  errors: string[];
}

function toFailure(c: EvalCase): TestFailure {
  return {
    id: c.id,
    title: c.title,
    file: "eval.spec.ts",
    line: 1,
    project: "chromium",
    outcome: c.outcome,
    attempts: c.errors.map((message, retry) =>
      message
        ? { retry, status: AttemptStatus.Failed, durationMs: 1000, errorMessage: message }
        : { retry, status: AttemptStatus.Passed, durationMs: 1000 },
    ),
  };
}

async function loadCases(): Promise<EvalCase[]> {
  const raw = await readFile(DATASET, "utf8");
  return raw
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as EvalCase);
}

function ratio(hits: number, total: number): string {
  return total === 0 ? "n/a" : `${hits}/${total} (${Math.round((hits / total) * 100)}%)`;
}

async function main(): Promise<number> {
  const { values } = parseArgs({ options: { llm: { type: "boolean", default: false } } });
  const config = loadConfig();
  const classifier = values.llm ? new ClaudeClassifier(config) : undefined;
  const cases = await loadCases();

  const rows = await Promise.all(
    cases.map(async (c) => {
      const expected = parseCategory(c.expected);
      const verdict = await classifyFailure(toFailure(c), { config, ...(classifier ? { classifier } : {}) });
      return { id: c.id, expected, verdict, correct: verdict.category === expected };
    }),
  );

  const confidentRules = rows.filter(
    (r) => r.verdict.source === ClassificationSource.Rule && r.verdict.confidence >= config.ruleConfidenceThreshold,
  );
  const rulePrecision = confidentRules.filter((r) => r.correct).length / Math.max(1, confidentRules.length);
  const accuracy = rows.filter((r) => r.correct).length / rows.length;

  console.log(`Mode: ${values.llm ? `rules + ${config.model}` : "rules only"}  ·  cases: ${rows.length}\n`);
  console.log("Per category (correct / expected):");
  for (const category of ALL_CATEGORIES) {
    const ofCategory = rows.filter((r) => r.expected === category);
    if (ofCategory.length > 0) console.log(`  ${category.padEnd(12)} ${ratio(ofCategory.filter((r) => r.correct).length, ofCategory.length)}`);
  }
  console.log(`\nRule coverage:    ${ratio(confidentRules.length, rows.length)} settled without the LLM`);
  console.log(`Rule precision:   ${ratio(confidentRules.filter((r) => r.correct).length, confidentRules.length)}`);
  console.log(`Overall accuracy: ${ratio(rows.filter((r) => r.correct).length, rows.length)}`);

  const misses = rows.filter((r) => !r.correct);
  if (misses.length > 0) {
    console.log("\nMisses:");
    for (const m of misses) {
      console.log(`  ${m.id}: expected ${m.expected}, got ${m.verdict.category} via ${m.verdict.ruleId ?? m.verdict.source} — ${m.verdict.reason}`);
    }
  }

  const failures: string[] = [];
  if (rulePrecision < MIN_RULE_PRECISION) failures.push(`rule precision below ${MIN_RULE_PRECISION}`);
  if (values.llm && accuracy < MIN_LLM_ACCURACY) failures.push(`accuracy below ${MIN_LLM_ACCURACY}`);
  if (failures.length > 0) {
    console.error(`\nFAIL: ${failures.join("; ")}`);
    return 1;
  }
  console.log("\nPASS");
  return 0;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(`eval: ${error instanceof Error ? error.message : String(error)}`);
    if (error instanceof Anthropic.CredentialsError) {
      console.error("Sign in with `ant auth login`, or set ANTHROPIC_API_KEY, then run again.");
    } else if (error instanceof Anthropic.AuthenticationError) {
      console.error("The API rejected the key. Check ANTHROPIC_API_KEY holds the full key with no spaces or newline.");
    }
    process.exit(2);
  },
);
