import type { ImportDeclaration, ImportSpecifier } from "@babel/types";
import * as t from "@babel/types";
import MagicString from "magic-string";
import { parseSource } from "./parse.js";
import { walkNode } from "./walk.js";
import type { CheckIssue, CleanerCheckResult, CleanerContext, CleanerFixResult } from "../types.js";

type ImportKind = "value" | "type";
type ImportGroup = "package" | "alias" | "relative";

interface ImportPart {
  imported: string;
  local: string;
  kind: ImportKind;
}

interface ImportRecord {
  source: string;
  defaultName?: string;
  namespaceName?: string;
  named: ImportPart[];
  sideEffect: boolean;
  group: ImportGroup;
}

interface ImportSpan {
  start: number;
  end: number;
}

/** Cleans ECMAScript import declarations using Babel AST parsing. */
export class ImportCleaner {
  /** Checks whether imports would change after cleanwind normalization. */
  static check(context: CleanerContext): CleanerCheckResult {
    const fixed = this.fix(context);
    const issues: CheckIssue[] = [];

    if (fixed.output !== context.source) {
      issues.push({
        file: context.filePath,
        line: 1,
        kind: "imports",
        message: "Imports are not tidy."
      });
    }

    return { output: fixed.output, issues };
  }

  /** Returns source text with unused, duplicated, and unordered imports normalized. */
  static fix(context: CleanerContext): CleanerFixResult {
    const ast = parseSource(context.source);
    const imports = ast.program.body.filter(t.isImportDeclaration);

    if (imports.length === 0) {
      return { output: context.source, issues: [] };
    }

    const usedIdentifiers = collectUsedIdentifiers(ast);
    const records = buildImportRecords(imports, usedIdentifiers, context.config.sortImports);
    const spans = imports.map((declaration) => spanForImport(context.source, declaration));
    const output = replaceImports(context.source, spans, renderImportBlock(records));

    return { output, issues: [] };
  }
}

function collectUsedIdentifiers(ast: t.File): Set<string> {
  const identifiers = new Set<string>();

  for (const statement of ast.program.body) {
    if (t.isImportDeclaration(statement)) {
      continue;
    }

    walkNode(statement, (node, parent) => {
      if (t.isIdentifier(node) && isIdentifierReference(parent, node)) {
        identifiers.add(node.name);
      }

      if (t.isJSXIdentifier(node) && isJSXIdentifierReference(parent, node)) {
        identifiers.add(node.name);
      }
    });
  }

  return identifiers;
}

function isIdentifierReference(parent: t.Node | undefined, node: t.Identifier): boolean {
  if (!parent) {
    return true;
  }

  if (t.isVariableDeclarator(parent) && parent.id === node) return false;
  if ((t.isFunctionDeclaration(parent) || t.isFunctionExpression(parent)) && parent.id === node)
    return false;
  if ((t.isClassDeclaration(parent) || t.isClassExpression(parent)) && parent.id === node)
    return false;
  if (t.isObjectProperty(parent) && parent.key === node && !parent.computed) return false;
  if (t.isObjectMethod(parent) && parent.key === node && !parent.computed) return false;
  if (t.isMemberExpression(parent) && parent.property === node && !parent.computed) return false;
  if (t.isLabeledStatement(parent) && parent.label === node) return false;
  if (t.isTSTypeAliasDeclaration(parent) && parent.id === node) return false;
  if (t.isTSInterfaceDeclaration(parent) && parent.id === node) return false;

  return true;
}

function isJSXIdentifierReference(parent: t.Node | undefined, node: t.JSXIdentifier): boolean {
  if (!parent) {
    return false;
  }

  if (t.isJSXAttribute(parent)) {
    return false;
  }

  return (
    (t.isJSXOpeningElement(parent) && parent.name === node) ||
    (t.isJSXClosingElement(parent) && parent.name === node) ||
    (t.isJSXMemberExpression(parent) && parent.object === node)
  );
}

function buildImportRecords(
  declarations: ImportDeclaration[],
  usedIdentifiers: Set<string>,
  sort: boolean
): ImportRecord[] {
  const records = new Map<string, ImportRecord>();
  const sideEffects: ImportRecord[] = [];

  for (const declaration of declarations) {
    const source = declaration.source.value;
    const sideEffect = declaration.specifiers.length === 0;

    if (sideEffect) {
      sideEffects.push({
        source,
        named: [],
        sideEffect: true,
        group: classifyImport(source)
      });
      continue;
    }

    const key = source;
    const record = records.get(key) ?? {
      source,
      named: [],
      sideEffect: false,
      group: classifyImport(source)
    };

    for (const specifier of declaration.specifiers) {
      const local = specifier.local.name;
      if (!usedIdentifiers.has(local)) {
        continue;
      }

      if (t.isImportDefaultSpecifier(specifier)) {
        record.defaultName ??= local;
      } else if (t.isImportNamespaceSpecifier(specifier)) {
        record.namespaceName ??= local;
      } else if (t.isImportSpecifier(specifier)) {
        const declarationKind = declaration.importKind === "type" ? "type" : "value";
        record.named.push(importPartFromSpecifier(specifier, declarationKind));
      }
    }

    if (record.defaultName || record.namespaceName || record.named.length > 0) {
      records.set(key, dedupeRecord(record));
    }
  }

  const merged = [...records.values(), ...sideEffects];
  return sort ? sortRecords(merged) : merged;
}

function importPartFromSpecifier(
  specifier: ImportSpecifier,
  declarationKind: ImportKind
): ImportPart {
  const imported = t.isIdentifier(specifier.imported)
    ? specifier.imported.name
    : specifier.imported.value;

  return {
    imported,
    local: specifier.local.name,
    kind: specifier.importKind === "type" ? "type" : declarationKind
  };
}

function dedupeRecord(record: ImportRecord): ImportRecord {
  const named = new Map<string, ImportPart>();

  for (const part of record.named) {
    named.set(`${part.kind}:${part.imported}:${part.local}`, part);
  }

  return {
    ...record,
    named: [...named.values()].sort((left, right) => left.imported.localeCompare(right.imported))
  };
}

function sortRecords(records: ImportRecord[]): ImportRecord[] {
  const groupRank: Record<ImportGroup, number> = {
    package: 0,
    alias: 1,
    relative: 2
  };

  return [...records].sort((left, right) => {
    const groupDelta = groupRank[left.group] - groupRank[right.group];
    if (groupDelta !== 0) {
      return groupDelta;
    }

    const sideEffectDelta = Number(left.sideEffect) - Number(right.sideEffect);
    if (sideEffectDelta !== 0) {
      return sideEffectDelta;
    }

    return left.source.localeCompare(right.source);
  });
}

function classifyImport(source: string): ImportGroup {
  if (source.startsWith("@/")) {
    return "alias";
  }

  if (source.startsWith(".")) {
    return "relative";
  }

  return "package";
}

function renderImportBlock(records: ImportRecord[]): string {
  const groups: ImportGroup[] = ["package", "alias", "relative"];
  const renderedGroups = groups
    .map((group) => records.filter((record) => record.group === group).map(renderImportRecord))
    .filter((group) => group.length > 0)
    .map((group) => group.join("\n"));

  return renderedGroups.length > 0 ? `${renderedGroups.join("\n\n")}\n\n` : "";
}

function renderImportRecord(record: ImportRecord): string {
  if (record.sideEffect) {
    return `import ${JSON.stringify(record.source)};`;
  }

  const parts: string[] = [];

  if (record.defaultName) {
    parts.push(record.defaultName);
  }

  if (record.namespaceName) {
    parts.push(`* as ${record.namespaceName}`);
  }

  if (record.named.length > 0) {
    parts.push(`{ ${record.named.map(renderNamedPart).join(", ")} }`);
  }

  return `import ${parts.join(", ")} from ${JSON.stringify(record.source)};`;
}

function renderNamedPart(part: ImportPart): string {
  const prefix = part.kind === "type" ? "type " : "";
  const names = part.imported === part.local ? part.imported : `${part.imported} as ${part.local}`;

  return `${prefix}${names}`;
}

function spanForImport(source: string, declaration: ImportDeclaration): ImportSpan {
  const start = declaration.start ?? 0;
  let end = declaration.end ?? start;

  while (end < source.length && (source[end] === "\r" || source[end] === "\n")) {
    end += 1;
  }

  return { start, end };
}

function replaceImports(source: string, spans: ImportSpan[], importBlock: string): string {
  const magic = new MagicString(source);
  const sortedSpans = [...spans].sort((left, right) => left.start - right.start);
  const firstStart = sortedSpans[0]?.start ?? 0;

  for (const span of sortedSpans) {
    magic.remove(span.start, span.end);
  }

  magic.appendLeft(firstStart, importBlock);

  return magic.toString().replace(/^\n+/u, "");
}
