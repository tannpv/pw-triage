import type { NormalizedReport } from "../report/types.js";

/**
 * Problems with the run as a whole. A report can be green and still prove
 * nothing: every test skipped, or globalSetup failed before anything ran.
 */
export enum RunFindingKind {
  NothingRan = "nothing-ran",
  MostlySkipped = "mostly-skipped",
  GlobalError = "global-error",
}

export enum Severity {
  Error = "error",
  Warning = "warning",
}

export interface RunFinding {
  kind: RunFindingKind;
  severity: Severity;
  message: string;
}

export function checkRun(report: NormalizedReport, skipRatioWarning: number): RunFinding[] {
  const findings: RunFinding[] = [];
  const { expected, unexpected, flaky, skipped } = report.stats;
  const ran = expected + unexpected + flaky;
  const total = ran + skipped;

  if (ran === 0) {
    findings.push({
      kind: RunFindingKind.NothingRan,
      severity: Severity.Error,
      message: `No test ran (${skipped} skipped). A green result here proves nothing.`,
    });
  } else if (total > 0 && skipped / total > skipRatioWarning) {
    const percent = Math.round((skipped / total) * 100);
    findings.push({
      kind: RunFindingKind.MostlySkipped,
      severity: Severity.Warning,
      message: `${skipped} of ${total} tests (${percent}%) were skipped. Check that skips are intended.`,
    });
  }

  for (const error of report.globalErrors) {
    findings.push({
      kind: RunFindingKind.GlobalError,
      severity: Severity.Error,
      message: `Error outside any test: ${error.split("\n")[0]}`,
    });
  }
  return findings;
}
