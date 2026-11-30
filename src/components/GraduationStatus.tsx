import { GraduationCap } from 'lucide-react';
import { UNITS_TO_GRADUATE, calendarTerm, quarterLabel } from '@/DegreePlan';
import type { DegreePlan } from '@/DegreePlan';
import type { DegreeRequirement } from '@/DegreeRequirement';

// When the plan finishes, and whether it meets every requirement and the units to graduate.
// Not a live region: it changes with every edit, and the summary already says the same.
// `startYear` names quarters on the calendar, when known. `own` is false for a plan someone
// shared, so it says "This student" instead of "You".
export default function GraduationStatus({ plan, requirements, startYear, own = true }: {
  plan: DegreePlan;
  requirements: readonly DegreeRequirement[];
  startYear: number | null;
  own?: boolean;
}) {
  const last = plan.lastQuarter();
  const status = plan.graduation(requirements);
  const units = plan.graduationUnits();
  const uncovered = plan.requirementProgress(requirements).filter((p) => p.state === 'missing').length;
  const when = (q: number) => (startYear !== null ? `${quarterLabel(q)} (${calendarTerm(startYear, q)})` : quarterLabel(q));

  if (status === 'completed') {
    return (
      <p className="flex items-center gap-2 text-sm font-medium text-green-700 dark:text-green-500">
        <GraduationCap className="size-4 shrink-0" />
        {own ? "You've" : 'This student has'} completed every requirement and {UNITS_TO_GRADUATE} units, everything
        needed to graduate.
      </p>
    );
  }
  if (status === 'planned') {
    return (
      <p className="flex items-center gap-2 text-sm font-medium">
        <GraduationCap className="size-4 shrink-0" />
        This plan meets every requirement and {UNITS_TO_GRADUATE} units.
        {last !== null && ` It finishes in ${when(last)}.`}
      </p>
    );
  }
  const missingUnits = Math.max(0, UNITS_TO_GRADUATE - units);
  const short = [
    uncovered > 0 && `${uncovered} requirement${uncovered === 1 ? '' : 's'} not covered`,
    missingUnits > 0 && `${missingUnits} more units needed to reach ${UNITS_TO_GRADUATE}`,
  ].filter(Boolean);
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <GraduationCap className="size-4 shrink-0" />
      {last === null ? 'This plan has no courses yet.' : `This plan's last course is in ${when(last)}.`} Not done yet:{' '}
      {short.join(', and ')}.
    </p>
  );
}
