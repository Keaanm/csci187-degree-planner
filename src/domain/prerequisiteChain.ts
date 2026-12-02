import type { Catalog } from '@/domain/Catalog';

// A course's whole chain of prerequisites, in levels: the course itself at level 0, and
// each prerequisite one level above the highest course that needs it, so every
// prerequisite comes before the courses that need it. How it's drawn is up to the view
// (see components/courses/prerequisiteLayout.ts).

// One prerequisite group of `target`: any one of `options` meets it. It's group `slot` of
// the `slots` groups `target` has.
export interface ChainGroup {
  target: string;
  options: string[];
  slot: number;
  slots: number;
}

// One option of a group (by index into `groups`) leading to that group's course.
export interface ChainEdge {
  from: string;
  group: number;
}

export interface PrerequisiteChain {
  level: Map<string, number>;
  groups: ChainGroup[];
  edges: ChainEdge[];
}

// Every course in the chain, with its prerequisite groups.
type Courses = Map<string, string[][]>;

export function prerequisiteChain(catalog: Catalog, code: string): PrerequisiteChain {
  const courses = coursesOf(catalog, code);
  const level = levelsOf(courses, code);
  const groups = groupsOf(courses);
  return { level, groups, edges: edgesOf(groups, level) };
}

// Every course in the chain, and the groups of each, skipping codes that aren't offered.
function coursesOf(catalog: Catalog, code: string): Courses {
  const courses: Courses = new Map();
  const visit = (c: string) => {
    if (courses.has(c)) return;
    const groups = (catalog.find(c)?.prerequisites ?? [])
      .map((g) => g.filter((p) => catalog.find(p)))
      .filter((g) => g.length > 0);
    courses.set(c, groups);
    for (const g of groups) for (const p of g) visit(p);
  };
  visit(code);
  return courses;
}

// A prerequisite's level is one more than the highest level of the courses needing it.
function levelsOf(courses: Courses, code: string): Map<string, number> {
  const neededBy = new Map<string, string[]>();
  for (const [c, groups] of courses) {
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
  for (const c of courses.keys()) levelOf(c, new Set());
  return level;
}

function groupsOf(courses: Courses): ChainGroup[] {
  return [...courses].flatMap(([target, list]) => list.map((options, slot) => ({ target, options, slot, slots: list.length })));
}

// One edge per option. Prerequisites only come before, so a loop's edge is dropped.
function edgesOf(groups: ChainGroup[], level: Map<string, number>): ChainEdge[] {
  return groups.flatMap((g, group) =>
    g.options.filter((o) => level.get(o)! > level.get(g.target)!).map((o) => ({ from: o, group })),
  );
}
