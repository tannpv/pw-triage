import { describe, expect, it, vi } from "vitest";
import { loadConfig } from "../src/config.js";
import { loadReport } from "../src/report/normalize.js";
import { renderMarkdown } from "../src/render/markdown.js";
import { FailureCategory } from "../src/triage/categories.js";
import { ClassificationSource, type FailureClassifier } from "../src/triage/classification.js";
import { RunFindingKind, checkRun } from "../src/triage/run-checks.js";
import { classifyFailure, triageReport } from "../src/triage/triage.js";
import { SAMPLE_REPORT, makeFailure } from "./helpers.js";

const config = loadConfig({});

function fakeClassifier(category: FailureCategory): FailureClassifier {
  return {
    classify: vi.fn(async () => ({ category, confidence: 0.9, reason: "fake", source: ClassificationSource.Llm })),
  };
}

describe("classifyFailure", () => {
  it("keeps a confident rule verdict and never calls the LLM", async () => {
    const llm = fakeClassifier(FailureCategory.ProductBug);
    const verdict = await classifyFailure(makeFailure({ errors: ["net::ERR_CONNECTION_REFUSED"] }), { config, classifier: llm });

    expect(verdict.category).toBe(FailureCategory.Environment);
    expect(llm.classify).not.toHaveBeenCalled();
  });

  it("asks the LLM when the best rule is below the threshold", async () => {
    const llm = fakeClassifier(FailureCategory.Environment);
    const verdict = await classifyFailure(makeFailure({ errors: ["500 Internal Server Error"] }), { config, classifier: llm });

    expect(verdict).toMatchObject({ category: FailureCategory.Environment, source: ClassificationSource.Llm });
  });

  it("falls back to the weak rule verdict when no LLM is enabled", async () => {
    const verdict = await classifyFailure(makeFailure({ errors: ["500 Internal Server Error"] }), { config });
    expect(verdict).toMatchObject({ category: FailureCategory.ProductBug, ruleId: "server-500" });
  });

  it("returns unknown when no rule matches and no LLM is enabled", async () => {
    const verdict = await classifyFailure(makeFailure({ errors: ["expect(received).toBe(expected)"] }), { config });
    expect(verdict).toMatchObject({ category: FailureCategory.Unknown, source: ClassificationSource.None });
  });
});

describe("triageReport on the sample report", () => {
  it("classifies every failure and groups the two 500s together", async () => {
    const result = await triageReport(await loadReport(SAMPLE_REPORT), { config });

    expect(result.failures.map((f) => f.classification.category).sort()).toEqual(
      [
        FailureCategory.Environment,
        FailureCategory.Flaky,
        FailureCategory.ProductBug,
        FailureCategory.ProductBug,
        FailureCategory.TestBug,
      ].sort(),
    );
    expect(result.clusters[0]?.failures).toHaveLength(2);
  });

  it("renders a markdown summary", async () => {
    const markdown = renderMarkdown(await triageReport(await loadReport(SAMPLE_REPORT), { config }));

    expect(markdown).toContain("Passed 1 · Failed 4 · Flaky 1 · Skipped 1");
    expect(markdown).toContain("**2×**");
  });
});

describe("checkRun", () => {
  const base = { tests: [], failures: [], globalErrors: [] };

  it("flags a run where nothing ran", () => {
    const findings = checkRun({ ...base, stats: { expected: 0, unexpected: 0, flaky: 0, skipped: 12, durationMs: 0 } }, 0.5);
    expect(findings.map((f) => f.kind)).toEqual([RunFindingKind.NothingRan]);
  });

  it("warns when most tests were skipped", () => {
    const findings = checkRun({ ...base, stats: { expected: 2, unexpected: 0, flaky: 0, skipped: 8, durationMs: 0 } }, 0.5);
    expect(findings.map((f) => f.kind)).toEqual([RunFindingKind.MostlySkipped]);
  });

  it("reports errors outside any test", () => {
    const findings = checkRun(
      { ...base, globalErrors: ["globalSetup failed"], stats: { expected: 5, unexpected: 0, flaky: 0, skipped: 0, durationMs: 0 } },
      0.5,
    );
    expect(findings.map((f) => f.kind)).toEqual([RunFindingKind.GlobalError]);
  });
});
