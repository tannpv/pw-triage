import { realpath } from "node:fs/promises";
import path from "node:path";

function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/**
 * Resolves a model-supplied path and refuses anything outside `root`.
 *
 * Checked twice: first on the path as written, before touching the disk, so
 * the answer never reveals whether a file outside the root exists; then after
 * realpath, so a symlink inside the root that points outside is refused too.
 */
export async function resolveInsideRoot(root: string, requested: string): Promise<string> {
  const realRoot = await realpath(root);
  const outsideError = new Error(`Path must be inside ${realRoot}`);

  const target = path.resolve(realRoot, requested);
  if (!isInside(realRoot, target)) throw outsideError;

  let realTarget: string;
  try {
    realTarget = await realpath(target);
  } catch {
    throw new Error(`File not found: ${requested}`);
  }
  if (!isInside(realRoot, realTarget)) throw outsideError;
  return realTarget;
}
