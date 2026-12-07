import { describe, expect, it } from "vitest";
import { AttemptStatus, TestOutcome } from "../src/report/types.js";
import { FailureCategory } from "../src/triage/categories.js";
import { classifyByRules } from "../src/triage/rules.js";
import { makeFailure } from "./helpers.js";

describe("classifyByRules", () => {
  it.each([
    ["Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:3000", FailureCategory.Environment, "network-unreachable"],
    ["connect ECONNREFUSED 127.0.0.1:5432", FailureCategory.Environment, "network-unreachable"],
    ["browserType.launch: Executable doesn't exist at /ms-playwright/chromium", FailureCategory.Environment, "browser-not-installed"],
    ["Error: strict mode violation: getByText('Save') resolved to 3 elements", FailureCategory.TestBug, "strict-mode-violation"],
    ["apiRequestContext.get: 500 Internal Server Error", FailureCategory.ProductBug, "server-500"],
  ])("classifies %j", (message, category, ruleId) => {
    expect(classifyByRules(makeFailure({ errors: [message] }))).toMatchObject({ category, ruleId });
  });

  it("marks a test that passed on retry as flaky", () => {
    const failure = makeFailure({ outcome: TestOutcome.Flaky });
    expect(classifyByRules(failure)).toMatchObject({ category: FailureCategory.Flaky, ruleId: "passed-on-retry" });
  });

  it("picks the most confident rule when several match", () => {
    const failure = makeFailure({ outcome: TestOutcome.Flaky, errors: ["net::ERR_CONNECTION_REFUSED"] });
    expect(classifyByRules(failure)?.ruleId).toBe("passed-on-retry");
  });

  it("gives a timeout on every attempt only a low-confidence hint", () => {
    const failure = makeFailure({ errors: ["Test timeout of 30000ms exceeded.", "Test timeout of 30000ms exceeded."] });
    for (const attempt of failure.attempts) attempt.status = AttemptStatus.TimedOut;

    const verdict = classifyByRules(failure);
    expect(verdict?.ruleId).toBe("timeout-every-attempt");
    expect(verdict?.confidence).toBeLessThan(0.8);
  });

  it("returns undefined when nothing matches", () => {
    expect(classifyByRules(makeFailure({ errors: ["expect(received).toBe(expected)"] }))).toBeUndefined();
  });
});
