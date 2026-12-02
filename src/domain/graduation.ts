import type { DegreePlan, RequirementProgress } from '@/domain/DegreePlan';
import type { DegreeRequirement } from '@/domain/DegreeRequirement';

// Whether the plan meets everything to graduate (see DegreePlan.graduation), for a plan
// with the emphasis `emphasisId`. The B.S. needs an emphasis, so a plan without one
// (`emphasisId` null) never does.
export function graduationState(
  plan: DegreePlan,
  requirements: readonly DegreeRequirement[],
  emphasisId: number | null,
): 'completed' | 'planned' | null {
  return emphasisId === null ? null : plan.graduation(requirements);
}

// The quarter a plan that meets everything to graduate finishes in, or null if it doesn't
// meet everything yet. Quarters after it are "After graduation" instead of looking
// unfinished. Uses the same check as the summary's headline (GraduationStatus).
export function graduationQuarter(
  plan: DegreePlan,
  requirements: readonly DegreeRequirement[],
  emphasisId: number | null,
): number | null {
  return graduationState(plan, requirements, emphasisId) === null ? null : plan.lastQuarter();
}

// Whether a quarter comes after the one the plan finishes in, once the plan meets
// everything to graduate.
export function afterGraduation(
  plan: DegreePlan,
  requirements: readonly DegreeRequirement[],
  emphasisId: number | null,
): (quarter: number) => boolean {
  const graduated = graduationQuarter(plan, requirements, emphasisId);
  return (quarter) => graduated !== null && quarter > graduated;
}

// What a year's or quarter's heading says once it's after graduation, with its units if it
// has any. `unitsText` is how the heading writes them, like "12/19 units".
export function afterGraduationText(units: number, unitsText = `${units} units`): string {
  return units > 0 ? `After graduation · ${unitsText}` : 'After graduation';
}

// How many of a plan's requirements are completed and covered, out of how many. The B.S.
// needs an emphasis, so a plan without one (`emphasisId` null) has one more requirement,
// not yet met: choosing it. Once chosen, its own requirements are in `progress` instead.
export function requirementCounts(
  progress: readonly RequirementProgress[],
  emphasisId: number | null,
): { completed: number; covered: number; total: number } {
  return {
    completed: progress.filter((p) => p.state === 'completed').length,
    covered: progress.filter((p) => p.state === 'planned').length,
    total: progress.length + (emphasisId === null ? 1 : 0),
  };
}
