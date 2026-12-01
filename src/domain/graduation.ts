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

// What a year's heading says after its units: "After graduation" once all its quarters are.
export function afterGraduationText(units: number): string {
  return units > 0 ? `After graduation · ${units} units` : 'After graduation';
}
