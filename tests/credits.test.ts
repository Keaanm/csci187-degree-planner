// Keaan Mirchandani
// Tests other credit in the plan: adding it, and counting it toward requirements.
import { describe, expect, it } from 'vitest';
import { DegreePlan } from '../src/DegreePlan';
import type { Credit } from '../src/DegreePlan';
import { DegreeRequirement } from '../src/DegreeRequirement';
import { catalog } from './catalog';

// Real ids from requirements.json, so they match what the API sends.
const ethics = new DegreeRequirement('Core: Ethics', [], 1, 6, 27);
const pathway = new DegreeRequirement('Core: Pathway (four courses, at least 16 units)', [], 4, 6, 33, 16);
const math = new DegreeRequirement('Mathematics', ['MATH 11', 'MATH 12', 'MATH 13'], 3, 1, 2);

const credit = (overrides: Partial<Credit> = {}): Credit => ({
  kind: 'core',
  description: 'PHIL 6',
  units: 4,
  requirementId: 27,
  ...overrides,
});
const empty = () => DegreePlan.empty(catalog);

describe('adding other credit', () => {
  it('keeps credits in the order they were added, trimmed, and leaves the original plan unchanged', () => {
    const plan = empty().addCredit(credit({ description: '  PHIL 6  ' })).addCredit(credit({ kind: 'ap', description: 'AP Calculus BC', units: 8, requirementId: null }));
    expect(plan.credits.map((c) => c.description)).toEqual(['PHIL 6', 'AP Calculus BC']);
    expect(plan.creditUnits()).toBe(12);
    expect(empty().credits).toEqual([]);
  });

  it('rejects what the server would', () => {
    expect(() => empty().addCredit(credit({ description: '   ' }))).toThrow('Describe the credit, like "AP Calculus BC"');
    expect(() => empty().addCredit(credit({ description: 'x'.repeat(101) }))).toThrow('Use at most 100 characters');
    // An emoji counts as one character, as the server counts it.
    expect(empty().addCredit(credit({ description: '🎓'.repeat(100) })).credits).toHaveLength(1);
    for (const units of [0, 61, 4.5, NaN, -4]) {
      expect(() => empty().addCredit(credit({ units }))).toThrow('Units must be a whole number from 1 to 60');
    }
    const full = Array.from({ length: 100 }).reduce<DegreePlan>((p) => p.addCredit(credit()), empty());
    expect(() => full.addCredit(credit())).toThrow('A plan can have at most 100 credits');
  });

  it('removes one credit by its position', () => {
    const plan = empty().addCredit(credit({ description: 'A' })).addCredit(credit({ description: 'B' }));
    expect(plan.removeCredit(0).credits.map((c) => c.description)).toEqual(['B']);
  });

  it('counts credits when comparing plans and loads them back', () => {
    const plan = empty().addCourse(0, 'CSCI 10').addCredit(credit());
    expect(plan.sameAs(empty().addCourse(0, 'CSCI 10'))).toBe(false);
    const loaded = DegreePlan.fromRows(plan.toRows(), catalog, plan.credits);
    expect(loaded.sameAs(plan)).toBe(true);
    // A credit that isn't valid any more is skipped, like a course that isn't offered.
    expect(DegreePlan.fromRows([], catalog, [credit({ units: 0 }), credit()]).credits).toHaveLength(1);
  });

  it("compares credits by their fields, whatever order the server sends the fields in", () => {
    const plan = empty().addCredit(credit());
    const reordered = empty().addCredit({ requirementId: 27, units: 4, description: 'PHIL 6', kind: 'core' });
    expect(plan.sameAs(reordered)).toBe(true);
    expect(plan.sameAs(empty().addCredit(credit({ units: 5 })))).toBe(false);
    expect(plan.sameAs(empty().addCredit(credit({ requirementId: null })))).toBe(false);
  });
});

describe('counting other credit toward requirements', () => {
  it('meets a Core area with one credit, as completed', () => {
    const [before] = empty().requirementProgress([ethics]);
    expect(before.state).toBe('missing');
    expect(before.stillNeeded).toBe(1);
    const [after] = empty().addCredit(credit()).requirementProgress([ethics]);
    expect(after.state).toBe('completed');
    expect(after.credits.map((c) => c.description)).toEqual(['PHIL 6']);
  });

  it('counts each credit as one course toward a course requirement', () => {
    const plan = empty().addCourse(0, 'MATH 12').addCredit(credit({ kind: 'ap', requirementId: 2 }));
    const [status] = plan.requirementStatus([math]);
    expect(status.stillNeeded).toBe(1);
    expect(status.missing).toEqual(['MATH 11', 'MATH 13']);
  });

  it('needs the Pathway credits to add up to 16 units', () => {
    const four = (units: number) =>
      [1, 2, 3, 4].reduce((p, i) => p.addCredit(credit({ description: `Pathway ${i}`, units, requirementId: 33 })), empty());
    const [short] = four(3).requirementProgress([pathway]);
    expect(short.state).toBe('missing');
    expect(short.stillNeeded).toBe(0);
    expect(short.unitsShort).toBe(4);
    const [met] = four(4).requirementProgress([pathway]);
    expect(met.state).toBe('completed');
    expect(met.unitsShort).toBe(0);
  });

  it("doesn't count a credit with no requirement, or another requirement's", () => {
    const plan = empty().addCredit(credit({ requirementId: null })).addCredit(credit({ requirementId: 33 }));
    expect(plan.requirementProgress([ethics])[0].state).toBe('missing');
    // A requirement without an id (made without the API) never matches a credit.
    const noId = new DegreeRequirement('Core: Ethics', [], 1, 6);
    expect(empty().addCredit(credit()).requirementProgress([noId])[0].state).toBe('missing');
  });
});
