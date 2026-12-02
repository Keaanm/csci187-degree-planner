// Keaan Mirchandani
// Tests when a plan finishes, and whether it meets every requirement and 175 units.
import { describe, expect, it } from 'vitest';
import { DegreePlan, UNITS_TO_GRADUATE, calendarTerm } from '@/domain/DegreePlan';
import type { Credit } from '@/domain/DegreePlan';
import { DegreeRequirement } from '@/domain/DegreeRequirement';
import { graduationState, requirementCounts } from '@/domain/graduation';
import { catalog } from '../helpers/catalog';

const intro = new DegreeRequirement({ description: 'Intro', courses: ['CSCI 10', 'CSCI 60'], count: 2, programId: 1, requirementId: 1 });
const ethics = new DegreeRequirement({ description: 'Core: Ethics', courses: [], count: 1, programId: 6, programKind: 'core', requirementId: 27 });
const elective = (units: number, requirementId: number | null = null): Credit => ({
  kind: 'elective',
  description: 'Units',
  units,
  requirementId,
  courseCode: null,
});
// 10 units of courses plus 165 of other credit: exactly 175.
const enough = (plan: DegreePlan) =>
  [60, 60, 41].reduce((p, u) => p.addCredit(elective(u)), plan).addCredit(elective(4, 27));

describe('when the plan finishes', () => {
  it('names quarters on the calendar from the fall the student started', () => {
    expect(calendarTerm(2025, 0)).toBe('Fall 2025');
    expect(calendarTerm(2025, 1)).toBe('Winter 2026');
    expect(calendarTerm(2025, 2)).toBe('Spring 2026');
    expect(calendarTerm(2025, 11)).toBe('Spring 2029');
  });

  it("is the last quarter with a course that isn't failed", () => {
    expect(DegreePlan.empty(catalog).lastQuarter()).toBeNull();
    const plan = DegreePlan.empty(catalog).addCourse(1, 'CSCI 10').addCourse(7, 'MATH 11');
    expect(plan.lastQuarter()).toBe(7);
    expect(plan.setStatus(7, 'MATH 11', 'failed').lastQuarter()).toBe(1);
  });
});

describe('meeting everything to graduate', () => {
  const both = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').addCourse(1, 'CSCI 60');

  it('counts courses that are not failed and other credit toward 175 units', () => {
    const plan = enough(both);
    expect(plan.graduationUnits()).toBe(UNITS_TO_GRADUATE);
    expect(plan.completedGraduationUnits()).toBe(165);
    expect(plan.setStatus(1, 'CSCI 60', 'failed').graduationUnits()).toBe(170);
  });

  it('is planned when the whole plan meets every requirement and 175 units', () => {
    expect(enough(both).graduation([intro, ethics])).toBe('planned');
  });

  it('is completed once the completed courses and credit do', () => {
    const plan = enough(both).setStatus(0, 'CSCI 10', 'completed').setStatus(1, 'CSCI 60', 'completed');
    expect(plan.graduation([intro, ethics])).toBe('completed');
  });

  it('is not met with a requirement left, or with fewer than 175 units', () => {
    expect(both.graduation([intro])).toBeNull();
    expect(enough(both).removeCredit(0).graduation([intro, ethics])).toBeNull();
    const noEthics = [60, 60, 41, 4].reduce((p, u) => p.addCredit(elective(u)), both);
    expect(noEthics.graduationUnits()).toBe(UNITS_TO_GRADUATE);
    expect(noEthics.graduation([intro, ethics])).toBeNull();
    // A failed course doesn't meet a requirement or count its units.
    expect(enough(both).setStatus(1, 'CSCI 60', 'failed').graduation([intro, ethics])).toBeNull();
  });

  it('is not met without an emphasis, since the B.S. needs one', () => {
    expect(graduationState(enough(both), [intro, ethics], null)).toBeNull();
    expect(graduationState(enough(both), [intro, ethics], 1)).toBe('planned');
    const done = enough(both).setStatus(0, 'CSCI 10', 'completed').setStatus(1, 'CSCI 60', 'completed');
    expect(graduationState(done, [intro, ethics], null)).toBeNull();
  });
});

describe('requirement counts', () => {
  it('counts choosing an emphasis as one more requirement until one is chosen', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').setStatus(0, 'CSCI 10', 'completed').addCourse(1, 'CSCI 60');
    const progress = plan.requirementProgress([intro, ethics]);
    expect(requirementCounts(progress, null)).toEqual({ completed: 0, covered: 1, total: 3 });
    expect(requirementCounts(progress, 2)).toEqual({ completed: 0, covered: 1, total: 2 });
  });
});

