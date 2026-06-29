# cleanwind

Clean imports and Tailwind CSS class names from the command line.

`cleanwind` removes duplicate import specifiers, merges imports from the same
module, sorts import groups, deduplicates Tailwind CSS classes, sorts utilities,
and reports conflicting classes.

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

## Package

The published CLI bundles the cleanwind core engine, so installing `cleanwind`
does not require a separate core package.
