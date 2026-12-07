import { clusterFailures, type FailureCluster } from "../cluster/signature.js";
import type { TriageConfig } from "../config.js";
import type { NormalizedReport, TestFailure } from "../report/types.js";
import { FailureCategory } from "./categories.js";
import { ClassificationSource, type Classification, type FailureClassifier } from "./classification.js";
import { classifyByRules } from "./rules.js";
import { checkRun, type RunFinding } from "./run-checks.js";

export interface TriagedFailure extends TestFailure {
  classification: Classification;
}

export interface TriageResult {
  stats: NormalizedReport["stats"];
  runFindings: RunFinding[];
  failures: TriagedFailure[];
  clusters: FailureCluster<TriagedFailure>[];
}

export interface TriageOptions {
  config: TriageConfig;
  /** Consulted only when no rule reaches the confidence threshold. */
  classifier?: FailureClassifier;
}

const UNCLASSIFIED: Classification = {
  category: FailureCategory.Unknown,
  confidence: 0,
  reason: "No rule matched and no LLM classifier was enabled.",
  source: ClassificationSource.None,
};

/**
 * Rules first, LLM only for what rules cannot settle. Most failures in a
 * typical run are flakes or environment errors that a pattern catches for
 * free; the model is paid only for the ambiguous rest.
 */
export async function classifyFailure(failure: TestFailure, options: TriageOptions): Promise<Classification> {
  const byRule = classifyByRules(failure);
  if (byRule && byRule.confidence >= options.config.ruleConfidenceThreshold) return byRule;
  if (options.classifier) return options.classifier.classify(failure);
  return byRule ?? UNCLASSIFIED;
}

export async function triageReport(report: NormalizedReport, options: TriageOptions): Promise<TriageResult> {
  const failures = await Promise.all(
    report.failures.map(async (failure) => ({
      ...failure,
      classification: await classifyFailure(failure, options),
    })),
  );
  return {
    stats: report.stats,
    runFindings: checkRun(report, options.config.skipRatioWarning),
    failures,
    clusters: clusterFailures(failures),
  };
}
