// Keaan Mirchandani
// Tests the plan summary's headline: what's left to graduate, including an emphasis.
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import GraduationStatus from '@/components/plan/GraduationStatus';
import { DegreePlan } from '@/domain/DegreePlan';
import type { Credit } from '@/domain/DegreePlan';
import { DegreeRequirement } from '@/domain/DegreeRequirement';
import { catalog } from '../helpers/catalog';

const intro = new DegreeRequirement({ description: 'Intro', courses: ['CSCI 10', 'CSCI 60'], count: 2, programId: 1, requirementId: 1 });
const elective = (units: number): Credit => ({
  kind: 'elective',
  description: 'Units',
  units,
  requirementId: null,
  courseCode: null,
});
// Both intro courses in Year 1, plus enough other credit for 175 units.
const plan = [60, 60, 45].reduce(
  (p, u) => p.addCredit(elective(u)),
  DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').addCourse(1, 'CSCI 60'),
);

afterEach(cleanup);

describe('the graduation headline', () => {
  it('says the plan meets everything once it has an emphasis', () => {
    render(<GraduationStatus plan={plan} requirements={[intro]} startYear={2025} emphasisId={1} />);
    expect(screen.getByText('This plan meets everything to graduate, finishing in Winter 2026 (Year 1 Winter).')).toBeTruthy();
  });

  it('lists choosing an emphasis first in what is left, since the B.S. needs one', () => {
    render(<GraduationStatus plan={plan} requirements={[intro]} startYear={2025} emphasisId={null} />);
    expect(screen.getByText('Finishes Winter 2026 (Year 1 Winter) · an emphasis to go')).toBeTruthy();
  });

  it('joins three things left with commas and "and"', () => {
    const empty = DegreePlan.empty(catalog);
    render(<GraduationStatus plan={empty} requirements={[intro]} startYear={2025} emphasisId={null} />);
    expect(screen.getByText('No courses yet · an emphasis, 1 requirement and 175 units to go')).toBeTruthy();
  });
});
