#!/usr/bin/env node
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { renderMarkdown } from "../render/markdown.js";
import { runTriage } from "../triage/run.js";
import type { TriagedFailure } from "../triage/triage.js";

const SERVER_NAME = "pw-triage";
const SERVER_VERSION = "0.1.0";

/**
 * Report paths come from the model, so they are untrusted. Reads are confined
 * to the directory the server was started in (override with PW_TRIAGE_ROOT).
 */
const ROOT = path.resolve(process.env.PW_TRIAGE_ROOT ?? process.cwd());

function resolveReportPath(requested: string): string {
  const resolved = path.resolve(ROOT, requested);
  const relative = path.relative(ROOT, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`Report path must be inside ${ROOT}`);
  }
  return resolved;
}

const reportArgs = {
  reportPath: z.string().describe("Path to a Playwright JSON report, relative to the project root."),
  useLlm: z.boolean().optional().describe("Ask Claude about failures the rules cannot settle. Default false."),
};

function text(value: string) {
  return { content: [{ type: "text" as const, text: value }] };
}

function errorText(error: unknown) {
  return { ...text(error instanceof Error ? error.message : String(error)), isError: true };
}

/** Compact view for listings: enough to choose what to open next, cheap in tokens. */
function summarize(f: TriagedFailure) {
  return {
    id: f.id,
    title: f.title,
    location: `${f.file}:${f.line}`,
    project: f.project,
    category: f.classification.category,
    confidence: f.classification.confidence,
  };
}

const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });

server.registerTool(
  "triage_report",
  {
    description:
      "Summarise a Playwright run: counts, run-level warnings (nothing ran, mostly skipped), failures by category and root-cause groups. Start here.",
    inputSchema: reportArgs,
  },
  async ({ reportPath, useLlm }) => {
    try {
      return text(renderMarkdown(await runTriage(resolveReportPath(reportPath), { useLlm: useLlm ?? false })));
    } catch (error) {
      return errorText(error);
    }
  },
);

server.registerTool(
  "list_failures",
  {
    description: "List failed and flaky tests with id, location and category. Use an id with explain_failure.",
    inputSchema: reportArgs,
  },
  async ({ reportPath, useLlm }) => {
    try {
      const result = await runTriage(resolveReportPath(reportPath), { useLlm: useLlm ?? false });
      return text(JSON.stringify(result.failures.map(summarize), null, 2));
    } catch (error) {
      return errorText(error);
    }
  },
);

server.registerTool(
  "explain_failure",
  {
    description: "Full detail for one failure: every attempt with status, duration and error, plus the classification and its reason.",
    inputSchema: { ...reportArgs, failureId: z.string().describe("A failure id from list_failures.") },
  },
  async ({ reportPath, useLlm, failureId }) => {
    try {
      const result = await runTriage(resolveReportPath(reportPath), { useLlm: useLlm ?? false });
      const failure = result.failures.find((f) => f.id === failureId);
      if (!failure) return errorText(new Error(`No failure with id "${failureId}". Call list_failures for valid ids.`));
      return text(JSON.stringify(failure, null, 2));
    } catch (error) {
      return errorText(error);
    }
  },
);

server.registerTool(
  "group_failures",
  {
    description: "Group failures that share a root cause (same normalised error). Fix the largest group first.",
    inputSchema: reportArgs,
  },
  async ({ reportPath, useLlm }) => {
    try {
      const result = await runTriage(resolveReportPath(reportPath), { useLlm: useLlm ?? false });
      const groups = result.clusters.map((c) => ({ signature: c.signature, failures: c.failures.map(summarize) }));
      return text(JSON.stringify(groups, null, 2));
    } catch (error) {
      return errorText(error);
    }
  },
);

await server.connect(new StdioServerTransport());
