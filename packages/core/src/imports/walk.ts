import * as t from "@babel/types";

type Enter = (node: t.Node, parent: t.Node | undefined) => void;

const visitorKeys = t.VISITOR_KEYS as Record<string, readonly string[]>;

export function walkNode(node: t.Node, enter: Enter, parent?: t.Node): void {
  enter(node, parent);

  const keys = visitorKeys[node.type] ?? [];
  const record = node as unknown as Record<string, unknown>;

  for (const key of keys) {
    const value = record[key];

    if (Array.isArray(value)) {
      for (const child of value) {
        if (isNode(child)) {
          walkNode(child, enter, node);
        }
      }
    } else if (isNode(value)) {
      walkNode(value, enter, node);
    }
  }
}

function isNode(value: unknown): value is t.Node {
  return typeof value === "object" && value !== null && "type" in value;
}
