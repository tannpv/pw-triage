/**
 * Runtime configuration. Every tunable lives here with one default and one
 * env override, so the CLI, MCP server and evals cannot drift apart.
 */

export const DEFAULT_MODEL = "claude-opus-5-5";

/** Classification is a short, bounded task: low effort keeps it fast and cheap. */
export const DEFAULT_EFFORT = "low" as const;
export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/**
 * A rule verdict at or above this confidence is final. Below it, the failure
 * goes to the LLM (when enabled), so cheap rules handle the obvious cases.
 */
export const DEFAULT_RULE_CONFIDENCE_THRESHOLD = 0.8;

/** Warn when more than this share of tests was skipped: a green run that tested little. */
export const DEFAULT_SKIP_RATIO_WARNING = 0.5;

/**
 * Error text per attempt sent to the LLM. Long stacks add cost but rarely add
 * signal; the cut is always marked in the prompt, never silent.
 */
export const DEFAULT_MAX_ERROR_CHARS = 4000;

export interface TriageConfig {
  model: string;
  effort: Effort;
  ruleConfidenceThreshold: number;
  skipRatioWarning: number;
  maxErrorChars: number;
}

const ENV = {
  model: "PW_TRIAGE_MODEL",
  effort: "PW_TRIAGE_EFFORT",
  ruleConfidenceThreshold: "PW_TRIAGE_RULE_THRESHOLD",
  skipRatioWarning: "PW_TRIAGE_SKIP_RATIO_WARNING",
  maxErrorChars: "PW_TRIAGE_MAX_ERROR_CHARS",
} as const;

const EFFORTS: readonly Effort[] = ["low", "medium", "high", "xhigh", "max"];

function readNumber(env: NodeJS.ProcessEnv, key: string, fallback: number): number {
  const raw = env[key];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`${key} must be a number, got "${raw}"`);
  return value;
}

function readEffort(env: NodeJS.ProcessEnv): Effort {
  const raw = env[ENV.effort];
  if (raw === undefined || raw === "") return DEFAULT_EFFORT;
  if (!EFFORTS.includes(raw as Effort)) {
    throw new Error(`${ENV.effort} must be one of ${EFFORTS.join(", ")}, got "${raw}"`);
  }
  return raw as Effort;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): TriageConfig {
  return {
    model: env[ENV.model] || DEFAULT_MODEL,
    effort: readEffort(env),
    ruleConfidenceThreshold: readNumber(env, ENV.ruleConfidenceThreshold, DEFAULT_RULE_CONFIDENCE_THRESHOLD),
    skipRatioWarning: readNumber(env, ENV.skipRatioWarning, DEFAULT_SKIP_RATIO_WARNING),
    maxErrorChars: readNumber(env, ENV.maxErrorChars, DEFAULT_MAX_ERROR_CHARS),
  };
}
