// Darren Hu
// Tests adding and removing courses in the 4-year plan (DegreePlan.addCourse / removeCourse).
import { describe, expect, it } from 'vitest';
import { DegreePlan, MAX_UNITS_PER_QUARTER } from '@/domain/DegreePlan';
import { catalog } from '../helpers/catalog';

describe('DegreePlan.addCourse and removeCourse', () => {
  it('adds a course to the given quarter', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10');
    expect(plan.coursesIn(0).map((c) => c.code)).toEqual(['CSCI 10']);
    expect(plan.hasCourse('CSCI 10')).toBe(true);
    expect(plan.coursesIn(1)).toEqual([]);
  });

  it('returns a new plan and leaves the original unchanged', () => {
    const original = DegreePlan.empty(catalog);
    const updated = original.addCourse(0, 'CSCI 10');
    expect(updated).not.toBe(original);
    expect(original.hasCourse('CSCI 10')).toBe(false);
    expect(original.coursesIn(0)).toEqual([]);
  });

  it('throws for a course that is not offered', () => {
    expect(() => DegreePlan.empty(catalog).addCourse(0, 'CSCI 999')).toThrow('is not an offered course');
  });

  it('throws when the course is already in the plan, even in another quarter', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10');
    expect(() => plan.addCourse(0, 'CSCI 10')).toThrow('is already in the plan');
    expect(() => plan.addCourse(5, 'CSCI 10')).toThrow('is already in the plan');
  });

  it('allows an overload, up to 25 units in a quarter', () => {
    // CSCI 10 (5) + CSCI 60 (5) + MATH 11 (4) + MATH 12 (4) + 7 = 25 units.
    const plan = DegreePlan.empty(catalog)
      .addCourse(0, 'CSCI 10')
      .addCourse(0, 'CSCI 60')
      .addCourse(0, 'MATH 11')
      .addCourse(0, 'MATH 12')
      .addUnlistedCourse(0, { name: 'Overload', units: 7, requirementId: null });
    expect(plan.unitsIn(0)).toBe(MAX_UNITS_PER_QUARTER);
    expect(plan.isOverloaded(0)).toBe(true);
    // 19 is SCU's usual limit, so it isn't an overload.
    const usual = DegreePlan.empty(catalog).addCourse(1, 'CSCI 10').addUnlistedCourse(1, { name: 'Usual', units: 14, requirementId: null });
    expect(usual.isOverloaded(1)).toBe(false);
    // One unit over it is.
    expect(usual.addUnlistedCourse(1, { name: 'One more', units: 1, requirementId: null }).isOverloaded(1)).toBe(true);
  });

  it('suggests the first quarter that can take a course without an overload', () => {
    // 5 + 5 + 4 + 4 = 18 units in Year 1 Fall, so 4 more would be an overload there.
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').addCourse(0, 'CSCI 60').addCourse(0, 'MATH 11').addCourse(0, 'MATH 12');
    expect(plan.firstWithRoom([0, 1, 2], 4)).toBe(1);
    expect(plan.firstWithRoom([0, 1, 2], 1)).toBe(0);
    // When no quarter has room, the first one is still offered.
    expect(plan.firstWithRoom([0], 4)).toBe(0);
    expect(plan.firstWithRoom([], 4)).toBeUndefined();
  });

  it('knows whether any quarter in a range has courses', () => {
    const plan = DegreePlan.empty(catalog).addCourse(2, 'CSCI 10');
    expect(plan.hasCoursesBetween(0, 1)).toBe(false);
    expect(plan.hasCoursesBetween(0, 2)).toBe(true);
    expect(plan.hasCoursesBetween(3, 2)).toBe(false);
  });

  it('throws when a course would put the quarter over 25 units', () => {
    // CSCI 10 (5) + CSCI 60 (5) + CSCI 161 (5) + 7 = 22 units; adding MATH 11 (4) would make 26.
    const plan = DegreePlan.empty(catalog)
      .addCourse(0, 'CSCI 10')
      .addCourse(0, 'CSCI 60')
      .addCourse(0, 'CSCI 161')
      .addUnlistedCourse(0, { name: 'Overload', units: 7, requirementId: null });
    expect(() => plan.addCourse(0, 'MATH 11')).toThrow("can't have more than 25 units");
    expect(plan.addCourse(1, 'MATH 11').hasCourse('MATH 11')).toBe(true);
  });

  it('throws a RangeError for quarters outside 0 to 11 or not whole numbers', () => {
    const plan = DegreePlan.empty(catalog);
    expect(() => plan.addCourse(-1, 'CSCI 10')).toThrow(RangeError);
    expect(() => plan.addCourse(12, 'CSCI 10')).toThrow(RangeError);
    expect(() => plan.addCourse(1.5, 'CSCI 10')).toThrow(RangeError);
    expect(() => plan.removeCourse(12, 'CSCI 10')).toThrow(RangeError);
  });

  it('accepts the first and last quarters', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').addCourse(11, 'CSCI 187');
    expect(plan.coursesIn(0).map((c) => c.code)).toEqual(['CSCI 10']);
    expect(plan.coursesIn(11).map((c) => c.code)).toEqual(['CSCI 187']);
  });

  it('removes a course and leaves the original plan unchanged', () => {
    const plan = DegreePlan.empty(catalog).addCourse(2, 'MATH 11').addCourse(2, 'CSCI 10');
    const removed = plan.removeCourse(2, 'MATH 11');
    expect(removed.hasCourse('MATH 11')).toBe(false);
    expect(removed.coursesIn(2).map((c) => c.code)).toEqual(['CSCI 10']);
    expect(plan.hasCourse('MATH 11')).toBe(true);
  });

  it('does not throw when removing a course that is not there', () => {
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10');
    expect(() => plan.removeCourse(0, 'MATH 11')).not.toThrow();
    expect(() => plan.removeCourse(3, 'CSCI 10')).not.toThrow();
    expect(plan.removeCourse(0, 'MATH 11').coursesIn(0).map((c) => c.code)).toEqual(['CSCI 10']);
  });
});
