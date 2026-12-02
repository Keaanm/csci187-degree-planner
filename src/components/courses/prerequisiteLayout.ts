import type { Catalog } from '@/domain/Catalog';
import { prerequisiteChain } from '@/domain/prerequisiteChain';
import type { ChainEdge, ChainGroup } from '@/domain/prerequisiteChain';

// Lays out a course's chain of prerequisites (see domain/prerequisiteChain.ts) for
// PrerequisiteGraph to draw: each level is a row, with the course itself in the bottom
// row, so every arrow points down and the courses to take first are at the top.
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

// One arrow, from an option to the group (by index) it belongs to. An option of an
// either/or group is dashed.
interface Edge extends ChainEdge {
  dashed: boolean;
}

// The chain with its arrows, before it has coordinates.
interface Structure {
  level: Map<string, number>;
  groups: ChainGroup[];
  edges: Edge[];
}

// Where each row's items went: a course's left x, and each lane's center x by "edge|level".
interface Placement {
  nodeX: Map<string, number>;
  laneX: Map<string, number>;
}

export function prerequisiteGraph(catalog: Catalog, code: string): PrerequisiteGraph {
  const { level, groups, edges } = prerequisiteChain(catalog, code);
  const structure = { level, groups, edges: edges.map((e) => ({ ...e, dashed: groups[e.group].options.length > 1 })) };
  return withCoordinates(structure, placeRows(rowsOf(structure), structure));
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
function groupX({ target, slot, slots }: ChainGroup, nodeX: Map<string, number>): number {
  return nodeX.get(target)! + (NODE_WIDTH * (slot + 1)) / (slots + 1);
}

function widthOf(item: Item): number {
  return item.kind === 'node' ? NODE_WIDTH : LANE_WIDTH;
}

function name(item: Item): string {
  return item.kind === 'node' ? item.code : `~${item.edge}`;
}
