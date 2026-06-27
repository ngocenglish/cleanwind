const displayClasses = new Set([
  "block",
  "inline-block",
  "inline",
  "flex",
  "inline-flex",
  "grid",
  "inline-grid",
  "contents",
  "hidden"
]);
const positionClasses = new Set(["static", "fixed", "absolute", "relative", "sticky"]);

interface ClassifiedClass {
  variant: string;
  utility: string;
  rank: number;
}

export function normalizeClassList(value: string, sortClasses: boolean): string {
  const unique = [...new Set(splitClasses(value))];
  const classes = sortClasses ? unique.sort(compareTailwindClasses) : unique;
  return classes.join(" ");
}

export function splitClasses(value: string): string[] {
  return value
    .split(/\s+/u)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function compareTailwindClasses(left: string, right: string): number {
  const leftClass = classifyClass(left);
  const rightClass = classifyClass(right);
  const variantDelta = leftClass.variant.localeCompare(rightClass.variant);

  if (variantDelta !== 0) {
    return variantDelta;
  }

  const rankDelta = leftClass.rank - rightClass.rank;
  if (rankDelta !== 0) {
    return rankDelta;
  }

  return leftClass.utility.localeCompare(rightClass.utility);
}

export function conflictKey(className: string): string | undefined {
  const classified = classifyClass(className);
  const utility = stripImportant(classified.utility);
  const variantPrefix = classified.variant ? `${classified.variant}:` : "";

  if (displayClasses.has(utility)) {
    return `${variantPrefix}display`;
  }

  if (positionClasses.has(utility)) {
    return `${variantPrefix}position`;
  }

  const spacing = spacingConflictKey(utility);
  if (spacing) {
    return `${variantPrefix}${spacing}`;
  }

  if (/^text-(xs|sm|base|lg|xl|[2-9]xl)$/u.test(utility)) {
    return `${variantPrefix}font-size`;
  }

  if (utility.startsWith("bg-")) {
    return `${variantPrefix}background-color`;
  }

  return undefined;
}

function spacingConflictKey(utility: string): string | undefined {
  const match = /^(?<property>[mp])(?<axis>x|y|t|r|b|l)?-/u.exec(utility);
  if (!match?.groups) {
    return undefined;
  }

  const property = match.groups.property;
  const axis = match.groups.axis ?? "all";
  return `${property}-${axis}`;
}

function classifyClass(className: string): ClassifiedClass {
  const parts = splitVariant(className);
  const utility = parts.utility;

  return {
    variant: parts.variant,
    utility,
    rank: rankUtility(stripImportant(utility))
  };
}

function splitVariant(className: string): { variant: string; utility: string } {
  let bracketDepth = 0;

  for (let index = className.length - 1; index >= 0; index -= 1) {
    const char = className[index];
    if (char === "]") {
      bracketDepth += 1;
    } else if (char === "[") {
      bracketDepth -= 1;
    } else if (char === ":" && bracketDepth === 0) {
      return {
        variant: className.slice(0, index),
        utility: className.slice(index + 1)
      };
    }
  }

  return { variant: "", utility: className };
}

function stripImportant(utility: string): string {
  return utility.startsWith("!") ? utility.slice(1) : utility;
}

function rankUtility(utility: string): number {
  if (utility.startsWith("container")) return 0;
  if (positionClasses.has(utility) || utility.startsWith("inset-")) return 10;
  if (displayClasses.has(utility)) return 20;
  if (utility.startsWith("float-") || utility.startsWith("clear-")) return 30;
  if (
    utility.startsWith("flex-") ||
    utility.startsWith("basis-") ||
    utility.startsWith("grow") ||
    utility.startsWith("shrink")
  )
    return 40;
  if (
    utility.startsWith("grid-") ||
    utility.startsWith("col-") ||
    utility.startsWith("row-") ||
    utility.startsWith("gap-")
  )
    return 50;
  if (/^-?[mp][trblxy]?-/u.test(utility)) return 60;
  if (/^(w|h|min-w|min-h|max-w|max-h)-/u.test(utility)) return 70;
  if (
    utility.startsWith("font-") ||
    utility.startsWith("text-") ||
    utility.startsWith("leading-") ||
    utility.startsWith("tracking-")
  )
    return 80;
  if (utility.startsWith("bg-")) return 90;
  if (utility.startsWith("border") || utility.startsWith("rounded")) return 100;
  if (utility.startsWith("shadow") || utility.startsWith("opacity-")) return 110;
  if (
    utility.startsWith("transition") ||
    utility.startsWith("duration-") ||
    utility.startsWith("ease-")
  )
    return 120;
  if (utility.startsWith("animate-")) return 130;
  return 1000;
}
