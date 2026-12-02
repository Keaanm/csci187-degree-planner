// Keaan Mirchandani
// Tests other credit in the plan: adding it, and counting it toward requirements.
import { describe, expect, it } from 'vitest';
import { DegreePlan } from '@/domain/DegreePlan';
import type { Credit } from '@/domain/DegreePlan';
import { DegreeRequirement } from '@/domain/DegreeRequirement';
import { catalog } from '../helpers/catalog';

// Real ids from requirements.json, so they match what the API sends.
const ethics = new DegreeRequirement({ description: 'Core: Ethics', courses: [], count: 1, programId: 6, programKind: 'core', requirementId: 27 });
const pathway = new DegreeRequirement({
  description: 'Core: Pathway (four courses, at least 16 units)',
  courses: [],
  count: 4,
  programId: 6,
  programKind: 'core',
  requirementId: 33,
  units: 16,
});
const math = new DegreeRequirement({
  description: 'Mathematics',
  courses: ['MATH 11', 'MATH 12', 'MATH 13'],
  count: 3,
  programId: 1,
  requirementId: 2,
});

const credit = (overrides: Partial<Credit> = {}): Credit => ({
  kind: 'core',
  description: 'PHIL 6',
  units: 4,
  requirementId: 27,
  courseCode: null,
  ...overrides,
});
const empty = () => DegreePlan.empty(catalog);

// William Tran-Nguyen: a Core area that lists SCU classes, as the API sends it now.
const ethicsWithClasses = new DegreeRequirement({
  description: 'Core: Ethics',
  courses: ['ENGR 19'],
  count: 1,
  programId: 6,
  programKind: 'core',
  requirementId: 27,
});

describe('a Core area that lists classes', () => {
  it('still takes credit, because it is a University Core requirement', () => {
    expect(ethicsWithClasses.takesCredit).toBe(true);
    expect(new DegreeRequirement({ description: 'Mathematics', courses: [], programKind: 'major' }).takesCredit).toBe(false);
  });

  it('can be picked for credit only when it takes credit and has an id', () => {
    expect(ethicsWithClasses.isCreditTarget).toBe(true);
    expect(ethics.isCreditTarget).toBe(true);
    expect(math.isCreditTarget).toBe(false);
    expect(new DegreeRequirement({ description: 'Core: Ethics', courses: [], programKind: 'core' }).isCreditTarget).toBe(false);
  });

  it('falls back to "no courses means Core" without a programKind', () => {
    expect(ethics.takesCredit).toBe(true);
    expect(math.takesCredit).toBe(false);
  });

  it('is met by one of its classes or by a credit toward it', () => {
    const byClass = empty().addCourse(0, 'ENGR 19');
    expect(byClass.requirementStatus([ethicsWithClasses])[0].satisfied).toBe(true);
    const byCredit = empty().addCredit(credit());
    expect(byCredit.requirementStatus([ethicsWithClasses])[0].satisfied).toBe(true);
    expect(empty().requirementStatus([ethicsWithClasses])[0].satisfied).toBe(false);
  });
});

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
    // A tab pasted from a spreadsheet: the server refuses it, so every save would fail.
    expect(() => empty().addCredit(credit({ description: 'AP\tCalc BC' }))).toThrow(
      'Remove the tab or line break from the description',
    );
    // An emoji counts as one character, as the server counts it.
    expect(empty().addCredit(credit({ description: '🎓'.repeat(100) })).credits).toHaveLength(1);
    for (const units of [1, 60]) {
      expect(empty().addCredit(credit({ units })).credits[0].units).toBe(units);
    }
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
    const reordered = empty().addCredit({ courseCode: null, requirementId: 27, units: 4, description: 'PHIL 6', kind: 'core' });
    expect(plan.sameAs(reordered)).toBe(true);
    expect(plan.sameAs(empty().addCredit(credit({ units: 5 })))).toBe(false);
    expect(plan.sameAs(empty().addCredit(credit({ requirementId: null })))).toBe(false);
    expect(plan.sameAs(empty().addCredit(credit({ courseCode: 'MATH 11' })))).toBe(false);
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

  it("ignores an old credit linked to a requirement that lists courses, since it doesn't say which one", () => {
    const plan = empty().addCourse(0, 'MATH 12').addCredit(credit({ kind: 'ap', requirementId: 2 }));
    const [status] = plan.requirementStatus([math]);
    expect(status.stillNeeded).toBe(2);
    expect(status.missing).toEqual(['MATH 11', 'MATH 13']);
    expect(status.credits).toEqual([]);
    // Its units still count.
    expect(plan.graduationUnits()).toBe(8);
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
    const noId = new DegreeRequirement({ description: 'Core: Ethics', courses: [], count: 1, programId: 6 });
    expect(empty().addCredit(credit()).requirementProgress([noId])[0].state).toBe('missing');
  });
});

describe('credit that counts as a course', () => {
  const apCalc = credit({ kind: 'ap', description: 'AP Calculus AB', units: 8, requirementId: null, courseCode: 'MATH 11' });

  it('meets prerequisites, as a course completed before Year 1 Fall', () => {
    const plan = empty().addCourse(0, 'MATH 12');
    expect(plan.prerequisiteWarnings().map((w) => w.missing)).toEqual([[['MATH 11']]]);
    expect(plan.addCredit(apCalc).prerequisiteWarnings()).toEqual([]);
  });

  it('counts as that course toward requirements, as completed, and names the credit', () => {
    const plan = empty().addCredit(apCalc).addCourse(0, 'MATH 12').addCourse(1, 'MATH 13');
    const [progress] = plan.requirementProgress([math]);
    expect(progress.satisfied).toBe(true);
    expect(progress.state).toBe('planned');
    expect(progress.missing).toEqual([]);
    expect(progress.credits.map((c) => c.description)).toEqual(['AP Calculus AB']);
    const done = plan.setStatus(0, 'MATH 12', 'completed').setStatus(1, 'MATH 13', 'completed');
    expect(done.requirementProgress([math])[0].state).toBe('completed');
  });

  it('counts as completed wherever the plan is asked about the course', () => {
    const plan = empty().addCredit(apCalc);
    expect(plan.hasCourse('MATH 11')).toBe(true);
    expect(plan.isCompleted('MATH 11')).toBe(true);
    expect(plan.courseCodes()).toEqual(['MATH 11']);
    expect(plan.completedCodes()).toEqual(['MATH 11']);
    expect(plan.creditFor('MATH 11')).toBe(plan.credits[0]);
    expect(plan.creditFor('MATH 12')).toBeUndefined();
  });

  it("counts the credit's units once, not the course's as well", () => {
    const plan = empty().addCredit(apCalc);
    expect(plan.graduationUnits()).toBe(8);
    expect(plan.completedGraduationUnits()).toBe(8);
    expect(plan.totalUnits()).toBe(0);
  });

  it('only names a course in the list, and only once', () => {
    expect(() => empty().addCredit(credit({ courseCode: 'MATH 99' }))).toThrow("MATH 99 isn't in the course list");
    expect(() => empty().addCredit(apCalc).addCredit(credit({ courseCode: 'MATH 11' }))).toThrow(
      'Another credit already counts as MATH 11',
    );
  });

  it("can't name a course that's in the plan, and the course can't be added once a credit names it", () => {
    expect(() => empty().addCourse(3, 'MATH 11').addCredit(apCalc)).toThrow(
      'MATH 11 is already in your plan. Remove it from the plan first.',
    );
    // Even an attempt that was failed: the plan keeps one record of the course.
    const failed = empty().addCourse(0, 'MATH 11').setStatus(0, 'MATH 11', 'failed');
    expect(() => failed.addCredit(apCalc)).toThrow('MATH 11 is already in your plan');
    expect(() => empty().addCredit(apCalc).addCourse(0, 'MATH 11')).toThrow('You already have credit for MATH 11');
    // Removing the credit frees the course again.
    expect(empty().addCredit(apCalc).removeCredit(0).addCourse(0, 'MATH 11').hasCourse('MATH 11')).toBe(true);
  });

  it('gives each field its own problem, so the form can show each under its field', () => {
    const plan = empty().addCredit(apCalc);
    expect(plan.creditProblems(credit({ description: ' ', units: 0, courseCode: 'MATH 11' }))).toEqual({
      description: 'Describe the credit, like "AP Calculus BC"',
      units: 'Units must be a whole number from 1 to 60',
      courseCode: 'Another credit already counts as MATH 11',
    });
    expect(plan.creditProblems(credit())).toEqual({});
  });
});

describe('loading saved credit', () => {
  const apCalc = credit({ kind: 'ap', description: 'AP Calculus AB', units: 8, requirementId: null, courseCode: 'MATH 11' });

  it('loads the course a credit counts as', () => {
    const plan = DegreePlan.fromRows([{ code: 'MATH 12', quarter: 0, status: 'planned' }], catalog, [apCalc]);
    expect(plan.credits).toEqual([apCalc]);
    expect(plan.prerequisiteWarnings()).toEqual([]);
  });

  it("keeps a credit whose course isn't in the list any more, without the course, so its units aren't lost", () => {
    const plan = DegreePlan.fromRows([], catalog, [credit({ courseCode: 'MATH 99' })]);
    expect(plan.credits).toEqual([credit({ courseCode: null })]);
  });

  it('drops an old link to a requirement that lists courses, so the next save is one the server accepts', () => {
    const plan = DegreePlan.fromRows([], catalog, [credit({ requirementId: 2 }), credit({ description: 'PHIL 6' })], [math, ethics]);
    expect(plan.credits.map((c) => c.requirementId)).toEqual([null, 27]);
    // Without the requirements to check against, links are kept as saved.
    expect(DegreePlan.fromRows([], catalog, [credit({ requirementId: 2 })]).credits[0].requirementId).toBe(2);
  });

  it('skips a credit the server would reject, and a course that would put its quarter over 25 units', () => {
    // These can only be saved if the rules or the course list changed since. Keeping them
    // would make every later save fail, so they're left out, like a course no longer offered.
    const plan = DegreePlan.fromRows(
      ['CSCI 10', 'CSCI 60', 'MATH 11', 'MATH 12', 'CSCI 161', 'CHEM 11'].map((code) => ({ code, quarter: 0, status: 'planned' as const })),
      catalog,
      [credit({ units: 0 }), credit({ description: 'Kept' })],
    );
    expect(plan.toRows().map((r) => r.code)).toEqual(['CSCI 10', 'CSCI 60', 'MATH 11', 'MATH 12', 'CSCI 161']);
    expect(plan.unitsIn(0)).toBe(23);
    expect(plan.credits.map((c) => c.description)).toEqual(['Kept']);
  });

  it('skips a saved course that a credit already counts as', () => {
    const plan = DegreePlan.fromRows([{ code: 'MATH 11', quarter: 0, status: 'planned' }], catalog, [apCalc]);
    expect(plan.toRows()).toEqual([]);
    expect(plan.credits).toEqual([apCalc]);
  });
});
