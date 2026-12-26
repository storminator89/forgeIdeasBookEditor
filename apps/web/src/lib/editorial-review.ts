import type { JSONContent as Node } from "@tiptap/react";
import { changedRanges, textDifferences } from "./editorial-diff";
import { editorialFindings, type EditorialFinding } from "./editorial-rules";

type TextChange = {
  kind: "text";
  path: number[];
  source: string;
  from: number;
  to: number;
  replacement: string;
  rule?: Pick<EditorialFinding, "title" | "reason">;
};

type BlockChange = {
  kind: "block";
  index: number;
  current?: Node;
  earlier?: Node;
};

export type Change = TextChange | BlockChange;
export type Decision = { accepted: boolean; custom?: string };

export function suggestions(doc: Node): TextChange[] {
  const changes: TextChange[] = [];
  function visit(node: Node, path: number[]) {
    if (
      node.type === "codeBlock" ||
      node.marks?.some((m) => m.type === "code" || m.type === "link")
    )
      return;
    if (node.text) {
      for (const { from, to, replacement, title, reason } of editorialFindings(
        node.text,
      )) {
        changes.push({
          kind: "text",
          path,
          source: node.text,
          from,
          to,
          replacement,
          rule: { title, reason },
        });
      }
    }
    node.content?.forEach((child, i) => visit(child, [...path, i]));
  }
  visit(doc, []);
  return changes;
}

const signature = (node: Node) => JSON.stringify(node);

// Split identical structures into individual word changes. A different structure
// (e.g. a list, a new link or a split paragraph) stays an intact rich-text block.
export function compareDocuments(reference: Node, target: Node): Change[] {
  const earlier = reference.content ?? [];
  const current = target.content ?? [];
  const changes: Change[] = [];
  for (const range of changedRanges(
    earlier.map(signature),
    current.map(signature),
  )) {
    const count = Math.max(range.oldTo - range.oldFrom, range.to - range.from);
    for (let i = 0; i < count; i++) {
      const index = Math.min(range.from + i, range.to);
      const old =
        i + range.oldFrom < range.oldTo
          ? earlier[range.oldFrom + i]
          : undefined;
      const now = index < range.to ? current[index] : undefined;
      if (old && now) {
        if (signature(old) === signature(now)) continue;
        const { content: a = [], ...left } = old;
        const { content: b = [], ...right } = now;
        if (
          (old.type === "paragraph" || old.type === "heading") &&
          signature(left) === signature(right) &&
          a.length > 0 &&
          a.length === b.length &&
          a.every(
            (node, j) =>
              node.type === "text" &&
              b[j].type === "text" &&
              JSON.stringify(node.marks) === JSON.stringify(b[j].marks),
          )
        ) {
          a.forEach((node, j) => {
            const source = b[j].text ?? "";
            for (const change of textDifferences(node.text ?? "", source)) {
              changes.push({
                kind: "text",
                path: [index, j],
                source,
                ...change,
              });
            }
          });
          continue;
        }
      }
      changes.push({ kind: "block", index, current: now, earlier: old });
    }
  }
  return changes;
}

export function changeIndex(change: Change) {
  return change.kind === "block" ? change.index : change.path[0];
}

// Keep word separators when the author types over the entire input.
export function withSpacing(change: TextChange, value: string) {
  const before = change.source.slice(change.from, change.to);
  const pattern = change.replacement || before;
  if (!value.trim() || !pattern.trim()) return value;
  const leading = /^\s/.test(value) ? "" : (pattern.match(/^\s+/)?.[0] ?? "");
  const trailing = /\s$/.test(value) ? "" : (pattern.match(/\s+$/)?.[0] ?? "");
  return leading + value + trailing;
}

// Decisions refer to positions in the untouched document. Apply from the end so
// indices and UTF-16 offsets cannot shift under later replacements.
export function applyDecisions(
  original: Node,
  changes: Change[],
  choices: Map<number, Decision>,
): Node {
  const result = structuredClone(original);
  const blocks = result.content ?? [];
  for (let i = changes.length - 1; i >= 0; i--) {
    const choice = choices.get(i);
    if (!choice?.accepted) continue;
    const change = changes[i];
    if (change.kind === "block") {
      const { index, current, earlier } = change;
      if (current && signature(blocks[index]) !== signature(current))
        throw new Error("Changed block");
      blocks.splice(index, current ? 1 : 0, ...(earlier ? [earlier] : []));
      continue;
    }
    const { path, source, from, to, replacement } = change;
    const unchanged = path.reduce<Node | undefined>(
      (node, index) => node?.content?.[index],
      original,
    );
    if (unchanged?.text !== source) throw new Error("Changed text");
    const parent = path
      .slice(0, -1)
      .reduce<Node>((node, index) => node.content![index], result);
    const index = path[path.length - 1];
    const node = parent.content![index];
    if (!node.text) throw new Error("Changed text");
    const text =
      node.text.slice(0, from) +
      (choice.custom ?? replacement) +
      node.text.slice(to);
    if (text) node.text = text;
    else parent.content!.splice(index, 1);
  }
  return {
    ...result,
    content: blocks.length ? blocks : [{ type: "paragraph" }],
  };
}
