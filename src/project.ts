import { existsSync } from "node:fs";
import { isAbsolute, resolve, dirname } from "node:path";

/**
 * Bind a project canvas to a project root.
 * Override wins; else walk up to a directory containing `.git`; else cwd.
 */
export function resolveProjectRoot(
  cwd: string = process.cwd(),
  override?: string | null,
): string {
  if (override) {
    return resolve(isAbsolute(override) ? override : resolve(cwd, override));
  }

  let dir = resolve(cwd);
  for (;;) {
    if (existsSync(resolve(dir, ".git"))) {
      return dir;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      return resolve(cwd);
    }
    dir = parent;
  }
}
