import { execFileSync } from "node:child_process";
import path from "node:path";
import fg from "fast-glob";
import type { CleanwindConfig } from "../types.js";

const sourceExtensions = new Set([".js", ".jsx", ".ts", ".tsx"]);

/** Resolves the source files that cleanwind should inspect for a project run. */
export async function findProjectFiles(
  cwd: string,
  config: CleanwindConfig,
  staged: boolean
): Promise<string[]> {
  if (staged) {
    return findStagedFiles(cwd, config);
  }

  const files = await fg(config.include, {
    cwd,
    absolute: true,
    dot: true,
    ignore: config.exclude
  });

  return files.map((file) => path.normalize(file));
}

function findStagedFiles(cwd: string, config: CleanwindConfig): string[] {
  const output = execFileSync("git", ["diff", "--name-only", "--cached", "--diff-filter=ACMR"], {
    cwd,
    encoding: "utf8"
  });

  return output
    .split(/\r?\n/u)
    .map((file) => file.trim())
    .filter(Boolean)
    .filter((file) => sourceExtensions.has(path.extname(file)))
    .filter(
      (file) =>
        !config.exclude.some((excluded) => file === excluded || file.startsWith(`${excluded}/`))
    )
    .map((file) => path.resolve(cwd, file));
}
