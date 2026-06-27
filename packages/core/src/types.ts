/** User-facing configuration that controls which cleanwind cleaners run and which files they scan. */
export interface CleanwindConfig {
  /** Enable import cleanup. */
  imports: boolean;
  /** Enable Tailwind class cleanup. */
  tailwind: boolean;
  /** Merge duplicated import declarations and specifiers. */
  removeDuplicateImports: boolean;
  /** Remove repeated Tailwind classes within a class list. */
  removeDuplicateClasses: boolean;
  /** Sort import declarations and specifiers. */
  sortImports: boolean;
  /** Sort Tailwind classes using cleanwind's Tailwind-compatible order. */
  sortTailwindClasses: boolean;
  /** Report conflicting Tailwind utilities without fixing them. */
  detectConflicts: boolean;
  /** Glob patterns, relative to the working directory, that select source files. */
  include: string[];
  /** Glob patterns or path prefixes, relative to the working directory, that skip files. */
  exclude: string[];
}

/** A non-fixable Tailwind utility conflict detected in a source file. */
export interface Conflict {
  /** Absolute file path containing the conflict. */
  file: string;
  /** One-based source line for the class list. */
  line: number;
  /** Utilities that target the same Tailwind property group. */
  conflictingClasses: string[];
  /** Human-readable guidance for resolving the conflict. */
  suggestion: string;
}

/** A text replacement produced by project-level fix mode. */
export interface TextChange {
  /** Absolute file path for the changed file. */
  file: string;
  /** Original file contents. */
  before: string;
  /** Updated file contents. */
  after: string;
}

/** A check or fix diagnostic emitted by a cleaner. */
export interface CheckIssue {
  /** Absolute file path for the diagnostic. */
  file: string;
  /** One-based source line for the diagnostic. */
  line: number;
  /** Human-readable diagnostic message. */
  message: string;
  /** Cleaner area that produced the diagnostic. */
  kind: "imports" | "tailwind" | "conflict";
}

/** Result returned by project-level check mode. */
export interface CheckResult {
  /** True when no cleanup or conflicts were found. */
  ok: boolean;
  /** Diagnostics found while checking files. */
  issues: CheckIssue[];
  /** Tailwind conflicts found while checking files. */
  conflicts: Conflict[];
  /** Absolute file paths whose contents would change after cleanup. */
  changedFiles: string[];
}

/** Result returned by project-level fix mode. */
export interface FixResult extends CheckResult {
  /** Absolute file paths written to disk. Empty when write mode is disabled. */
  writtenFiles: string[];
  /** In-memory text changes produced by fix mode. */
  changes: TextChange[];
}

/** Input shared by individual cleaners. */
export interface CleanerContext {
  /** Absolute or caller-provided file path used in diagnostics. */
  filePath: string;
  /** Source text to inspect or rewrite. */
  source: string;
  /** Fully resolved cleanwind configuration. */
  config: CleanwindConfig;
}

/** Result returned by an individual cleaner's check method. */
export interface CleanerCheckResult {
  /** Diagnostics emitted by the cleaner. */
  issues: CheckIssue[];
  /** Optional conflicts emitted by the cleaner. */
  conflicts?: Conflict[];
  /** Optional normalized source text used to detect whether a file is dirty. */
  output?: string;
}

/** Result returned by an individual cleaner's fix method. */
export interface CleanerFixResult {
  /** Updated source text. */
  output: string;
  /** Diagnostics emitted by the cleaner. */
  issues: CheckIssue[];
  /** Optional conflicts emitted by the cleaner. */
  conflicts?: Conflict[];
}

/** Options accepted by project-level check and fix APIs. */
export interface RunOptions {
  /** Working directory. Defaults to process.cwd(). */
  cwd?: string;
  /** Config file path relative to cwd, or absolute. */
  configPath?: string;
  /** Write changed files to disk during fix mode. Defaults to true for fix. */
  write?: boolean;
  /** Caller-supplied mode hint used by CLI integrations. */
  check?: boolean;
  /** Enables more detailed integration output. */
  verbose?: boolean;
  /** Limit scanning to staged Git files. */
  staged?: boolean;
}

/** Default cleanwind configuration used when no config file is found. */
export const defaultConfig: CleanwindConfig = {
  imports: true,
  tailwind: true,
  removeDuplicateImports: true,
  removeDuplicateClasses: true,
  sortImports: true,
  sortTailwindClasses: true,
  detectConflicts: true,
  include: ["src/**/*.{js,jsx,ts,tsx}"],
  exclude: ["node_modules", ".next", "dist"]
};
