import type { Catalog } from '@/domain/Catalog';

// A course's whole chain of prerequisites, laid out in rows: the course itself in the
// bottom row (level 0), and each prerequisite one row above the highest course that
// needs it, so every arrow points down and the courses to take first are at the top.
// An arrow that skips rows gets a narrow lane of its own in each row it passes, so it
// never runs through a box.

export const NODE_WIDTH = 92;
export const NODE_HEIGHT = 30;
const LANE_WIDTH = 10;
const GAP = 16;
const ROW_HEIGHT = 76;
const PADDING = 12;
// How far above its course an "or" point sits.
const OR_OFFSET = 18;
export const OR_RADIUS = 9;

export interface GraphNode {
  code: string;
  level: number;
  // Top-left corner.
  x: number;
  y: number;
}

// One prerequisite group of `target`: any one of `options` meets it. Each group meets its
// course at its own point along the top of the box, (x, top). A group with more than one
// option joins at an "or" point at (x, orY) first.
export interface GraphGroup {
  target: string;
  options: string[];
  x: number;
  orY: number;
}

// One arrow, from an option to its group's course (or "or" point), through `points`:
// the bottom of the option's box, a lane in each row it skips, and where it ends.
export interface GraphEdge {
  from: string;
  target: string;
  dashed: boolean;
  points: [number, number][];
}

export interface PrerequisiteGraph {
  nodes: GraphNode[];
  groups: GraphGroup[];
  edges: GraphEdge[];
  width: number;
  height: number;
}

type Item = { kind: 'node'; code: string } | { kind: 'lane'; edge: number };

// Every course in the chain, with its prerequisite groups.
type Chain = Map<string, string[][]>;

// A prerequisite group, and where it meets its course: slot `slot` of `slots` along the top.
interface Group {
  target: string;
  options: string[];
  slot: number;
  slots: number;
}

// One arrow, from an option to the group (by index) it belongs to.
interface Edge {
  from: string;
  group: number;
  dashed: boolean;
}

// The graph before it has coordinates: each course's level, the groups and the arrows.
interface Structure {
  level: Map<string, number>;
  groups: Group[];
  edges: Edge[];
}

// Where each row's items went: a course's left x, and each lane's center x by "edge|level".
interface Placement {
  nodeX: Map<string, number>;
  laneX: Map<string, number>;
}

export function prerequisiteGraph(catalog: Catalog, code: string): PrerequisiteGraph {
  const chain = chainOf(catalog, code);
  const level = levelsOf(chain, code);
  const groups = groupsOf(chain);
  const structure = { level, groups, edges: edgesOf(groups, level) };
  return withCoordinates(structure, placeRows(rowsOf(structure), structure));
}

// Every course in the chain, and the groups of each, skipping codes that aren't offered.
function chainOf(catalog: Catalog, code: string): Chain {
  const chain: Chain = new Map();
  const visit = (c: string) => {
    if (chain.has(c)) return;
    const groups = (catalog.find(c)?.prerequisites ?? [])
      .map((g) => g.filter((p) => catalog.find(p)))
      .filter((g) => g.length > 0);
    chain.set(c, groups);
    for (const g of groups) for (const p of g) visit(p);
  };
  visit(code);
  return chain;
}

// A prerequisite's level is one more than the highest level of the courses needing it.
function levelsOf(chain: Chain, code: string): Map<string, number> {
  const neededBy = new Map<string, string[]>();
  for (const [c, groups] of chain) {
    for (const p of groups.flat()) neededBy.set(p, [...(neededBy.get(p) ?? []), c]);
  }
  const level = new Map<string, number>([[code, 0]]);
  const levelOf = (c: string, seen: Set<string>): number => {
    const known = level.get(c);
    if (known !== undefined) return known;
    if (seen.has(c)) return 0; // a loop in the data, cut short
    const next = new Set(seen).add(c);
    const l = 1 + Math.max(...(neededBy.get(c) ?? []).map((n) => levelOf(n, next)));
    level.set(c, l);
    return l;
  };
  for (const c of chain.keys()) levelOf(c, new Set());
  return level;
}

function groupsOf(chain: Chain): Group[] {
  return [...chain].flatMap(([target, list]) => list.map((options, slot) => ({ target, options, slot, slots: list.length })));
}

// One edge per option. Arrows only point down, so a loop's edge is dropped.
function edgesOf(groups: Group[], level: Map<string, number>): Edge[] {
  return groups.flatMap((g, group) =>
    g.options
      .filter((o) => level.get(o)! > level.get(g.target)!)
      .map((o) => ({ from: o, group, dashed: g.options.length > 1 })),
  );
}

// Each row's items: its courses, and a lane for every edge passing through it.
function rowsOf({ level, groups, edges }: Structure): Item[][] {
  const rows: Item[][] = Array.from({ length: Math.max(...level.values()) + 1 }, () => []);
  for (const [c, l] of level) rows[l].push({ kind: 'node', code: c });
  edges.forEach((e, i) => {
    for (let l = level.get(groups[e.group].target)! + 1; l < level.get(e.from)!; l++) rows[l].push({ kind: 'lane', edge: i });
  });
  return rows;
}

// Places rows from the bottom up. Each item goes as close as it can above the things it
// leads to, in that order, so lines stay short and don't cross much.
function placeRows(rows: Item[][], { groups, edges }: Structure): Placement {
  const placement: Placement = { nodeX: new Map(), laneX: new Map() };
  // Where an edge is just below `l`: its lane in the row below, or where it ends.
  const below = (e: number, l: number) =>
    placement.laneX.get(`${e}|${l - 1}`) ?? groupX(groups[edges[e].group], placement.nodeX);
  rows.forEach((row, l) => {
    const anchor = (item: Item) => {
      const through =
        item.kind === 'lane' ? [item.edge] : edges.flatMap((e, i) => (e.from === item.code ? [i] : []));
      return through.length === 0 ? 0 : through.reduce((sum, e) => sum + below(e, l), 0) / through.length;
    };
    for (const { item, x } of placeRow(row, anchor)) {
      if (item.kind === 'node') placement.nodeX.set(item.code, x);
      else placement.laneX.set(`${item.edge}|${l}`, x + LANE_WIDTH / 2);
    }
  });
  return placement;
}

// One row's items in order of their anchors, each at its left x: centered on its anchor,
// but never overlapping the item to its left.
function placeRow(row: Item[], anchor: (item: Item) => number): { item: Item; x: number }[] {
  const sorted = row
    .map((item) => ({ item, at: anchor(item) }))
    .sort((a, b) => a.at - b.at || name(a.item).localeCompare(name(b.item)));
  let right = -Infinity;
  const placed = sorted.map(({ item, at }) => {
    const left = Math.max(at - widthOf(item) / 2, right + GAP);
    right = left + widthOf(item);
    return { item, left };
  });
  // Shift the row so it's centered on its anchors, as far as the overlaps allow.
  const shift =
    placed.reduce((sum, p, i) => sum + (sorted[i].at - (p.left + widthOf(p.item) / 2)), 0) / placed.length;
  return placed.map(({ item, left }) => ({ item, x: left + Math.min(0, shift) }));
}

// The final coordinates, moved right so nothing starts left of the padding.
function withCoordinates({ level, groups: groupList, edges: edgeList }: Structure, { nodeX, laneX }: Placement): PrerequisiteGraph {
  const top = Math.max(...level.values());
  const minX = Math.min(...nodeX.values(), ...[...laneX.values()].map((x) => x - LANE_WIDTH / 2));
  const dx = PADDING - minX;
  const yOf = (l: number) => PADDING + (top - l) * ROW_HEIGHT;
  const nodes: GraphNode[] = [...nodeX].map(([c, x]) => ({ code: c, level: level.get(c)!, x: x + dx, y: yOf(level.get(c)!) }));
  const groups: GraphGroup[] = groupList.map((g) => ({
    target: g.target,
    options: g.options,
    x: groupX(g, nodeX) + dx,
    orY: yOf(level.get(g.target)!) - OR_OFFSET,
  }));
  const edges: GraphEdge[] = edgeList.map((e, i) => {
    const g = groups[e.group];
    const from = level.get(e.from)!;
    const points: [number, number][] = [[nodeX.get(e.from)! + dx + NODE_WIDTH / 2, yOf(from) + NODE_HEIGHT]];
    for (let l = from - 1; l > level.get(g.target)!; l--) {
      const x = laneX.get(`${i}|${l}`)! + dx;
      points.push([x, yOf(l)], [x, yOf(l) + NODE_HEIGHT]);
    }
    points.push([g.x, e.dashed ? g.orY - OR_RADIUS : yOf(level.get(g.target)!)]);
    return { from: e.from, target: g.target, dashed: e.dashed, points };
  });

  const width = Math.max(...nodes.map((n) => n.x + NODE_WIDTH), ...edges.flatMap((e) => e.points.map(([x]) => x))) + PADDING;
  return { nodes, groups, edges, width, height: yOf(0) + NODE_HEIGHT + PADDING };
}

// Where a group meets its course, before the padding shift.
function groupX({ target, slot, slots }: Group, nodeX: Map<string, number>): number {
  return nodeX.get(target)! + (NODE_WIDTH * (slot + 1)) / (slots + 1);
}

function widthOf(item: Item): number {
  return item.kind === 'node' ? NODE_WIDTH : LANE_WIDTH;
}

function name(item: Item): string {
  return item.kind === 'node' ? item.code : `~${item.edge}`;
}
