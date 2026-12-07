import { readFile } from "node:fs/promises";
import type { JSONReport, JSONReportSuite, JSONReportTestResult } from "@playwright/test/reporter";
import {
  AttemptStatus,
  TestOutcome,
  type Attempt,
  type NormalizedReport,
  type TestCase,
  type TestFailure,
} from "./types.js";

const TITLE_SEPARATOR = " › ";
const ANSI_PATTERN = /\u001b\[[0-9;]*m/g;

export function stripAnsi(text: string): string {
  return text.replace(ANSI_PATTERN, "");
}

function toAttempt(result: JSONReportTestResult): Attempt {
  const error = result.error ?? result.errors[0];
  const message = error?.message;
  const stack = result.error?.stack;
  return {
    retry: result.retry,
    status: (result.status ?? AttemptStatus.Failed) as AttemptStatus,
    durationMs: result.duration,
    ...(message ? { errorMessage: stripAnsi(message) } : {}),
    ...(stack ? { errorStack: stripAnsi(stack) } : {}),
  };
}

function collectTests(suite: JSONReportSuite, parentTitles: string[], out: TestCase[]): void {
  // The file-level suite's title is the file path; leave it out of the readable title.
  const titles = suite.title && suite.title !== suite.file ? [...parentTitles, suite.title] : parentTitles;

  for (const spec of suite.specs) {
    const title = [...titles, spec.title].join(TITLE_SEPARATOR);
    for (const test of spec.tests) {
      out.push({
        id: `${spec.file}:${spec.line}:${test.projectName}:${title}`,
        title,
        file: spec.file,
        line: spec.line,
        project: test.projectName,
        outcome: test.status as TestOutcome,
        attempts: test.results.map(toAttempt),
      });
    }
  }
  for (const child of suite.suites ?? []) collectTests(child, titles, out);
}

export function isFailure(test: TestCase): test is TestFailure {
  return test.outcome === TestOutcome.Unexpected || test.outcome === TestOutcome.Flaky;
}

export function normalizeReport(report: JSONReport): NormalizedReport {
  const tests: TestCase[] = [];
  for (const suite of report.suites) collectTests(suite, [], tests);

  return {
    tests,
    failures: tests.filter(isFailure),
    stats: {
      expected: report.stats.expected,
      unexpected: report.stats.unexpected,
      flaky: report.stats.flaky,
      skipped: report.stats.skipped,
      durationMs: report.stats.duration,
    },
    globalErrors: report.errors.map((e) => stripAnsi(e.message ?? e.value ?? "Unknown error")),
  };
}

export async function loadReport(path: string): Promise<NormalizedReport> {
  const raw = await readFile(path, "utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`${path} is not valid JSON: ${(error as Error).message}`);
  }
  if (!isPlaywrightReport(parsed)) {
    throw new Error(`${path} does not look like a Playwright JSON report (run with --reporter=json).`);
  }
  return normalizeReport(parsed);
}

function isPlaywrightReport(value: unknown): value is JSONReport {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Partial<JSONReport>;
  return Array.isArray(v.suites) && typeof v.stats === "object" && Array.isArray(v.errors);
}
