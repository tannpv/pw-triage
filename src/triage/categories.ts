/**
 * The failure categories. This file is the single source of truth: the rules,
 * the LLM output schema, the markdown renderer and the evals all read from it,
 * so adding a category is one entry here.
 */
export enum FailureCategory {
  ProductBug = "product-bug",
  Flaky = "flaky",
  Environment = "environment",
  TestBug = "test-bug",
  Unknown = "unknown",
}

export interface CategoryInfo {
  label: string;
  /** Used in the LLM prompt, so it must say how to tell this category apart. */
  definition: string;
  nextStep: string;
}

export const CATEGORY_INFO: Record<FailureCategory, CategoryInfo> = {
  [FailureCategory.ProductBug]: {
    label: "Product bug",
    definition:
      "The application behaved wrongly: wrong text, wrong state, server error, missing element that should exist. Fails the same way on every retry.",
    nextStep: "Reproduce locally and file a bug against the application.",
  },
  [FailureCategory.Flaky]: {
    label: "Flaky",
    definition:
      "Fails intermittently: passed on retry, or fails on timing (race, animation, slow load) rather than on wrong behaviour.",
    nextStep: "Quarantine or fix the wait condition; track the flake rate.",
  },
  [FailureCategory.Environment]: {
    label: "Environment / data",
    definition:
      "Infrastructure or data outside the code under test: network refused, DNS, server down, missing browser, missing or stale seed data, expired credentials.",
    nextStep: "Fix the environment or fixtures; no code change in the app or test.",
  },
  [FailureCategory.TestBug]: {
    label: "Test bug",
    definition:
      "The test itself is wrong: ambiguous or outdated selector, strict-mode violation, wrong expectation after an intended UI change, leaked state between tests.",
    nextStep: "Fix the test code.",
  },
  [FailureCategory.Unknown]: {
    label: "Unknown",
    definition: "Not enough evidence to decide.",
    nextStep: "Open the trace and decide by hand; add the case to the eval set.",
  },
};

export const ALL_CATEGORIES = Object.values(FailureCategory);

/** Categories that should block a merge by default: someone must act on them. */
export const BLOCKING_CATEGORIES: readonly FailureCategory[] = [
  FailureCategory.ProductBug,
  FailureCategory.Unknown,
];

export function parseCategory(value: string): FailureCategory {
  const match = ALL_CATEGORIES.find((c) => c === value);
  if (!match) throw new Error(`Unknown category "${value}". Valid: ${ALL_CATEGORIES.join(", ")}`);
  return match;
}
