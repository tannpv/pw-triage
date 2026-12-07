import path from "node:path";
import { fileURLToPath } from "node:url";
import { AttemptStatus, TestOutcome, type Attempt, type TestFailure } from "../src/report/types.js";

export const SAMPLE_REPORT = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "sample-report.json");

/** A failure with sensible defaults; override only what the test is about. */
export function makeFailure(overrides: Partial<TestFailure> & { errors?: string[] } = {}): TestFailure {
  const { errors = ["Error: something broke"], ...rest } = overrides;
  const attempts: Attempt[] = errors.map((message, retry) => ({
    retry,
    status: AttemptStatus.Failed,
    durationMs: 100,
    errorMessage: message,
  }));
  return {
    id: "spec.ts:1:chromium:test",
    title: "test",
    file: "spec.ts",
    line: 1,
    project: "chromium",
    outcome: TestOutcome.Unexpected,
    attempts,
    ...rest,
  };
}
