import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { resolveProjectRoot } from "./project.js";

const temps: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "aglx-design-"));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  while (temps.length) {
    rmSync(temps.pop()!, { recursive: true, force: true });
  }
});

describe("resolveProjectRoot", () => {
  it("uses explicit override when provided", () => {
    const root = tempDir();
    const nested = join(root, "a", "b");
    mkdirSync(nested, { recursive: true });
    expect(resolveProjectRoot(nested, root)).toBe(root);
  });

  it("walks up to the git root", () => {
    const root = tempDir();
    mkdirSync(join(root, ".git"));
    const nested = join(root, "packages", "web");
    mkdirSync(nested, { recursive: true });
    expect(resolveProjectRoot(nested)).toBe(root);
  });

  it("falls back to cwd when there is no git root", () => {
    const root = tempDir();
    const nested = join(root, "loose");
    mkdirSync(nested, { recursive: true });
    writeFileSync(join(nested, "note.txt"), "x");
    expect(resolveProjectRoot(nested)).toBe(nested);
  });
});
