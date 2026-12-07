import { loadConfig, type TriageConfig } from "../config.js";
import { loadReport } from "../report/normalize.js";
import { ClaudeClassifier } from "./llm-classifier.js";
import { triageReport, type TriageResult } from "./triage.js";

export interface RunTriageOptions {
  useLlm: boolean;
  config?: TriageConfig;
}

/** The one entry point the CLI and the MCP server share: load, classify, group. */
export async function runTriage(reportPath: string, options: RunTriageOptions): Promise<TriageResult> {
  const config = options.config ?? loadConfig();
  const report = await loadReport(reportPath);
  return triageReport(report, {
    config,
    ...(options.useLlm ? { classifier: new ClaudeClassifier(config) } : {}),
  });
}
