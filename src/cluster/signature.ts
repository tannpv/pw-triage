import type { TestFailure } from "../report/types.js";

/**
 * Failures with the same root cause rarely have identical messages: ids,
 * timings and line numbers differ. The signature keeps the words and the
 * selectors and masks what varies, so ten failures from one broken endpoint
 * collapse into one cluster.
 */
const MASKS: ReadonlyArray<[RegExp, string]> = [
  [/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>"],
  [/https?:\/\/[^\s'"]+/g, "<url>"],
  [/(?:[A-Za-z]:)?(?:[\\/][\w.@-]+)+\.\w+(?::\d+(?::\d+)?)?/g, "<path>"],
  [/\b0x[0-9a-f]+\b/gi, "<hex>"],
  [/\b\d+(?:\.\d+)?(?:ms|s)?\b/g, "<n>"],
  [/\s+/g, " "],
];

const NO_ERROR_SIGNATURE = "<no error message>";

export function errorSignature(message: string | undefined): string {
  const firstLine = message?.split("\n").find((line) => line.trim() !== "");
  if (!firstLine) return NO_ERROR_SIGNATURE;
  return MASKS.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), firstLine).trim();
}

/** The last attempt's error is the one that decided the outcome. */
export function failureSignature(failure: TestFailure): string {
  const decisive = [...failure.attempts].reverse().find((a) => a.errorMessage);
  return errorSignature(decisive?.errorMessage);
}

export interface FailureCluster<T extends TestFailure = TestFailure> {
  signature: string;
  failures: T[];
}

/** Groups failures by signature, largest cluster first. */
export function clusterFailures<T extends TestFailure>(failures: readonly T[]): FailureCluster<T>[] {
  const bySignature = new Map<string, T[]>();
  for (const failure of failures) {
    const signature = failureSignature(failure);
    const group = bySignature.get(signature);
    if (group) group.push(failure);
    else bySignature.set(signature, [failure]);
  }
  return Array.from(bySignature, ([signature, group]) => ({ signature, failures: group })).sort(
    (a, b) => b.failures.length - a.failures.length,
  );
}
