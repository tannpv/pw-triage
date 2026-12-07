import type { TestFailure } from "../report/types.js";
import type { FailureCategory } from "./categories.js";

export enum ClassificationSource {
  Rule = "rule",
  Llm = "llm",
  None = "none",
}

export interface Classification {
  category: FailureCategory;
  /** 0..1. Rules carry a fixed confidence; the LLM reports its own. */
  confidence: number;
  reason: string;
  source: ClassificationSource;
  ruleId?: string;
}

/**
 * Anything that can label one failure. The pipeline only knows this interface,
 * so a second LLM provider or a local model is a new class, not a branch.
 */
export interface FailureClassifier {
  classify(failure: TestFailure): Promise<Classification>;
}
