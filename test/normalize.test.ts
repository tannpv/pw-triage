import { describe, expect, it } from "vitest";
import { loadReport, stripAnsi } from "../src/report/normalize.js";
import { AttemptStatus, TestOutcome } from "../src/report/types.js";
import { SAMPLE_REPORT } from "./helpers.js";

describe("loadReport", () => {
  it("flattens nested suites and keeps only failed or flaky tests as failures", async () => {
    const report = await loadReport(SAMPLE_REPORT);

    expect(report.tests).toHaveLength(7);
    expect(report.failures).toHaveLength(5);
    expect(report.stats).toMatchObject({ expected: 1, unexpected: 4, flaky: 1, skipped: 1 });
  });

  it("builds a readable title without the file-level suite", async () => {
    const report = await loadReport(SAMPLE_REPORT);
    const checkout = report.failures.find((f) => f.outcome === TestOutcome.Flaky);

    expect(checkout?.title).toBe("shop › checkout completes");
    expect(checkout?.id).toBe("shop.spec.ts:14:chromium:shop › checkout completes");
  });

  it("keeps every attempt and strips ANSI colour codes", async () => {
    const report = await loadReport(SAMPLE_REPORT);
    const checkout = report.failures.find((f) => f.outcome === TestOutcome.Flaky);

    expect(checkout?.attempts.map((a) => a.status)).toEqual([AttemptStatus.TimedOut, AttemptStatus.Passed]);
    expect(checkout?.attempts[0]?.errorMessage).toBe("Test timeout of 30000ms exceeded.");
  });

  it("rejects JSON that is not a Playwright report", async () => {
    await expect(loadReport(new URL("../package.json", import.meta.url).pathname)).rejects.toThrow(
      /does not look like a Playwright JSON report/,
    );
  });
});

describe("stripAnsi", () => {
  it("removes colour codes and leaves text", () => {
    expect(stripAnsi("\u001b[31mred\u001b[39m plain")).toBe("red plain");
  });
});
