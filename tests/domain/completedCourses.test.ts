// Keaan Mirchandani
// Tests completed courses: marking them, units, requirement status, and requirement progress.
import { describe, expect, it } from 'vitest';
import { DegreePlan } from '@/domain/DegreePlan';
import { DegreeRequirement } from '@/domain/DegreeRequirement';
import { catalog } from '../helpers/catalog';

const intro = new DegreeRequirement({ description: 'Intro', courses: ['CSCI 10', 'CSCI 60'] });

describe('DegreePlan completed courses', () => {
  it('starts with no completed courses', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10');
    expect(plan.isCompleted('CSCI 10')).toBe(false);
    expect(plan.completedCodes()).toEqual([]);
    expect(plan.completedUnits()).toBe(0);
  });

  it('marks a course in the plan as completed without changing the original plan', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10');
    const marked = plan.setStatus(0, 'CSCI 10', 'completed');
    expect(marked.isCompleted('CSCI 10')).toBe(true);
    expect(plan.isCompleted('CSCI 10')).toBe(false);
  });

  it('refuses to mark a course that is not in that quarter', () => {
    expect(() => DegreePlan.empty(catalog).setStatus(0, 'CSCI 10', 'completed')).toThrow('CSCI 10 is not in Year 1 Fall');
  });

  it('marks a completed course as planned again', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').setStatus(0, 'CSCI 10', 'completed').setStatus(0, 'CSCI 10', 'planned');
    expect(plan.isCompleted('CSCI 10')).toBe(false);
  });

  it('keeps completed courses when other courses are added', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').setStatus(0, 'CSCI 10', 'completed').addCourse(1, 'CSCI 60');
    expect(plan.isCompleted('CSCI 10')).toBe(true);
    expect(plan.isCompleted('CSCI 60')).toBe(false);
  });

  it('forgets that a removed course was completed, even if it is added back', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').setStatus(0, 'CSCI 10', 'completed').removeCourse(0, 'CSCI 10');
    expect(plan.isCompleted('CSCI 10')).toBe(false);
    expect(plan.addCourse(0, 'CSCI 10').isCompleted('CSCI 10')).toBe(false);
  });

  it('counts only completed courses toward completed units', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').addCourse(0, 'MATH 11').setStatus(0, 'CSCI 10', 'completed');
    expect(plan.totalUnits()).toBe(9);
    expect(plan.completedUnits()).toBe(5);
  });

  it('counts only completed courses in completed requirement status', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').addCourse(1, 'CSCI 60').setStatus(0, 'CSCI 10', 'completed');
    expect(plan.requirementStatus([intro])[0].satisfied).toBe(true);
    const [completed] = plan.completedRequirementStatus([intro]);
    expect(completed.satisfied).toBe(false);
    expect(completed.missing).toEqual(['CSCI 60']);
  });

  it('satisfies a requirement once all of its courses are completed', () => {
    const plan = DegreePlan.empty(catalog)
      .addCourse(0, 'CSCI 10')
      .addCourse(1, 'CSCI 60')
      .setStatus(0, 'CSCI 10', 'completed')
      .setStatus(1, 'CSCI 60', 'completed');
    expect(plan.completedRequirementStatus([intro])[0].satisfied).toBe(true);
  });
});

describe('DegreePlan.requirementProgress', () => {
  const stateOf = (plan: DegreePlan) => plan.requirementProgress([intro])[0];

  it('is missing when the plan does not cover the requirement', () => {
    const progress = stateOf(DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').setStatus(0, 'CSCI 10', 'completed'));
    expect(progress.state).toBe('missing');
    expect(progress.missing).toEqual(['CSCI 60']);
    expect(progress.stillNeeded).toBe(1);
  });

  it('is planned when the plan covers it but not every course is completed', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').addCourse(1, 'CSCI 60').setStatus(0, 'CSCI 10', 'completed');
    expect(stateOf(plan).state).toBe('planned');
  });

  it('is completed when the completed courses meet it', () => {
    const plan = DegreePlan.empty(catalog)
      .addCourse(0, 'CSCI 10')
      .addCourse(1, 'CSCI 60')
      .setStatus(0, 'CSCI 10', 'completed')
      .setStatus(1, 'CSCI 60', 'completed');
    expect(stateOf(plan).state).toBe('completed');
  });
});

describe('completed and planned units (completedGraduationUnits, graduationUnits)', () => {
  it('splits the units into completed and the whole plan', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').addCourse(1, 'CSCI 60').setStatus(0, 'CSCI 10', 'completed');
    expect(plan.completedGraduationUnits()).toBe(5);
    expect(plan.graduationUnits()).toBe(10);
  });

  it('counts courses that no requirement lists, since every unit counts toward graduating', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSEN 10').setStatus(0, 'CSEN 10', 'completed');
    expect(plan.completedGraduationUnits()).toBe(catalog.find((c) => c.code === 'CSEN 10')?.units);
  });

  it('completes a choose-N requirement once enough of its courses are completed', () => {
    const science = new DegreeRequirement({ description: 'Science', courses: ['PHYS 31', 'CHEM 11'], count: 1 });
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CHEM 11').addCourse(1, 'PHYS 31').setStatus(1, 'PHYS 31', 'completed');
    const [progress] = plan.requirementProgress([science]);
    expect(progress.state).toBe('completed');
    expect(progress.stillNeeded).toBe(0);
  });
});

describe('DegreePlan rows for the API', () => {
  it('is the same as another plan with the same courses, quarters and completed marks', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10');
    expect(plan.sameAs(DegreePlan.empty(catalog).addCourse(0, 'CSCI 10'))).toBe(true);
    expect(plan.sameAs(plan.setStatus(0, 'CSCI 10', 'completed'))).toBe(false);
    expect(plan.sameAs(DegreePlan.empty(catalog).addCourse(1, 'CSCI 10'))).toBe(false);
    expect(plan.addCourse(0, 'MATH 11').removeCourse(0, 'MATH 11').sameAs(plan)).toBe(true);
  });

  it('turns the plan into one row per course with its quarter and status', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').addCourse(4, 'CSCI 60').setStatus(0, 'CSCI 10', 'completed');
    expect(plan.toRows()).toEqual([
      { code: 'CSCI 10', quarter: 0, status: 'completed' },
      { code: 'CSCI 60', quarter: 4, status: 'planned' },
    ]);
  });

  it('gives back the same plan from its rows', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').addCourse(4, 'CSCI 60').setStatus(0, 'CSCI 10', 'completed');
    const rebuilt = DegreePlan.fromRows(plan.toRows(), catalog);
    expect(rebuilt.toRows()).toEqual(plan.toRows());
  });

  it('skips rows that are not offered courses or are in an invalid quarter', () => {
    const plan = DegreePlan.fromRows([
      { code: 'CSCI 999', quarter: 0, status: 'completed' },
      { code: 'CSCI 10', quarter: 12, status: 'planned' },
      { code: 'MATH 11', quarter: 1, status: 'completed' },
    ], catalog);
    expect(plan.toRows()).toEqual([{ code: 'MATH 11', quarter: 1, status: 'completed' }]);
  });
});
