import { mkdir, mkdtemp, realpath, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { resolveInsideRoot } from "../src/mcp/safe-path.js";

describe("resolveInsideRoot", () => {
  let root: string;
  let outsideFile: string;

  beforeAll(async () => {
    const base = await realpath(await mkdtemp(path.join(tmpdir(), "pw-triage-")));
    root = path.join(base, "project");
    await mkdir(path.join(root, "reports"), { recursive: true });
    await writeFile(path.join(root, "reports", "run.json"), "{}");
    await writeFile(path.join(root, "..weird-name.json"), "{}");
    outsideFile = path.join(base, "secret.json");
    await writeFile(outsideFile, "{}");
    await symlink(outsideFile, path.join(root, "link.json"));
  });

  it("allows a file inside the root", async () => {
    await expect(resolveInsideRoot(root, "reports/run.json")).resolves.toBe(path.join(root, "reports", "run.json"));
  });

  it("allows a file whose name starts with two dots", async () => {
    await expect(resolveInsideRoot(root, "..weird-name.json")).resolves.toBe(path.join(root, "..weird-name.json"));
  });

  it("refuses ../ traversal", async () => {
    await expect(resolveInsideRoot(root, "../secret.json")).rejects.toThrow(/must be inside/);
  });

  it("refuses an absolute path outside the root", async () => {
    await expect(resolveInsideRoot(root, outsideFile)).rejects.toThrow(/must be inside/);
  });

  it("refuses a symlink inside the root that points outside", async () => {
    await expect(resolveInsideRoot(root, "link.json")).rejects.toThrow(/must be inside/);
  });

  it("refuses a missing file outside the root without saying it is missing", async () => {
    await expect(resolveInsideRoot(root, "../does-not-exist.json")).rejects.toThrow(/must be inside/);
  });

  it("reports a missing file inside the root clearly", async () => {
    await expect(resolveInsideRoot(root, "nope.json")).rejects.toThrow(/File not found/);
  });
});
