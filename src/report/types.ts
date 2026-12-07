/**
 * The normalized model every other module works on. Playwright's JSON report
 * is nested (suites → specs → tests → results); flattening it once here keeps
 * the rules, LLM and renderers independent of the reporter format, so another
 * test runner only needs a new normalizer.
 */

export enum TestOutcome {
  Expected = "expected",
  Unexpected = "unexpected",
  Flaky = "flaky",
  Skipped = "skipped",
}

export enum AttemptStatus {
  Passed = "passed",
  Failed = "failed",
  TimedOut = "timedOut",
  Skipped = "skipped",
  Interrupted = "interrupted",
}

export interface Attempt {
  retry: number;
  status: AttemptStatus;
  durationMs: number;
  /** First error message with ANSI colour codes removed. */
  errorMessage?: string;
  errorStack?: string;
}

export interface TestCase {
  /** Stable across runs: file, line, project and title path. */
  id: string;
  title: string;
  file: string;
  line: number;
  project: string;
  outcome: TestOutcome;
  attempts: Attempt[];
}

/** A test that did not end as expected: failed on every attempt, or passed only after retry. */
export type TestFailure = TestCase & { outcome: TestOutcome.Unexpected | TestOutcome.Flaky };

export interface RunStats {
  expected: number;
  unexpected: number;
  flaky: number;
  skipped: number;
  durationMs: number;
}

export interface NormalizedReport {
  tests: TestCase[];
  failures: TestFailure[];
  stats: RunStats;
  /** Errors outside any test, such as a failed globalSetup. */
  globalErrors: string[];
}
