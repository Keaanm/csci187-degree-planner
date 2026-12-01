// Keaan Mirchandani
// Tests laying out a course's chain of prerequisites as a graph.
import { describe, expect, it } from 'vitest';
import { Catalog } from '@/domain/Catalog';
import { Course } from '@/domain/Course';
import { NODE_HEIGHT, NODE_WIDTH, prerequisiteGraph } from '@/domain/prerequisiteGraph';
import { catalog as courses } from '../helpers/catalog';

const catalog = new Catalog(courses, []);
const levels = (code: string) =>
  Object.fromEntries(prerequisiteGraph(catalog, code).nodes.map((n) => [n.code, n.level]));

describe('prerequisite graph', () => {
  it('is just the course when it has no prerequisites', () => {
    const graph = prerequisiteGraph(catalog, 'CSCI 10');
    expect(graph.nodes.map((n) => n.code)).toEqual(['CSCI 10']);
    expect(graph.groups).toEqual([]);
  });

  it('puts each prerequisite a row above the highest course that needs it', () => {
    expect(levels('CSCI 61')).toEqual({ 'CSCI 61': 0, 'CSCI 60': 1, 'CSCI 10': 2 });
    // CSCI 62 needs CSCI 61 or CSEN 79, and CSEN 79 itself needs CSCI 61 (or CSEN 12), so
    // CSCI 61 goes above CSEN 79, and CSCI 60 above CSCI 61.
    expect(levels('CSCI 62')).toMatchObject({ 'CSCI 62': 0, 'CSEN 79': 1, 'CSCI 61': 2, 'CSCI 60': 3, 'CSCI 10': 4 });
  });

  it('draws every arrow downward, and the course at the bottom', () => {
    for (const code of ['CSCI 62', 'CSCI 184', 'CSEN 177']) {
      const graph = prerequisiteGraph(catalog, code);
      const at = new Map(graph.nodes.map((n) => [n.code, n]));
      for (const g of graph.groups) {
        for (const o of g.options) expect(at.get(o)!.y).toBeLessThan(at.get(g.target)!.y);
      }
      expect(Math.max(...graph.nodes.map((n) => n.y))).toBe(at.get(code)!.y);
    }
  });

  it('fits the longest chain without boxes overlapping', () => {
    const graph = prerequisiteGraph(catalog, 'CSCI 184');
    expect(graph.nodes).toHaveLength(16);
    for (const a of graph.nodes) {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x + NODE_WIDTH).toBeLessThanOrEqual(graph.width);
      for (const b of graph.nodes) {
        if (a !== b && a.y === b.y) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(NODE_WIDTH);
      }
    }
  });

  it('gives each either/or group its own "or" point', () => {
    const groups = prerequisiteGraph(catalog, 'CSEN 177').groups.filter((g) => g.target === 'CSEN 177');
    expect(groups.map((g) => g.options)).toEqual([
      ['CSEN 12', 'CSCI 61'],
      ['CSEN 20', 'ECEN 120'],
    ]);
    expect(groups[0].x).not.toBe(groups[1].x);
  });

  it('meets each course at a different point for each of its groups', () => {
    // CSCI 62 needs CSCI 60, and CSCI 61 or CSEN 79: the arrow and the "or" don't meet.
    for (const code of ['CSCI 62', 'CSCI 184', 'CSEN 177']) {
      const groups = prerequisiteGraph(catalog, code).groups;
      for (const target of new Set(groups.map((g) => g.target))) {
        const xs = groups.filter((g) => g.target === target).map((g) => g.x);
        expect(new Set(xs).size).toBe(xs.length);
      }
    }
  });

  it('never draws a line through a box', () => {
    for (const code of ['CSCI 62', 'CSCI 183', 'CSCI 184', 'CSEN 177']) {
      const graph = prerequisiteGraph(catalog, code);
      for (const edge of graph.edges) {
        // Every point between the first and last is a lane in a row the line passes.
        for (const [x, y] of edge.points.slice(1, -1)) {
          for (const n of graph.nodes) {
            const inRow = y >= n.y && y <= n.y + NODE_HEIGHT;
            expect(inRow && x > n.x && x < n.x + NODE_WIDTH).toBe(false);
          }
        }
        // It starts at the bottom of its course and ends above the course it leads to.
        const from = graph.nodes.find((n) => n.code === edge.from)!;
        const to = graph.nodes.find((n) => n.code === edge.target)!;
        expect(edge.points[0][1]).toBe(from.y + NODE_HEIGHT);
        expect(edge.points.at(-1)![1]).toBeLessThanOrEqual(to.y);
      }
    }
  });

  it('skips prerequisites that are not offered, and stops at a loop', () => {
    const odd = new Catalog(
      [
        new Course({ code: 'A 1', title: 'A', description: '', units: 4, prerequisites: [['A 2'], ['GONE 1']] }),
        new Course({ code: 'A 2', title: 'B', description: '', units: 4, prerequisites: [['A 3']] }),
        new Course({ code: 'A 3', title: 'C', description: '', units: 4, prerequisites: [['A 2']] }),
      ],
      [],
    );
    const graph = prerequisiteGraph(odd, 'A 1');
    expect(graph.nodes.map((n) => n.code).sort()).toEqual(['A 1', 'A 2', 'A 3']);
    expect(graph.groups.flatMap((g) => g.options)).not.toContain('GONE 1');
  });
});
