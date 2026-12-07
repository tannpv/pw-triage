#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { renderMarkdown } from "./render/markdown.js";
import { BLOCKING_CATEGORIES, parseCategory, type FailureCategory } from "./triage/categories.js";
import { runTriage } from "./triage/run.js";
import type { TriageResult } from "./triage/triage.js";

enum OutputFormat {
  Markdown = "markdown",
  Json = "json",
}

const EXIT_OK = 0;
const EXIT_BLOCKING_FAILURES = 1;
const EXIT_USAGE = 2;

const USAGE = `Usage: pw-triage <report.json> [options]

Options:
  --llm                 Ask Claude about failures the rules cannot settle
  --format <fmt>        markdown (default) | json
  --output <file>       Write to a file instead of stdout
  --fail-on <list>      Comma-separated categories that set exit code 1
                        (default: ${BLOCKING_CATEGORIES.join(",")}; "none" to never fail)
  -h, --help            Show this help

Create the report with: npx playwright test --reporter=json > report.json`;

function parseFailOn(value: string | undefined): FailureCategory[] {
  if (value === undefined) return [...BLOCKING_CATEGORIES];
  if (value === "none") return [];
  return value.split(",").map((v) => parseCategory(v.trim()));
}

function parseFormat(value: string | undefined): OutputFormat {
  const format = Object.values(OutputFormat).find((f) => f === (value ?? OutputFormat.Markdown));
  if (!format) throw new Error(`--format must be one of ${Object.values(OutputFormat).join(", ")}`);
  return format;
}

function render(result: TriageResult, format: OutputFormat): string {
  return format === OutputFormat.Json ? JSON.stringify(result, null, 2) : renderMarkdown(result);
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      llm: { type: "boolean", default: false },
      format: { type: "string" },
      output: { type: "string" },
      "fail-on": { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  const reportPath = positionals[0];
  if (values.help || !reportPath) {
    console.log(USAGE);
    return values.help ? EXIT_OK : EXIT_USAGE;
  }

  const format = parseFormat(values.format);
  const failOn = parseFailOn(values["fail-on"]);
  const result = await runTriage(reportPath, { useLlm: values.llm });
  const output = render(result, format);

  if (values.output) await writeFile(values.output, output);
  else console.log(output);

  const blocking = result.failures.some((f) => failOn.includes(f.classification.category));
  return blocking ? EXIT_BLOCKING_FAILURES : EXIT_OK;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(`pw-triage: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(EXIT_USAGE);
  },
);
