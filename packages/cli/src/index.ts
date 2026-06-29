#!/usr/bin/env node
import path from "node:path";
import { Command } from "commander";
import { check, fix, type CheckResult, type FixResult, type RunOptions } from "@cleanwind/core";

interface CliOptions {
  cwd?: string;
  config?: string;
  write?: boolean;
  check?: boolean;
  verbose?: boolean;
  staged?: boolean;
  format?: boolean;
}

const defaultListLimit = 12;
const tree = {
  branch: "├─",
  last: "└─",
  pipe: "│",
  tee: "│  ├",
  elbow: "│  └",
  spacer: "│    ",
  step: "*",
  primary: "◆",
  secondary: "●"
};
const program = new Command();

program
  .name("cleanwind")
  .description("Clean imports and Tailwind CSS class names.")
  .version("0.3.2");

program
  .command("check")
  .description("Check files without writing changes.")
  .option("--cwd <path>", "Working directory")
  .option("--config <path>", "Path to cleanwind config")
  .option("--write", "Write fixes while running check")
  .option("--check", "Force check mode", true)
  .option("--verbose", "Print detailed diagnostics")
  .option("--format", "Format output with Prettier after cleanup")
  .action(async (options: CliOptions) => {
    const runOptions = toRunOptions(options);

    if (options.write) {
      const result = await runWithProgress("Fixing project", () =>
        fix({ ...runOptions, write: true })
      );
      printFixResult(result, options.verbose ?? false, runOptions.cwd ?? process.cwd());
      process.exitCode = result.conflicts.length > 0 ? 1 : 0;
      return;
    }

    const result = await runWithProgress("Checking project", () => check(runOptions));
    printCheckResult(result, options.verbose ?? false, runOptions.cwd ?? process.cwd());
    process.exitCode = result.ok ? 0 : 1;
  });

program
  .command("fix")
  .description("Fix files in place.")
  .option("--cwd <path>", "Working directory")
  .option("--config <path>", "Path to cleanwind config")
  .option("--write", "Write fixes", true)
  .option("--check", "Preview fixes without writing")
  .option("--verbose", "Print detailed diagnostics")
  .option("--staged", "Only fix staged files")
  .option("--format", "Format output with Prettier after cleanup")
  .action(async (options: CliOptions) => {
    const result = await runWithProgress(options.check ? "Previewing cleanup" : "Fixing project", () =>
      fix({
        ...toRunOptions(options),
        write: options.check ? false : (options.write ?? true),
        staged: options.staged ?? false
      })
    );

    printFixResult(result, options.verbose ?? false, options.cwd ?? process.cwd());
    process.exitCode = result.conflicts.length > 0 ? 1 : 0;
  });

function toRunOptions(options: CliOptions): RunOptions {
  const runOptions: RunOptions = {};

  if (options.cwd !== undefined) runOptions.cwd = options.cwd;
  if (options.config !== undefined) runOptions.configPath = options.config;
  if (options.write !== undefined) runOptions.write = options.write;
  if (options.check !== undefined) runOptions.check = options.check;
  if (options.verbose !== undefined) runOptions.verbose = options.verbose;
  if (options.staged !== undefined) runOptions.staged = options.staged;
  if (options.format !== undefined) runOptions.format = options.format;

  return runOptions;
}

async function runWithProgress<T>(label: string, task: () => Promise<T>): Promise<T> {
  if (!shouldRenderProgress()) {
    return task();
  }

  let progress = 0;
  const timer = setInterval(() => {
    progress = nextProgress(progress);
    renderProgress(label, progress);
  }, 90);

  renderProgress(label, progress);

  try {
    const result = await task();
    progress = 100;
    renderProgress(label, progress);
    await wait(120);
    return result;
  } finally {
    clearInterval(timer);
    clearProgress();
  }
}

function nextProgress(progress: number): number {
  if (progress < 55) {
    return progress + 7;
  }

  if (progress < 85) {
    return progress + 3;
  }

  return Math.min(progress + 1, 95);
}

function renderProgress(label: string, progress: number): void {
  const width = 24;
  const filled = Math.round((progress / 100) * width);
  const bar = `${"█".repeat(filled)}${"░".repeat(width - filled)}`;
  process.stdout.write(
    `\r${color.cyan("cleanwind")} ${label} ${color.green(bar)} ${String(progress).padStart(3, " ")}%`
  );
}

function clearProgress(): void {
  process.stdout.write("\r\u001B[2K");
}

function shouldRenderProgress(): boolean {
  return process.stdout.isTTY === true && process.env.CI === undefined;
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function printCheckResult(result: CheckResult, verbose: boolean, cwd: string): void {
  if (result.ok) {
    printHeader("check");
    printStep("Loaded config", "done");
    printStep("Checked project", "done");
    printStep("Built report", "done");
    printSpacer();
    console.log(`${color.green(tree.primary)} ${color.bold("All files are clean")}`);
    return;
  }

  printHeader("check");
  printStep("Loaded config", "done");
  printStep("Checked project", "done");
  printStep("Built report", "done");
  printSpacer();
  printMetrics(
    result.changedFiles.length,
    result.changedFiles.length === 1 ? "file needs cleanup" : "files need cleanup",
    result.conflicts.length
  );
  printFileList("Files", result.changedFiles, cwd, verbose);
  printDiagnostics(result, verbose, cwd);
  printNextStep(result);
}

function printFixResult(result: FixResult, verbose: boolean, cwd: string): void {
  const written = result.writtenFiles.length;
  const changed = result.changedFiles.length;
  const mode = written > 0 ? "fixed" : "would change";

  printHeader("fix");
  printStep("Loaded config", "done");
  printStep(written > 0 ? "Applied cleanup" : "Previewed cleanup", "done");
  printStep("Built report", "done");
  printSpacer();
  printMetrics(
    written > 0 ? written : changed,
    mode === "fixed" ? (written === 1 ? "file fixed" : "files fixed") : (changed === 1 ? "file would change" : "files would change"),
    result.conflicts.length
  );
  printFileList(written > 0 ? "Written" : "Would change", written > 0 ? result.writtenFiles : result.changedFiles, cwd, verbose);
  printDiagnostics(result, verbose, cwd);
  printNextStep(result);
}

function printHeader(command: "check" | "fix"): void {
  console.log(`${color.cyan("cleanwind")} ${color.bold(command)}`);
  console.log(tree.pipe);
}

function printStep(label: string, status: string): void {
  console.log(`${tree.branch} ${color.green(tree.step)} ${label} - ${color.bold(status)}`);
}

function printSpacer(): void {
  console.log(tree.pipe);
}

function printMetrics(fileCount: number, fileLabel: string, conflictCount: number): void {
  console.log(`${color.green(tree.primary)} ${color.bold(`${fileCount} ${fileLabel}`)}`);

  if (conflictCount > 0) {
    console.log(
      `${color.yellow(tree.secondary)} ${color.bold(`${conflictCount} conflict${conflictCount === 1 ? "" : "s"}`)} need review`
    );
    return;
  }

  console.log(`${color.green(tree.secondary)} ${color.bold("0 conflicts")} found`);
}

function printFileList(title: string, files: string[], cwd: string, verbose: boolean): void {
  if (files.length === 0) {
    return;
  }

  const shown = verbose ? files : files.slice(0, defaultListLimit);
  printSpacer();
  console.log(`${tree.branch} ${color.bold(title)}`);
  for (const [index, file] of shown.entries()) {
    const prefix = index === shown.length - 1 && (verbose || files.length === shown.length) ? tree.elbow : tree.tee;
    console.log(`${prefix} ${formatPath(file, cwd)}`);
  }

  if (!verbose && files.length > shown.length) {
    console.log(
      `${tree.elbow} ${color.dim(`${files.length - shown.length} more. Run with --verbose to show all.`)}`
    );
  }
}

function printDiagnostics(result: CheckResult, verbose: boolean, cwd: string): void {
  printConflicts(result, verbose, cwd);
  printIssues(result, verbose, cwd);
}

function printConflicts(result: CheckResult, verbose: boolean, cwd: string): void {
  if (result.conflicts.length === 0) {
    return;
  }

  const conflicts = verbose ? result.conflicts : result.conflicts.slice(0, defaultListLimit);
  const groups = groupConflictsByFile(conflicts, cwd);

  printSpacer();
  console.log(`${tree.branch} ${color.bold("Conflicts")}`);
  for (const [groupIndex, group] of groups.entries()) {
    const isLastGroup =
      groupIndex === groups.length - 1 && (verbose || result.conflicts.length === conflicts.length);
    console.log(`${isLastGroup ? tree.elbow : tree.tee} ${color.cyan(group.file)}`);

    for (const [conflictIndex, conflict] of group.conflicts.entries()) {
      const isLastConflict = conflictIndex === group.conflicts.length - 1;
      console.log(
        `${tree.spacer}${isLastConflict ? "└" : "├"} L${conflict.line} ${conflict.conflictingClasses.join(" + ")}`
      );
    }
  }

  if (!verbose && result.conflicts.length > conflicts.length) {
    console.log(
      `${tree.elbow} ${color.dim(`${result.conflicts.length - conflicts.length} more conflict(s). Run with --verbose to show all.`)}`
    );
  }
}

function printIssues(result: CheckResult, verbose: boolean, cwd: string): void {
  if (!verbose) {
    return;
  }

  const issues = result.issues.filter((issue) => issue.kind !== "conflict");
  if (issues.length === 0) {
    return;
  }

  printSpacer();
  console.log(`${tree.branch} ${color.bold("Diagnostics")}`);
  for (const [index, issue] of issues.entries()) {
    const prefix = index === issues.length - 1 ? tree.elbow : tree.tee;
    console.log(
      `${prefix} ${color.cyan(formatPath(issue.file, cwd))}:${issue.line} ${color.dim(`[${issue.kind}]`)} ${issue.message}`
    );
  }
}

function printNextStep(result: CheckResult): void {
  if (result.conflicts.length > 0) {
    printSpacer();
    console.log(`${tree.last} ${color.bold("Next:")} Resolve conflicts, then run ${color.cyan("npx cleanwind fix --format")}`);
    return;
  }

  if (result.changedFiles.length > 0) {
    printSpacer();
    console.log(`${tree.last} ${color.bold("Next:")} Apply cleanup with ${color.cyan("npx cleanwind fix --format")}`);
  }
}

function formatPath(file: string, cwd: string): string {
  const relative = path.relative(path.resolve(cwd), file);
  return (relative && !relative.startsWith("..") ? relative : file).replaceAll("\\", "/");
}

function groupConflictsByFile(
  conflicts: CheckResult["conflicts"],
  cwd: string
): Array<{ file: string; conflicts: CheckResult["conflicts"] }> {
  const groups: Array<{ file: string; conflicts: CheckResult["conflicts"] }> = [];

  for (const conflict of conflicts) {
    const file = formatPath(conflict.file, cwd);
    const current = groups.at(-1);

    if (current?.file === file) {
      current.conflicts.push(conflict);
    } else {
      groups.push({ file, conflicts: [conflict] });
    }
  }

  return groups;
}

function supportsColor(): boolean {
  return process.env.NO_COLOR === undefined && process.stdout.isTTY === true;
}

function paint(code: string, value: string): string {
  return supportsColor() ? `\u001B[${code}m${value}\u001B[0m` : value;
}

const color = {
  bold: (value: string) => paint("1", value),
  cyan: (value: string) => paint("36", value),
  dim: (value: string) => paint("2", value),
  green: (value: string) => paint("32", value),
  yellow: (value: string) => paint("33", value)
};

await program.parseAsync();
