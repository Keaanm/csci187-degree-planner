// Keaan Mirchandani
// Tests moving a course to another quarter, keeping its status.
import { describe, expect, it } from 'vitest';
import { DegreePlan } from '@/domain/DegreePlan';
import { UnlistedCourse } from '@/domain/UnlistedCourse';
import { catalog } from '../helpers/catalog';

const empty = () => DegreePlan.empty(catalog);

describe('moving a course', () => {
  it('moves it to the other quarter with its status, at the end of that quarter', () => {
    const plan = empty().addCourse(0, 'CSCI 10').setStatus(0, 'CSCI 10', 'completed').addCourse(1, 'CSCI 60');
    const moved = plan.moveCourse(0, 'CSCI 10', 1);
    expect(moved.coursesIn(0)).toEqual([]);
    expect(moved.coursesIn(1).map((c) => c.code)).toEqual(['CSCI 60', 'CSCI 10']);
    expect(moved.statusIn(1, 'CSCI 10')).toBe('completed');
  });

  it("refuses a quarter that's full, and leaves the plan as it was", () => {
    const plan = empty().addCourse(0, 'CSCI 10').addCourse(1, 'CSCI 60').addCourse(1, 'MATH 11').addCourse(1, 'MATH 12');
    expect(plan.unitsIn(1)).toBe(13);
    const full = plan.addCourse(1, 'CSCI 61').addUnlistedCourse(1, { name: 'Overload', units: 5, requirementId: null });
    expect(() => full.moveCourse(0, 'CSCI 10', 1)).toThrow(
      "Year 1 Winter can't have more than 25 units",
    );
    expect(plan.coursesIn(0).map((c) => c.code)).toEqual(['CSCI 10']);
  });

  it('moves a retake, but not a failed attempt that was retaken', () => {
    const plan = empty().addCourse(0, 'CSCI 10').setStatus(0, 'CSCI 10', 'failed').addCourse(2, 'CSCI 10');
    expect(plan.moveCourse(2, 'CSCI 10', 5).attempts('CSCI 10')).toEqual([
      { quarter: 0, status: 'failed' },
      { quarter: 5, status: 'planned' },
    ]);
    expect(() => plan.moveCourse(2, 'CSCI 10', 0)).toThrow('Retake CSCI 10 after Year 1 Fall, when it was failed');
    expect(() => plan.moveCourse(0, 'CSCI 10', 1)).toThrow('CSCI 10 is retaken in Year 1 Spring, so move the retake instead');
  });

  it('moves an unlisted course with its units and Core requirement', () => {
    const plan = empty().addUnlistedCourse(0, { name: 'PHIL 26', units: 4, requirementId: 27 });
    const [course] = plan.moveCourse(0, 'PHIL 26', 4).coursesIn(4);
    expect(course).toBeInstanceOf(UnlistedCourse);
    expect((course as UnlistedCourse).requirementId).toBe(27);
  });

  it("keeps an unlisted retake's own units and requirement when it moves", () => {
    const plan = empty()
      .addUnlistedCourse(0, { name: 'PHIL 26', units: 4, requirementId: 27 })
      .setStatus(0, 'PHIL 26', 'failed')
      .addCourse(3, 'PHIL 26')
      .editUnlistedCourse(3, 'PHIL 26', { name: 'PHIL 26', units: 5, requirementId: null });
    const [moved] = plan.moveCourse(3, 'PHIL 26', 6).coursesIn(6) as UnlistedCourse[];
    expect(moved.units).toBe(5);
    expect(moved.requirementId).toBeNull();
  });

  it('refuses a move to the quarter the course is already in', () => {
    expect(() => empty().addCourse(0, 'CSCI 10').moveCourse(0, 'CSCI 10', 0)).toThrow('CSCI 10 is already in Year 1 Fall');
  });
});

