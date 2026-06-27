# cleanwind

`cleanwind` is a TypeScript-first CLI and core library for cleaning imports and Tailwind CSS class names in JavaScript and TypeScript projects.

The package is split into reusable core logic and a small CLI wrapper so the same engine can power future integrations such as a VS Code extension.

## Installation

```sh
pnpm add -D cleanwind
```

## Usage

```sh
pnpm cleanwind check
pnpm cleanwind fix
pnpm cleanwind fix --staged
```

## CLI

```sh
cleanwind check
cleanwind check --cwd ./apps/web
cleanwind check --config ./cleanwind.config.ts
cleanwind check --write
cleanwind check --verbose

cleanwind fix
cleanwind fix --staged
cleanwind fix --check
cleanwind fix --cwd ./apps/web --verbose
```

Options:

- `--cwd <path>` changes the working directory.
- `--config <path>` loads a specific config file.
- `--write` writes fixes when used with `check`.
- `--check` previews fixes when used with `fix`.
- `--verbose` prints detailed diagnostics.
- `--staged` limits `fix` to staged Git files.

## Configuration

Create `cleanwind.config.ts`:

```ts
export default {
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
```

## Import Cleaning

`cleanwind` removes unused import specifiers, merges duplicated imports from the same module, sorts specifiers, and groups import sources in this order:

1. packages
2. `@/` aliases
3. relative imports

Groups are separated by one blank line. Side-effect imports are preserved.

## Tailwind Cleaning

`cleanwind` removes duplicated classes and sorts utility classes in a Tailwind-style order:

```tsx
<div className="text-lg p-4 p-4 flex bg-red-500" />
```

becomes:

```tsx
<div className="flex p-4 text-lg bg-red-500" />
```

## Conflict Detection

Conflicting utilities are reported but not automatically fixed:

- `p-2 p-4`
- `text-sm text-lg`
- `bg-red-500 bg-blue-500`
- `flex block`
- `hidden flex`

The core API returns conflicts as:

```ts
interface Conflict {
  file: string;
  line: number;
  conflictingClasses: string[];
  suggestion: string;
}
```

## API

```ts
import { ImportCleaner, TailwindCleaner, check, fix } from "@cleanwind/core";

const importResult = ImportCleaner.check({
  filePath: "src/App.tsx",
  source,
  config
});

const tailwindResult = TailwindCleaner.fix({
  filePath: "src/App.tsx",
  source,
  config
});

const projectCheck = await check({ cwd: process.cwd() });
const projectFix = await fix({ cwd: process.cwd(), write: true });
```

Every cleaner exposes `check()` and `fix()`, and project-level orchestration is available through `check()` and `fix()`.

## Roadmap

- VS Code extension using `@cleanwind/core`
- richer Tailwind config awareness
- framework-specific class extraction
- SARIF and JSON output modes
- cache-aware project scanning

## Development

```sh
pnpm install
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```
