// Keaan Mirchandani
// Tests courses that aren't in the course list: adding, editing and retaking them, the
// rules they follow, and counting them toward the University Core.
import { describe, expect, it } from 'vitest';
import { DegreePlan } from '@/domain/DegreePlan';
import type { Credit } from '@/domain/DegreePlan';
import { DegreeRequirement } from '@/domain/DegreeRequirement';
import { UnlistedCourse } from '@/domain/UnlistedCourse';
import { catalog } from '../helpers/catalog';

// Real ids from requirements.json, so they match what the API sends.
const ethics = new DegreeRequirement({
  description: 'Core: Ethics',
  courses: ['ENGR 19'],
  programId: 6,
  programKind: 'core',
  requirementId: 27,
});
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
  courses: ['MATH 11', 'MATH 12'],
  programId: 1,
  programKind: 'major',
  requirementId: 2,
});

const phil = { name: 'PHIL 26: Ethics', units: 4, requirementId: 27 };
const empty = () => DegreePlan.empty(catalog);
const state = (plan: DegreePlan, requirement: DegreeRequirement) => plan.requirementProgress([requirement])[0].state;

describe('unlisted courses', () => {
  it('sits in its quarter and counts toward its units and the 175', () => {
    const plan = empty().addCourse(4, 'CSCI 10').addUnlistedCourse(4, { ...phil, name: '  PHIL 26: Ethics ' });
    const [, course] = plan.coursesIn(4);
    expect(course).toBeInstanceOf(UnlistedCourse);
    expect(course.code).toBe('PHIL 26: Ethics');
    expect(plan.unitsIn(4)).toBe(9);
    expect(plan.graduationUnits()).toBe(9);
    expect(plan.setStatus(4, 'PHIL 26: Ethics', 'completed').completedGraduationUnits()).toBe(4);
  });

  it('meets its University Core requirement: covered while planned, met once completed, not when failed', () => {
    const plan = empty().addUnlistedCourse(4, phil);
    expect(state(plan, ethics)).toBe('planned');
    expect(plan.requirementProgress([ethics])[0].unlisted.map((c) => c.name)).toEqual(['PHIL 26: Ethics']);
    expect(state(plan.setStatus(4, phil.name, 'completed'), ethics)).toBe('completed');
    expect(state(plan.setStatus(4, phil.name, 'failed'), ethics)).toBe('missing');
    // Only toward the requirement it names, and only a Core one.
    expect(state(empty().addUnlistedCourse(4, { ...phil, requirementId: null }), ethics)).toBe('missing');
    expect(state(empty().addUnlistedCourse(4, { ...phil, requirementId: 2 }), math)).toBe('missing');
  });

  it('counts its units toward the Core Pathway', () => {
    let plan = empty();
    for (const [i, units] of [4, 4, 4, 3].entries()) {
      plan = plan.addUnlistedCourse(i, { name: `Pathway ${i}`, units, requirementId: 33 });
    }
    expect(plan.requirementProgress([pathway])[0]).toMatchObject({ stillNeeded: 0, unitsShort: 1, state: 'missing' });
  });

  it('explains what is wrong, field by field', () => {
    const full = empty().addCourse(0, 'CSCI 10').addCourse(0, 'CSCI 60').addCourse(0, 'MATH 11');
    expect(empty().unlistedProblems(0, phil)).toEqual({});
    expect(empty().unlistedProblems(0, { ...phil, name: ' ' }).name).toBe('Name the course, like "PHIL 26: Ethics"');
    expect(empty().unlistedProblems(0, { ...phil, name: 'x'.repeat(101) }).name).toBe('Use at most 100 characters');
    expect(empty().unlistedProblems(0, { ...phil, name: 'a\tb' }).name).toBe('Remove the tab or line break from the name');
    expect(empty().unlistedProblems(0, { ...phil, name: 'csci 61' }).name).toBe(
      'CSCI 61 is in the course list, so search for it instead',
    );
    expect(empty().addUnlistedCourse(0, phil).unlistedProblems(3, phil).name).toBe('PHIL 26: Ethics is already in your plan');
    expect(empty().unlistedProblems(0, { ...phil, units: 0 }).units).toBe('Units must be a whole number from 1 to 18');
    expect(empty().unlistedProblems(0, { ...phil, units: 2.5 }).units).toBe('Units must be a whole number from 1 to 18');
    expect(empty().unlistedProblems(0, { ...phil, units: 19 }).units).toBe('Units must be a whole number from 1 to 18');
    expect(empty().unlistedProblems(0, { ...phil, units: 18 })).toEqual({});
    expect(empty().unlistedProblems(0, { ...phil, units: 1 })).toEqual({});
    expect(full.unitsIn(0)).toBe(14);
    expect(full.unlistedProblems(0, phil)).toEqual({});
    expect(full.unlistedProblems(0, { ...phil, units: 12 }).units).toBe("Year 1 Fall can't have more than 25 units");
    expect(() => full.addUnlistedCourse(0, { ...phil, units: 12 })).toThrow("Year 1 Fall can't have more than 25 units");
  });

  it('can be retaken after it fails, like any course', () => {
    const failed = empty().addUnlistedCourse(1, phil).setStatus(1, phil.name, 'failed');
    expect(failed.unlistedProblems(0, phil).name).toBe('Retake PHIL 26: Ethics after Year 1 Winter, when it was failed');
    const retaken = failed.addCourse(4, phil.name);
    expect(retaken.attempts(phil.name)).toEqual([
      { quarter: 1, status: 'failed' },
      { quarter: 4, status: 'planned' },
    ]);
    expect(retaken.coursesIn(4)[0]).toBeInstanceOf(UnlistedCourse);
  });

  it('matches names ignoring case, so one course is never in the plan twice', () => {
    const plan = empty().addUnlistedCourse(0, { ...phil, name: 'PHIL 26' });
    expect(plan.unlistedProblems(3, { ...phil, name: 'phil 26' }).name).toBe('phil 26 is already in your plan as PHIL 26');
    const failed = plan.setStatus(0, 'PHIL 26', 'failed');
    expect(failed.unlistedProblems(3, { ...phil, name: 'phil 26' }).name).toBe('phil 26 is already in your plan as PHIL 26');
    expect(failed.unlistedProblems(3, { ...phil, name: 'PHIL 26' })).toEqual({});
  });

  it('edits a failed attempt that was retaken, checking units against its own quarter', () => {
    const retaken = empty()
      .addUnlistedCourse(1, { ...phil, units: 5 })
      .setStatus(1, phil.name, 'failed')
      .addCourse(4, phil.name)
      .addCourse(1, 'CSCI 10')
      .addCourse(1, 'CSCI 60');
    expect(retaken.unitsIn(1)).toBe(15);
    // Only its units change, so the retake still fits.
    const edited = retaken.editUnlistedCourse(1, phil.name, { ...phil, units: 8 });
    expect(edited.unitsIn(1)).toBe(18);
    expect(edited.statusIn(1, phil.name)).toBe('failed');
    expect(retaken.unlistedProblems(1, { ...phil, units: 16 }, phil.name).units).toBe("Year 1 Winter can't have more than 25 units");
    // The retake in Year 2 Winter has 5 units of its own, not the 8 the failed attempt has now.
    const full = edited.addCourse(4, 'CSCI 161').addCourse(4, 'CSCI 163');
    expect(full.unitsIn(4)).toBe(15);
    expect(full.unlistedProblems(4, { ...phil, units: 16 }, phil.name).units).toBe("Year 2 Winter can't have more than 25 units");
  });

  it('is edited in place, keeping its status, and checked against the rest of its quarter', () => {
    const plan = empty()
      .addUnlistedCourse(0, phil)
      .addCourse(0, 'CSCI 10')
      .setStatus(0, phil.name, 'completed');
    const edited = plan.editUnlistedCourse(0, phil.name, { name: 'PHIL 6', units: 5, requirementId: null });
    expect(edited.coursesIn(0).map((c) => c.code)).toEqual(['PHIL 6', 'CSCI 10']);
    expect(edited.statusIn(0, 'PHIL 6')).toBe('completed');
    expect(edited.unitsIn(0)).toBe(10);
    // Its own units don't count against it.
    const fuller = plan.addCourse(0, 'CSCI 60').addCourse(0, 'MATH 11');
    expect(fuller.unitsIn(0)).toBe(18);
    expect(fuller.unlistedProblems(0, { ...phil, units: 11 }, phil.name)).toEqual({});
    expect(fuller.unlistedProblems(0, { ...phil, units: 12 }, phil.name).units).toBe(
      "Year 1 Fall can't have more than 25 units",
    );
  });

  it('round-trips through rows, and drops a link to a requirement that is not a Core one', () => {
    const plan = empty().addCourse(0, 'CSCI 10').addUnlistedCourse(0, phil).setStatus(0, phil.name, 'completed');
    const rows = plan.toRows();
    expect(rows).toEqual([
      { code: 'CSCI 10', quarter: 0, status: 'planned' },
      { code: phil.name, quarter: 0, status: 'completed', unlisted: { units: 4, requirementId: 27 } },
    ]);
    expect(DegreePlan.fromRows(rows, catalog).sameAs(plan)).toBe(true);
    expect(plan.sameAs(plan.editUnlistedCourse(0, phil.name, { ...phil, units: 5 }))).toBe(false);
    const loaded = DegreePlan.fromRows(
      [{ ...rows[1], unlisted: { units: 4, requirementId: 2 } }],
      catalog,
      [],
      [ethics, math],
    );
    expect((loaded.coursesIn(0)[0] as UnlistedCourse).requirementId).toBeNull();
  });
});

describe('editing a credit', () => {
  const credit: Credit = { kind: 'ap', description: 'AP Calculus AB', units: 8, requirementId: null, courseCode: 'MATH 11' };

  it('replaces it in place, and does not count it against itself', () => {
    const plan = empty().addCredit(credit).addCredit({ ...credit, description: 'AP Physics', courseCode: null });
    expect(plan.creditProblems(credit, 0)).toEqual({});
    expect(plan.creditProblems(credit, 1).courseCode).toBe('Another credit already counts as MATH 11');
    const edited = plan.replaceCredit(0, { ...credit, description: ' AP Calculus BC ', courseCode: 'MATH 12' });
    expect(edited.credits.map((c) => c.description)).toEqual(['AP Calculus BC', 'AP Physics']);
    expect(edited.isCompleted('MATH 12')).toBe(true);
    expect(edited.isCompleted('MATH 11')).toBe(false);
  });
});
