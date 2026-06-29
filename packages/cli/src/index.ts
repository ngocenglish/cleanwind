#!/usr/bin/env node
import { Command } from "commander";
import { check, fix, type CheckResult, type FixResult, type RunOptions } from "@cleanwind/core";

interface CliOptions {
  cwd?: string;
  config?: string;
  write?: boolean;
  check?: boolean;
  verbose?: boolean;
  staged?: boolean;
}

const program = new Command();

program
  .name("cleanwind")
  .description("Clean imports and Tailwind CSS class names.")
  .version("0.1.2");

program
  .command("check")
  .description("Check files without writing changes.")
  .option("--cwd <path>", "Working directory")
  .option("--config <path>", "Path to cleanwind config")
  .option("--write", "Write fixes while running check")
  .option("--check", "Force check mode", true)
  .option("--verbose", "Print detailed diagnostics")
  .action(async (options: CliOptions) => {
    const runOptions = toRunOptions(options);

    if (options.write) {
      const result = await fix({ ...runOptions, write: true });
      printFixResult(result, options.verbose ?? false);
      process.exitCode = result.conflicts.length > 0 ? 1 : 0;
      return;
    }

    const result = await check(runOptions);
    printCheckResult(result, options.verbose ?? false);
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
  .action(async (options: CliOptions) => {
    const result = await fix({
      ...toRunOptions(options),
      write: options.check ? false : (options.write ?? true),
      staged: options.staged ?? false
    });

    printFixResult(result, options.verbose ?? false);
    process.exitCode = result.conflicts.length > 0 ? 1 : 0;
  });

await program.parseAsync();

function toRunOptions(options: CliOptions): RunOptions {
  const runOptions: RunOptions = {};

  if (options.cwd !== undefined) runOptions.cwd = options.cwd;
  if (options.config !== undefined) runOptions.configPath = options.config;
  if (options.write !== undefined) runOptions.write = options.write;
  if (options.check !== undefined) runOptions.check = options.check;
  if (options.verbose !== undefined) runOptions.verbose = options.verbose;
  if (options.staged !== undefined) runOptions.staged = options.staged;

  return runOptions;
}

function printCheckResult(result: CheckResult, verbose: boolean): void {
  if (result.ok) {
    console.log("cleanwind: all files are clean.");
    return;
  }

  console.log(`cleanwind: ${result.changedFiles.length} file(s) need cleanup.`);
  printDiagnostics(result, verbose);
}

function printFixResult(result: FixResult, verbose: boolean): void {
  const written = result.writtenFiles.length;
  const changed = result.changedFiles.length;
  const mode = written > 0 ? "fixed" : "would change";

  console.log(`cleanwind: ${mode} ${written > 0 ? written : changed} file(s).`);
  printDiagnostics(result, verbose);
}

function printDiagnostics(result: CheckResult, verbose: boolean): void {
  for (const conflict of result.conflicts) {
    console.error(
      `${conflict.file}:${conflict.line} ${conflict.suggestion} (${conflict.conflictingClasses.join(" ")})`
    );
  }

  if (!verbose) {
    return;
  }

  for (const issue of result.issues) {
    console.error(`${issue.file}:${issue.line} [${issue.kind}] ${issue.message}`);
  }
}
