// Keaan Mirchandani
// Tests laying out a course's chain of prerequisites as a graph (prerequisiteLayout).
import { describe, expect, it } from 'vitest';
import { Catalog } from '@/domain/Catalog';
import { NODE_HEIGHT, NODE_WIDTH, prerequisiteGraph } from '@/components/courses/prerequisiteLayout';
import { catalog as courses } from '../helpers/catalog';

const catalog = new Catalog(courses, []);

describe('prerequisite graph layout', () => {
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
});
