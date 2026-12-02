// Keaan Mirchandani
// Tests failed courses and retakes in the plan, with the same retake rule as the server.
import { describe, expect, it } from 'vitest';
import { DegreePlan } from '@/domain/DegreePlan';
import { DegreeRequirement } from '@/domain/DegreeRequirement';
import { catalog } from '../helpers/catalog';

const intro = new DegreeRequirement({ description: 'Intro', courses: ['CSCI 10', 'CSCI 60'] });
const failed10 = () => DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').setStatus(0, 'CSCI 10', 'failed');

describe('failed courses', () => {
  it('marks one attempt failed, so it no longer counts toward requirements or units', () => {
    const plan = failed10().addCourse(1, 'CSCI 60').setStatus(1, 'CSCI 60', 'completed');
    expect(plan.statusIn(0, 'CSCI 10')).toBe('failed');
    expect(plan.hasCourse('CSCI 10')).toBe(false);
    expect(plan.isCompleted('CSCI 10')).toBe(false);
    expect(plan.courseCodes()).toEqual(['CSCI 60']);
    expect(plan.completedCodes()).toEqual(['CSCI 60']);
    expect(plan.completedUnits()).toBe(5);
    expect(plan.totalUnits()).toBe(5);
    expect(plan.requirementStatus([intro])[0].missing).toEqual(['CSCI 10']);
  });

  it("still counts a failed course toward its quarter's units", () => {
    const plan = failed10();
    expect(plan.unitsIn(0)).toBe(5);
    const full = ['CSCI 60', 'MATH 11', 'MATH 12', 'CSCI 161'].reduce((p, code) => p.addCourse(0, code), plan);
    expect(() => full.addCourse(0, 'MATH 13')).toThrow("Year 1 Fall can't have more than 25 units");
  });

  it("doesn't meet a prerequisite, and gets no prerequisite warning of its own", () => {
    const plan = DegreePlan.empty(catalog)
      .addCourse(0, 'CSCI 10')
      .addCourse(1, 'CSCI 60')
      .setStatus(1, 'CSCI 60', 'failed')
      .addCourse(2, 'CSCI 61');
    expect(plan.prerequisiteWarnings().map((w) => [w.course.code, w.quarter])).toEqual([['CSCI 61', 2]]);
    const warned = DegreePlan.empty(catalog).addCourse(0, 'CSCI 60').setStatus(0, 'CSCI 60', 'failed');
    expect(warned.prerequisiteWarnings()).toEqual([]);
  });

  it('goes back to planned or completed when nothing retakes it', () => {
    expect(failed10().setStatus(0, 'CSCI 10', 'planned').hasCourse('CSCI 10')).toBe(true);
    expect(failed10().setStatus(0, 'CSCI 10', 'completed').isCompleted('CSCI 10')).toBe(true);
  });

  it("throws for a course that isn't in that quarter", () => {
    expect(() => failed10().statusIn(1, 'CSCI 10')).toThrow('CSCI 10 is not in Year 1 Winter');
    expect(() => failed10().setStatus(1, 'CSCI 10', 'failed')).toThrow('CSCI 10 is not in Year 1 Winter');
  });
});

describe('retakes', () => {
  it('adds a failed course again in a later quarter', () => {
    const plan = failed10().addCourse(2, 'CSCI 10');
    expect(plan.attempts('CSCI 10')).toEqual([
      { quarter: 0, status: 'failed' },
      { quarter: 2, status: 'planned' },
    ]);
    expect(plan.hasCourse('CSCI 10')).toBe(true);
    expect(plan.courseCodes()).toEqual(['CSCI 10']);
    expect(plan.unitsIn(0) + plan.unitsIn(2)).toBe(10);
    expect(plan.totalUnits()).toBe(5);
  });

  it("only retakes after a failed attempt, and only in a later quarter", () => {
    const planned = DegreePlan.empty(catalog).addCourse(1, 'CSCI 10');
    expect(() => planned.addCourse(3, 'CSCI 10')).toThrow('CSCI 10 is already in the plan');
    expect(() => planned.setStatus(1, 'CSCI 10', 'completed').addCourse(3, 'CSCI 10')).toThrow('CSCI 10 is already in the plan');
    const failed = planned.setStatus(1, 'CSCI 10', 'failed');
    expect(() => failed.addCourse(1, 'CSCI 10')).toThrow('Retake CSCI 10 after Year 1 Winter, when it was failed');
    expect(() => failed.addCourse(0, 'CSCI 10')).toThrow('Retake CSCI 10 after Year 1 Winter, when it was failed');
  });

  it('keeps a retaken attempt failed until the retake is removed', () => {
    const plan = failed10().addCourse(2, 'CSCI 10');
    for (const status of ['planned', 'completed'] as const) {
      expect(() => plan.setStatus(0, 'CSCI 10', status)).toThrow(
        'CSCI 10 is retaken in Year 1 Spring, so this attempt stays failed',
      );
    }
    expect(plan.setStatus(0, 'CSCI 10', 'failed')).toBe(plan);
    expect(plan.removeCourse(2, 'CSCI 10').setStatus(0, 'CSCI 10', 'planned').hasCourse('CSCI 10')).toBe(true);
  });

  it('can fail a retake and take it a third time', () => {
    const plan = failed10().addCourse(2, 'CSCI 10').setStatus(2, 'CSCI 10', 'failed').addCourse(4, 'CSCI 10');
    expect(plan.attempts('CSCI 10').map((a) => a.status)).toEqual(['failed', 'failed', 'planned']);
  });

  it('changes the status of the retake while the failed attempt stays failed', () => {
    const plan = failed10().addCourse(2, 'CSCI 10').setStatus(2, 'CSCI 10', 'completed');
    expect(plan.attempts('CSCI 10').map((a) => a.status)).toEqual(['failed', 'completed']);
    expect(plan.isCompleted('CSCI 10')).toBe(true);
    expect(plan.setStatus(2, 'CSCI 10', 'planned').attempts('CSCI 10').map((a) => a.status)).toEqual(['failed', 'planned']);
  });

  it('removing the failed attempt keeps the retake and its status', () => {
    const plan = failed10().addCourse(2, 'CSCI 10').setStatus(2, 'CSCI 10', 'completed').removeCourse(0, 'CSCI 10');
    expect(plan.attempts('CSCI 10')).toEqual([{ quarter: 2, status: 'completed' }]);
  });

  it('meets a later prerequisite once the retake is passed', () => {
    const plan = failed10().addCourse(1, 'CSCI 10').setStatus(1, 'CSCI 10', 'completed').addCourse(2, 'CSCI 60');
    expect(plan.prerequisiteWarnings()).toEqual([]);
  });
});

describe('saving retakes', () => {
  it('sends one row per attempt with its status, and loads them back in any order', () => {
    const plan = failed10().addCourse(2, 'CSCI 10').setStatus(2, 'CSCI 10', 'completed');
    const rows = plan.toRows();
    expect(rows).toEqual([
      { code: 'CSCI 10', quarter: 0, status: 'failed' },
      { code: 'CSCI 10', quarter: 2, status: 'completed' },
    ]);
    const loaded = DegreePlan.fromRows([...rows].reverse(), catalog);
    expect(loaded.sameAs(plan)).toBe(true);
  });

  it("skips a saved retake that breaks the rule", () => {
    const loaded = DegreePlan.fromRows(
      [
        { code: 'CSCI 10', quarter: 0, status: 'completed' },
        { code: 'CSCI 10', quarter: 2, status: 'planned' },
      ],
      catalog,
    );
    expect(loaded.toRows()).toEqual([{ code: 'CSCI 10', quarter: 0, status: 'completed' }]);
  });
});

describe('taking the confirmed past from the server', () => {
  const server = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').setStatus(0, 'CSCI 10', 'completed');

  it("uses the server's courses in confirmed quarters and keeps edits to later ones", () => {
    const edited = DegreePlan.empty(catalog).addCourse(0, 'MATH 11').addCourse(3, 'CSCI 60');
    expect(edited.withPastFrom(server, 0).toRows()).toEqual([
      { code: 'CSCI 10', quarter: 0, status: 'completed' },
      { code: 'CSCI 60', quarter: 3, status: 'planned' },
    ]);
  });

  it('keeps a changed result, since results in confirmed quarters can still change', () => {
    const failed = server.setStatus(0, 'CSCI 10', 'failed');
    expect(failed.withPastFrom(server, 0).statusIn(0, 'CSCI 10')).toBe('failed');
  });

  it('changes nothing before any quarter is confirmed, or when the past already matches', () => {
    const edited = DegreePlan.empty(catalog).addCourse(0, 'MATH 11');
    expect(edited.withPastFrom(server, -1)).toBe(edited);
    expect(server.withPastFrom(server, 0)).toBe(server);
  });
});
