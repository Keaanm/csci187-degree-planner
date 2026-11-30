import { GraduationCap } from 'lucide-react';
import { UNITS_TO_GRADUATE, calendarTerm, quarterLabel } from '@/DegreePlan';
import { usePlan } from '@/PlanContext';
import { useMe, usePlanRequirements } from '@/queries';

// When the plan finishes, and whether it meets every requirement and the units to graduate.
// Not a live region: it changes with every edit, and the summary already says the same.
export default function GraduationStatus() {
  const requirements = usePlanRequirements();
  const student = useMe();
  const { plan } = usePlan();
  const last = plan.lastQuarter();
  const status = plan.graduation(requirements);
  const units = plan.graduationUnits();
  const uncovered = plan.requirementProgress(requirements).filter((p) => p.state === 'missing').length;
  const when = (q: number) => (student ? `${quarterLabel(q)} (${calendarTerm(student.startYear, q)})` : quarterLabel(q));

  if (status === 'completed') {
    return (
      <p className="flex items-center gap-2 text-sm font-medium text-green-700 dark:text-green-500">
        <GraduationCap className="size-4 shrink-0" />
        You've completed every requirement and {UNITS_TO_GRADUATE} units. You've met everything to graduate.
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
