import type { JSXAttribute, StringLiteral, TemplateElement } from "@babel/types";
import * as t from "@babel/types";
import MagicString from "magic-string";
import { parseSource } from "../imports/parse.js";
import { walkNode } from "../imports/walk.js";
import type {
  CheckIssue,
  CleanerCheckResult,
  CleanerContext,
  CleanerFixResult,
  Conflict
} from "../types.js";
import { conflictKey, normalizeClassList, splitClasses } from "./classUtils.js";

interface ClassSegment {
  start: number;
  end: number;
  value: string;
  line: number;
}

/** Cleans Tailwind class strings found in JSX class and className attributes. */
export class TailwindCleaner {
  /** Checks whether Tailwind class strings would change and reports conflicts. */
  static check(context: CleanerContext): CleanerCheckResult {
    const fixed = this.fix(context);
    const issues: CheckIssue[] = [];

    if (fixed.output !== context.source) {
      issues.push({
        file: context.filePath,
        line: 1,
        kind: "tailwind",
        message: "Tailwind classes are not tidy."
      });
    }

    issues.push(...fixed.issues);
    return fixed.conflicts
      ? { output: fixed.output, issues, conflicts: fixed.conflicts }
      : { output: fixed.output, issues };
  }

  /** Returns source text with duplicated and unordered Tailwind classes normalized. */
  static fix(context: CleanerContext): CleanerFixResult {
    const ast = parseSource(context.source);
    const segments = collectClassSegments(ast);
    const magic = new MagicString(context.source);
    const conflicts: Conflict[] = [];

    for (const segment of segments) {
      const nextValue = normalizeClassList(segment.value, context.config.sortTailwindClasses);
      if (nextValue !== segment.value) {
        magic.overwrite(segment.start, segment.end, nextValue);
      }

      if (context.config.detectConflicts) {
        conflicts.push(
          ...detectConflicts(context.filePath, segment.line, splitClasses(segment.value))
        );
      }
    }

    return {
      output: magic.toString(),
      issues: conflicts.map((conflict) => ({
        file: conflict.file,
        line: conflict.line,
        kind: "conflict",
        message: conflict.suggestion
      })),
      conflicts
    };
  }
}

function collectClassSegments(ast: t.File): ClassSegment[] {
  const segments: ClassSegment[] = [];

  walkNode(ast, (node) => {
    if (t.isJSXAttribute(node)) {
      if (!isClassAttribute(node)) {
        return;
      }

      const value = node.value;
      if (t.isStringLiteral(value)) {
        segments.push(segmentFromStringLiteral(value));
      } else if (t.isJSXExpressionContainer(value) && t.isStringLiteral(value.expression)) {
        segments.push(segmentFromStringLiteral(value.expression));
      } else if (
        t.isJSXExpressionContainer(value) &&
        t.isTemplateLiteral(value.expression) &&
        value.expression.expressions.length === 0
      ) {
        const quasi = value.expression.quasis[0];
        if (quasi) {
          segments.push(segmentFromTemplateElement(quasi));
        }
      }
    }
  });

  return segments;
}

function isClassAttribute(node: JSXAttribute): boolean {
  return (
    t.isJSXIdentifier(node.name) && (node.name.name === "className" || node.name.name === "class")
  );
}

function segmentFromStringLiteral(node: StringLiteral): ClassSegment {
  const start = (node.start ?? 0) + 1;
  const end = (node.end ?? start) - 1;

  return {
    start,
    end,
    value: node.value,
    line: node.loc?.start.line ?? 1
  };
}

function segmentFromTemplateElement(node: TemplateElement): ClassSegment {
  const start = (node.start ?? 0) + 1;
  const end = (node.end ?? start) - 1;

  return {
    start,
    end,
    value: node.value.raw,
    line: node.loc?.start.line ?? 1
  };
}

function detectConflicts(file: string, line: number, classes: string[]): Conflict[] {
  const groups = new Map<string, string[]>();

  for (const className of classes) {
    const key = conflictKey(className);
    if (!key) {
      continue;
    }

    const group = groups.get(key) ?? [];
    group.push(className);
    groups.set(key, group);
  }

  return [...groups.values()].flatMap((group) => {
    const unique = [...new Set(group)];

    if (unique.length <= 1) {
      return [];
    }

    return {
      file,
      line,
      conflictingClasses: unique,
      suggestion: `Conflicting Tailwind utilities found: ${unique.join(", ")}. Choose the intended utility.`
    };
  });
}
