import type { DegreePlan } from '@/domain/DegreePlan';
import type { DegreeRequirement } from '@/domain/DegreeRequirement';

// The quarter a plan that meets everything to graduate finishes in, or null if it doesn't
// meet everything yet. Quarters after it are "After graduation" instead of looking
// unfinished. Uses the same check as the summary's headline (GraduationStatus).
export function graduationQuarter(
  plan: DegreePlan,
  requirements: readonly DegreeRequirement[],
  hasEmphasis: boolean,
): number | null {
  return plan.graduation(requirements, hasEmphasis) === null ? null : plan.lastQuarter();
}

// Whether a quarter comes after the one the plan finishes in, once the plan meets
// everything to graduate.
export function afterGraduation(
  plan: DegreePlan,
  requirements: readonly DegreeRequirement[],
  hasEmphasis: boolean,
): (quarter: number) => boolean {
  const graduated = graduationQuarter(plan, requirements, hasEmphasis);
  return (quarter) => graduated !== null && quarter > graduated;
}

// What a year's or quarter's heading says once it's after graduation, with its units if it
// has any. `unitsText` is how the heading writes them, like "12/18 units".
export function afterGraduationText(units: number, unitsText = `${units} units`): string {
  return units > 0 ? `After graduation · ${unitsText}` : 'After graduation';
}
