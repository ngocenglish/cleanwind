import { promises as fs } from "node:fs";
import path from "node:path";
import { ImportCleaner } from "../imports/ImportCleaner.js";
import { TailwindCleaner } from "../tailwind/TailwindCleaner.js";
import { loadConfig } from "../config/loadConfig.js";
import type {
  CheckIssue,
  CheckResult,
  CleanerCheckResult,
  CleanerContext,
  CleanerFixResult,
  Conflict,
  FixResult,
  RunOptions,
  TextChange
} from "../types.js";
import { findProjectFiles } from "./files.js";

interface ProcessedFile {
  filePath: string;
  source: string;
  output: string;
  issues: CheckIssue[];
  conflicts: Conflict[];
}

type CleanerMode = "check" | "fix";
type Cleaner = {
  check(context: CleanerContext): CleanerCheckResult;
  fix(context: CleanerContext): CleanerFixResult;
};

/** Checks all configured project files without writing changes. */
export async function check(options: RunOptions = {}): Promise<CheckResult> {
  const files = await processProjectFiles(options, "check");
  const issues: CheckIssue[] = [];
  const conflicts: Conflict[] = [];
  const changedFiles: string[] = [];

  for (const file of files) {
    issues.push(...file.issues);
    conflicts.push(...file.conflicts);

    if (file.output !== file.source) {
      changedFiles.push(file.filePath);
    }
  }

  return {
    ok: issues.length === 0 && conflicts.length === 0 && changedFiles.length === 0,
    issues,
    conflicts,
    changedFiles
  };
}

/** Fixes all configured project files and writes changes by default. */
export async function fix(options: RunOptions = {}): Promise<FixResult> {
  const files = await processProjectFiles(options, "fix");
  const write = options.write ?? true;
  const changes: TextChange[] = [];
  const writtenFiles: string[] = [];
  const issues = files.flatMap((file) => file.issues);
  const conflicts = files.flatMap((file) => file.conflicts);

  for (const file of files) {
    if (file.output === file.source) {
      continue;
    }

    changes.push({ file: file.filePath, before: file.source, after: file.output });
    if (write) {
      await fs.writeFile(file.filePath, file.output, "utf8");
      writtenFiles.push(file.filePath);
    }
  }

  return {
    ok: issues.length === 0 && conflicts.length === 0 && changes.length === 0,
    issues,
    conflicts,
    changedFiles: changes.map((change) => change.file),
    writtenFiles,
    changes
  };
}

async function processProjectFiles(
  options: RunOptions,
  mode: CleanerMode
): Promise<ProcessedFile[]> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const config = await loadConfig(cwd, options.configPath);
  const files = await findProjectFiles(cwd, config, options.staged ?? false);
  const processed: ProcessedFile[] = [];

  for (const filePath of files) {
    const source = await fs.readFile(filePath, "utf8");
    let output = source;
    const issues: CheckIssue[] = [];
    const conflicts: Conflict[] = [];

    if (config.imports) {
      const result = runCleaner(ImportCleaner, mode, { filePath, source: output, config });
      issues.push(...result.issues);
      output = result.output ?? output;
    }

    if (config.tailwind) {
      const result = runCleaner(TailwindCleaner, mode, { filePath, source: output, config });
      issues.push(...result.issues);
      conflicts.push(...(result.conflicts ?? []));
      output = result.output ?? output;
    }

    processed.push({ filePath, source, output, issues, conflicts });
  }

  return processed;
}

function runCleaner(
  cleaner: Cleaner,
  mode: CleanerMode,
  context: CleanerContext
): CleanerCheckResult | CleanerFixResult {
  return mode === "check" ? cleaner.check(context) : cleaner.fix(context);
}
