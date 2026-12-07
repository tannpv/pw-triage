import { describe, expect, it } from "vitest";
import { clusterFailures, errorSignature } from "../src/cluster/signature.js";
import { makeFailure } from "./helpers.js";

describe("errorSignature", () => {
  it("masks what varies between runs and keeps the words", () => {
    expect(errorSignature("Timeout 5000ms exceeded waiting for user 3f2a1b4c-1111-2222-3333-444455556666")).toBe(
      "Timeout <n> exceeded waiting for user <uuid>",
    );
  });

  it("masks URLs and file paths", () => {
    expect(errorSignature("GET http://localhost:3000/api/users/42 failed at /app/tests/a.spec.ts:12:4")).toBe(
      "GET <url> failed at <path>",
    );
  });

  it("uses only the first non-empty line", () => {
    expect(errorSignature("\n  Error: boom\n    at frame")).toBe("Error: boom");
  });

  it("has a stable value for a missing message", () => {
    expect(errorSignature(undefined)).toBe(errorSignature(""));
  });
});

describe("clusterFailures", () => {
  it("groups failures that differ only in ids and puts the largest group first", () => {
    const clusters = clusterFailures([
      makeFailure({ id: "a", errors: ["Error: strict mode violation"] }),
      makeFailure({ id: "b", errors: ["500 Internal Server Error\nGET http://x/api/users/1"] }),
      makeFailure({ id: "c", errors: ["500 Internal Server Error\nGET http://x/api/users/2"] }),
    ]);

    expect(clusters.map((c) => c.failures.map((f) => f.id))).toEqual([["b", "c"], ["a"]]);
  });

  it("clusters on the last attempt's error", () => {
    const [cluster] = clusterFailures([makeFailure({ errors: ["first error", "final error"] })]);
    expect(cluster?.signature).toBe("final error");
  });
});
