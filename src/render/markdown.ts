import { ALL_CATEGORIES, CATEGORY_INFO } from "../triage/categories.js";
import { Severity } from "../triage/run-checks.js";
import type { TriagedFailure, TriageResult } from "../triage/triage.js";

const SEVERITY_ICON: Record<Severity, string> = {
  [Severity.Error]: "🔴",
  [Severity.Warning]: "🟡",
};

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function renderFailureLine(f: TriagedFailure): string {
  const c = f.classification;
  const via = c.ruleId ? `rule \`${c.ruleId}\`` : c.source;
  return `- \`${f.file}:${f.line}\` **${f.title}** (${f.project}): ${CATEGORY_INFO[c.category].label}, ${percent(c.confidence)} via ${via}. ${c.reason}`;
}

export function renderMarkdown(result: TriageResult): string {
  const { stats } = result;
  const lines: string[] = [
    "## Playwright triage",
    "",
    `Passed ${stats.expected} · Failed ${stats.unexpected} · Flaky ${stats.flaky} · Skipped ${stats.skipped}`,
    "",
  ];

  if (result.runFindings.length > 0) {
    lines.push("### Run checks", "");
    for (const finding of result.runFindings) lines.push(`- ${SEVERITY_ICON[finding.severity]} ${finding.message}`);
    lines.push("");
  }

  if (result.failures.length === 0) {
    lines.push("No failures to triage.");
    return lines.join("\n");
  }

  lines.push("### By category", "", "| Category | Count | Next step |", "|---|---|---|");
  for (const category of ALL_CATEGORIES) {
    const count = result.failures.filter((f) => f.classification.category === category).length;
    if (count > 0) lines.push(`| ${CATEGORY_INFO[category].label} | ${count} | ${CATEGORY_INFO[category].nextStep} |`);
  }
  lines.push("");

  lines.push("### Root-cause groups", "");
  for (const cluster of result.clusters) {
    lines.push(`**${cluster.failures.length}×** \`${cluster.signature}\``, "");
    for (const failure of cluster.failures) lines.push(renderFailureLine(failure));
    lines.push("");
  }
  return lines.join("\n");
}
