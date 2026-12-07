import { AttemptStatus, TestOutcome, type TestFailure } from "../report/types.js";
import { FailureCategory } from "./categories.js";
import { ClassificationSource, type Classification } from "./classification.js";

/**
 * Deterministic first pass. Each rule is data: adding a pattern is one entry,
 * and every rule's id shows up in the output so a wrong verdict is traceable.
 */
export interface TriageRule {
  id: string;
  category: FailureCategory;
  confidence: number;
  reason: string;
  matches(failure: TestFailure): boolean;
}

function errorText(failure: TestFailure): string {
  return failure.attempts.map((a) => a.errorMessage ?? "").join("\n");
}

function anyErrorMatches(pattern: RegExp): (failure: TestFailure) => boolean {
  return (failure) => pattern.test(errorText(failure));
}

export const RULES: readonly TriageRule[] = [
  {
    id: "passed-on-retry",
    category: FailureCategory.Flaky,
    confidence: 0.95,
    reason: "Failed, then passed on retry.",
    matches: (f) => f.outcome === TestOutcome.Flaky,
  },
  {
    id: "browser-not-installed",
    category: FailureCategory.Environment,
    confidence: 0.98,
    reason: "Browser executable is missing; run `npx playwright install`.",
    matches: anyErrorMatches(/Executable doesn't exist|browserType\.launch:/),
  },
  {
    id: "network-unreachable",
    category: FailureCategory.Environment,
    confidence: 0.9,
    reason: "The app or a dependency was unreachable.",
    matches: anyErrorMatches(
      /ECONNREFUSED|ENOTFOUND|ECONNRESET|EAI_AGAIN|socket hang up|net::ERR_(CONNECTION|NAME_NOT_RESOLVED|INTERNET_DISCONNECTED)/,
    ),
  },
  {
    id: "strict-mode-violation",
    category: FailureCategory.TestBug,
    confidence: 0.9,
    reason: "Locator matched more than one element; the selector is ambiguous.",
    matches: anyErrorMatches(/strict mode violation/),
  },
  {
    id: "server-500",
    // Usually the app, but a broken seed or downstream service also returns 500.
    category: FailureCategory.ProductBug,
    confidence: 0.7,
    reason: "The server answered 500 Internal Server Error.",
    matches: anyErrorMatches(/\b500\b.*Internal Server Error|Internal Server Error.*\b500\b/),
  },
  {
    id: "timeout-every-attempt",
    // Could be a slow app, a missing element or a bad wait: a hint, not a verdict.
    category: FailureCategory.Flaky,
    confidence: 0.5,
    reason: "Timed out on every attempt.",
    matches: (f) => f.attempts.length > 0 && f.attempts.every((a) => a.status === AttemptStatus.TimedOut),
  },
];

/** The highest-confidence matching rule, or undefined when none matches. */
export function classifyByRules(
  failure: TestFailure,
  rules: readonly TriageRule[] = RULES,
): Classification | undefined {
  let best: TriageRule | undefined;
  for (const rule of rules) {
    if (rule.matches(failure) && (!best || rule.confidence > best.confidence)) best = rule;
  }
  if (!best) return undefined;
  return {
    category: best.category,
    confidence: best.confidence,
    reason: best.reason,
    source: ClassificationSource.Rule,
    ruleId: best.id,
  };
}
