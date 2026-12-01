import { GraduationCap } from 'lucide-react';
import { UNITS_TO_GRADUATE, calendarTerm, quarterLabel } from '@/domain/DegreePlan';
import type { DegreePlan } from '@/domain/DegreePlan';
import type { DegreeRequirement } from '@/domain/DegreeRequirement';

// The headline answer to "am I on track?": when the plan finishes, and what's left to
// graduate (every requirement and 175 units). Not a live region: it changes with every edit.
// `startYear` names quarters on the calendar, when known. `own` is false for a plan someone
// shared, so it says "This student" instead of "You". Without an emphasis (`hasEmphasis`
// false) the plan can't graduate, and choosing one is listed first in what's left.
export default function GraduationStatus({ plan, requirements, startYear, hasEmphasis, own = true }: {
  plan: DegreePlan;
  requirements: readonly DegreeRequirement[];
  startYear: number | null;
  hasEmphasis: boolean;
  own?: boolean;
}) {
  const last = plan.lastQuarter();
  const status = plan.graduation(requirements, hasEmphasis);
  const uncovered = plan.requirementProgress(requirements).filter((p) => p.state === 'missing').length;
  const missingUnits = Math.max(0, UNITS_TO_GRADUATE - plan.graduationUnits());
  const when = (q: number) => (startYear !== null ? `${calendarTerm(startYear, q)} (${quarterLabel(q)})` : quarterLabel(q));

  let headline: string;
  if (status === 'completed') headline = `${own ? "You've" : 'This student has'} met everything to graduate.`;
  else if (status === 'planned') {
    headline = `This plan meets everything to graduate${last === null ? '.' : `, finishing in ${when(last)}.`}`;
  } else {
    const left = [
      !hasEmphasis && 'an emphasis',
      uncovered > 0 && `${uncovered} requirement${uncovered === 1 ? '' : 's'}`,
      missingUnits > 0 && `${missingUnits} units`,
    ].filter((item): item is string => Boolean(item));
    headline = `${last === null ? 'No courses yet' : `Finishes ${when(last)}`} · ${listOf(left)} to go`;
  }
  const done = status !== null;
  return (
    <p className={`flex items-start gap-2 font-semibold ${done ? 'text-green-700 dark:text-green-500' : ''}`}>
      <GraduationCap className="mt-0.5 size-5 shrink-0" />
      {headline}
    </p>
  );
}

// "a", "a and b", "a, b and c".
function listOf(items: string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}
