# pw-triage

Your Playwright run has 14 red tests. Which ones are real bugs?

`pw-triage` reads a Playwright JSON report and, for every failed or flaky test:

- **classifies** it: product bug, flaky, environment/data, test bug, or unknown
- **groups** failures that share a root cause, so ten tests broken by one endpoint show up as one problem
- **checks the run itself**: a green run where every test was skipped proves nothing, and this flags it
- **explains** each verdict with the rule or the model's reasoning behind it

It runs as a **CLI** in CI and as an **MCP server**, so coding agents (Claude Code and others) can triage a run themselves.

## How it decides

```
failure ──► rules (free, deterministic) ──confident?──► verdict
                     │
                     └── not confident ──► Claude (structured output) ──► verdict
```

Rules settle the obvious cases (passed on retry, connection refused, strict-mode violation, browser not installed). Only the ambiguous rest goes to the model, so most runs cost nothing. Without `--llm`, nothing leaves your machine.

## Quick start

Not on npm yet. Install from source:

```bash
git clone https://github.com/tannpv/pw-triage.git
cd pw-triage && npm install && npm run build && npm link
```

Then, in your Playwright project:

```bash
npx playwright test --reporter=json > report.json
pw-triage report.json            # rules only
pw-triage report.json --llm      # rules + Claude for the unclear cases
```

Sample output (from `npm run demo`):

```markdown
## Playwright triage

Passed 1 · Failed 4 · Flaky 1 · Skipped 1

### By category

| Category | Count | Next step |
|---|---|---|
| Product bug | 2 | Reproduce locally and file a bug against the application. |
| Flaky | 1 | Quarantine or fix the wait condition; track the flake rate. |
| Environment / data | 1 | Fix the environment or fixtures; no code change in the app or test. |
| Test bug | 1 | Fix the test code. |

### Root-cause groups

**2×** `Error: apiRequestContext.get: <n> Internal Server Error`
...
```

### CLI options

| Option | Meaning |
|---|---|
| `--llm` | Ask Claude about failures the rules cannot settle |
| `--format markdown\|json` | Output format (default markdown) |
| `--output <file>` | Write to a file, e.g. for a PR comment step |
| `--fail-on <list>` | Categories that set exit code 1. Default `product-bug,unknown`; `none` never fails |

### Use as an MCP server

```bash
claude mcp add pw-triage -- pw-triage-mcp   # after npm link
```

Tools: `triage_report` (start here), `list_failures`, `explain_failure`, `group_failures`. Report paths are confined to the directory the server starts in (`PW_TRIAGE_ROOT` overrides it).

## Configuration

| Env var | Default | Meaning |
|---|---|---|
| `ANTHROPIC_API_KEY` | | Needed only with `--llm` (or sign in with `ant auth login`) |
| `PW_TRIAGE_MODEL` | `claude-opus-5-5` | Model for unclear cases |
| `PW_TRIAGE_EFFORT` | `low` | Model effort: `low` … `max` |
| `PW_TRIAGE_RULE_THRESHOLD` | `0.8` | Rule confidence that skips the model |
| `PW_TRIAGE_SKIP_RATIO_WARNING` | `0.5` | Warn when more than this share of tests was skipped |
| `PW_TRIAGE_MAX_ERROR_CHARS` | `4000` | Error text per attempt sent to the model (cuts are marked) |

## Evals

Classification quality is measured, not assumed. `evals/dataset.jsonl` holds hand-labelled failures.

```bash
npm run eval           # rules only, free, runs in CI
npm run eval -- --llm  # full pipeline, uses the API
```

Two gates:

- **Rule precision must be 100%.** A confident rule skips the model, so it must never be wrong.
- **Overall accuracy ≥ 80%** with `--llm`.

Current result (12 cases, `claude-opus-5-5` at `low` effort):

| Mode | Settled by rules | Rule precision | Overall accuracy |
|---|---|---|---|
| Rules only | 7/12 | 7/7 | 8/12 |
| Rules + Claude | 7/12 | 7/7 | 12/12 |

12 cases is a seed set, written by hand and easy on purpose. Expect the score to drop as harder real-world cases are added; that drop is the point.

Add every misclassified failure you meet to the dataset. That is how the tool gets better.

## Security

Test output (error messages, page text, logs) is untrusted: a page under test can contain text written to manipulate a model. The prompt marks it as data, the model can only answer in a fixed schema, and the tool has no write or network actions to misuse.

## Development

```bash
npm install
npm test           # unit tests
npm run typecheck
npm run demo       # triage the sample report
```

Project layout:

| Path | Role |
|---|---|
| `src/report/` | Playwright JSON → normalised failures (the only format-specific code) |
| `src/triage/categories.ts` | The categories: single source for rules, prompt, output and evals |
| `src/triage/rules.ts` | Deterministic rules, one entry per pattern |
| `src/triage/llm-classifier.ts` | Claude classifier behind the `FailureClassifier` interface |
| `src/cluster/` | Error signatures and root-cause groups |
| `src/cli.ts`, `src/mcp/server.ts` | The two front ends, both on `runTriage()` |

## Roadmap

- [ ] GitHub Action that posts the summary as a PR comment
- [ ] Flake rate per test across runs
- [ ] Read trace and screenshot attachments for unclear cases
- [ ] "Seen before" search over past failures and their fixes
- [ ] Token and cost report per run

## License

MIT
