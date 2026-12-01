import { GraduationCap } from 'lucide-react';
import { UNITS_TO_GRADUATE, calendarTerm, quarterLabel } from '@/domain/DegreePlan';
import type { DegreePlan } from '@/domain/DegreePlan';
import type { DegreeRequirement } from '@/domain/DegreeRequirement';
import { graduationState } from '@/domain/graduation';

interface Props {
  plan: DegreePlan;
  requirements: readonly DegreeRequirement[];
  // Names quarters on the calendar, when known.
  startYear: number | null;
  // The plan's emphasis. Without one the plan can't graduate, and choosing one is listed
  // first in what's left.
  emphasisId: number | null;
}

// The headline answer to "am I on track?": when the plan finishes, and what's left to
// graduate (every requirement and 175 units). Not a live region: it changes with every edit.
export default function GraduationStatus(props: Props) {
  return <Headline {...props} met="You've met everything to graduate." />;
}

// The same headline for a plan someone shared, about "this student" instead of "you".
export function SharedGraduationStatus(props: Props) {
  return <Headline {...props} met="This student has met everything to graduate." />;
}

// `met` is what it says once the completed courses and credit meet everything.
function Headline({ plan, requirements, startYear, emphasisId, met }: Props & { met: string }) {
  const last = plan.lastQuarter();
  const status = graduationState(plan, requirements, emphasisId);
  const uncovered = plan.requirementProgress(requirements).filter((p) => p.state === 'missing').length;
  const missingUnits = Math.max(0, UNITS_TO_GRADUATE - plan.graduationUnits());
  const when = (q: number) => (startYear !== null ? `${calendarTerm(startYear, q)} (${quarterLabel(q)})` : quarterLabel(q));

  let headline: string;
  if (status === 'completed') headline = met;
  else if (status === 'planned') {
    headline = `This plan meets everything to graduate${last === null ? '.' : `, finishing in ${when(last)}.`}`;
  } else {
    const left = [
      emphasisId === null && 'an emphasis',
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
