# cleanwind

Clean imports and Tailwind CSS class names from the command line.

`cleanwind` removes duplicate import specifiers, merges imports from the same
module, sorts import groups, deduplicates Tailwind CSS classes, sorts utilities,
reports conflicting classes, cleans static class strings in common helper calls,
and can format changed files with Prettier.

## Installation

```sh
pnpm add -D cleanwind
```

## Usage

For a local project install, run cleanwind through your package manager:

```sh
npx cleanwind check
npx cleanwind fix
npx cleanwind fix --staged
npx cleanwind fix --format
```

Or with npm/pnpm/yarn/bun:

```sh
npm exec cleanwind check
pnpm cleanwind check
yarn cleanwind check
bunx cleanwind check
```

You can also add scripts to your project:

```json
{
  "scripts": {
    "cleanwind:check": "cleanwind check",
    "cleanwind:fix": "cleanwind fix",
    "cleanwind:staged": "cleanwind fix --staged"
  }
}
```

Then run:

```sh
npm run cleanwind:check
npm run cleanwind:fix
```

## CLI

When installed locally, use `npx cleanwind`, `npm exec cleanwind`, or a package
script. The bare `cleanwind` command is available inside package scripts or
after a global install.

```sh
npx cleanwind check
npx cleanwind check --cwd ./apps/web
npx cleanwind check --config ./cleanwind.config.ts
npx cleanwind check --write
npx cleanwind check --verbose
npx cleanwind check --format

npx cleanwind fix
npx cleanwind fix --staged
npx cleanwind fix --check
npx cleanwind fix --format
npx cleanwind fix --cwd ./apps/web --verbose
```

## Package

The published CLI bundles the cleanwind core engine, so installing `cleanwind`
does not require a separate core package.

## Configuration

```ts
export default {
  imports: true,
  tailwind: true,
  removeDuplicateImports: true,
  removeUnusedImports: false,
  removeDuplicateClasses: true,
  sortImports: true,
  importAliases: ["@/"],
  sortTailwindClasses: true,
  tailwindFunctions: ["clsx", "classnames", "cva", "cn", "twMerge"],
  detectConflicts: true,
  format: false
};
```

Use `removeUnusedImports: true` only when you want cleanwind to remove import
specifiers that appear unused. Use `format: "prettier"` or `--format` to format
output with Prettier after cleanup.

Use `importAliases` for project aliases such as `@/`, `~/`, or `~app/`. Use
`tailwindFunctions` to control which helper calls cleanwind scans for static
class strings.
