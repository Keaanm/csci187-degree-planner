import type { Catalog } from './Catalog';

// A course's whole chain of prerequisites, laid out in rows: the course itself in the
// bottom row (level 0), and each prerequisite one row above the highest course that
// needs it, so every arrow points down and the courses to take first are at the top.

export const NODE_WIDTH = 92;
export const NODE_HEIGHT = 30;
const GAP_X = 20;
const ROW_HEIGHT = 76;
const PADDING = 12;

export interface GraphNode {
  code: string;
  level: number;
  // Top-left corner.
  x: number;
  y: number;
}

// One prerequisite group of `target`: any one of `options` meets it. A group with more
// than one option joins at a small "or" point first, at (orX, orY).
export interface GraphGroup {
  target: string;
  options: string[];
  orX: number;
  orY: number;
}

export interface PrerequisiteGraph {
  nodes: GraphNode[];
  groups: GraphGroup[];
  width: number;
  height: number;
}

export function prerequisiteGraph(catalog: Catalog, code: string): PrerequisiteGraph {
  // Every course in the chain, and the groups of each, skipping codes that aren't offered.
  const chain = new Map<string, string[][]>();
  const visit = (c: string) => {
    if (chain.has(c)) return;
    const course = catalog.find(c);
    const groups = (course?.prerequisites ?? [])
      .map((g) => g.filter((p) => catalog.find(p)))
      .filter((g) => g.length > 0);
    chain.set(c, groups);
    for (const g of groups) for (const p of g) visit(p);
  };
  visit(code);

  // A prerequisite's level is one more than the highest level of the courses needing it.
  const neededBy = new Map<string, string[]>();
  for (const [c, groups] of chain) {
    for (const p of groups.flat()) neededBy.set(p, [...(neededBy.get(p) ?? []), c]);
  }
  const levels = new Map<string, number>();
  const levelOf = (c: string, seen: Set<string>): number => {
    const known = levels.get(c);
    if (known !== undefined) return known;
    if (c === code || seen.has(c)) return 0; // seen: a cycle in the data, cut short
    const next = new Set(seen).add(c);
    const level = 1 + Math.max(...(neededBy.get(c) ?? []).map((n) => levelOf(n, next)));
    levels.set(c, level);
    return level;
  };
  levels.set(code, 0);
  for (const c of chain.keys()) levelOf(c, new Set());

  const top = Math.max(...levels.values());
  const rows = Array.from({ length: top + 1 }, (_, level) =>
    [...levels].filter(([, l]) => l === level).map(([c]) => c).sort(),
  );
  const widest = Math.max(...rows.map((r) => r.length));
  const width = PADDING * 2 + widest * NODE_WIDTH + (widest - 1) * GAP_X;
  const height = PADDING * 2 + top * ROW_HEIGHT + NODE_HEIGHT;

  const nodes: GraphNode[] = rows.flatMap((row, level) => {
    const rowWidth = row.length * NODE_WIDTH + (row.length - 1) * GAP_X;
    const left = (width - rowWidth) / 2;
    return row.map((c, i) => ({ code: c, level, x: left + i * (NODE_WIDTH + GAP_X), y: PADDING + (top - level) * ROW_HEIGHT }));
  });
  const at = new Map(nodes.map((n) => [n.code, n]));

  const groups: GraphGroup[] = [...chain].flatMap(([target, list]) => {
    const node = at.get(target) as GraphNode;
    const multi = list.filter((g) => g.length > 1).length;
    let seenMulti = 0;
    return list.map((options) => {
      // Spread a course's "or" points across the top of its box.
      const slot = options.length > 1 ? seenMulti++ : 0;
      const orX = node.x + (NODE_WIDTH * (slot + 1)) / (multi + 1);
      return { target, options, orX, orY: node.y - 18 };
    });
  });
  return { nodes, groups, width, height };
}
