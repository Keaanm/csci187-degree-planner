// Keaan Mirchandani
// Tests finding a course's chain of prerequisites and its levels (prerequisiteChain).
import { describe, expect, it } from 'vitest';
import { Catalog } from '@/domain/Catalog';
import { Course } from '@/domain/Course';
import { prerequisiteChain } from '@/domain/prerequisiteChain';
import { catalog as courses } from '../helpers/catalog';

const catalog = new Catalog(courses, []);
const levels = (code: string) => Object.fromEntries(prerequisiteChain(catalog, code).level);

describe('prerequisite chain', () => {
  it('is just the course when it has no prerequisites', () => {
    const chain = prerequisiteChain(catalog, 'CSCI 10');
    expect([...chain.level.keys()]).toEqual(['CSCI 10']);
    expect(chain.groups).toEqual([]);
    expect(chain.edges).toEqual([]);
  });

  it('puts each prerequisite a level above the highest course that needs it', () => {
    expect(levels('CSCI 61')).toEqual({ 'CSCI 61': 0, 'CSCI 60': 1, 'CSCI 10': 2 });
    // CSCI 62 needs CSCI 61 or CSEN 79, and CSEN 79 itself needs CSCI 61 (or CSEN 12), so
    // CSCI 61 goes above CSEN 79, and CSCI 60 above CSCI 61.
    expect(levels('CSCI 62')).toMatchObject({ 'CSCI 62': 0, 'CSEN 79': 1, 'CSCI 61': 2, 'CSCI 60': 3, 'CSCI 10': 4 });
  });

  it("keeps each either/or group, numbered among its course's groups", () => {
    const groups = prerequisiteChain(catalog, 'CSEN 177').groups.filter((g) => g.target === 'CSEN 177');
    expect(groups).toEqual([
      { target: 'CSEN 177', options: ['CSEN 12', 'CSCI 61'], slot: 0, slots: 2 },
      { target: 'CSEN 177', options: ['CSEN 20', 'ECEN 120'], slot: 1, slots: 2 },
    ]);
  });

  it('has an edge from every option to a course at a lower level', () => {
    const { level, groups, edges } = prerequisiteChain(catalog, 'CSCI 184');
    expect(edges.length).toBeGreaterThan(0);
    for (const e of edges) expect(level.get(e.from)!).toBeGreaterThan(level.get(groups[e.group].target)!);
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
    const chain = prerequisiteChain(odd, 'A 1');
    expect([...chain.level.keys()].sort()).toEqual(['A 1', 'A 2', 'A 3']);
    expect(chain.groups.flatMap((g) => g.options)).not.toContain('GONE 1');
  });
});
