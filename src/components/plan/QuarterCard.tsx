import { useState } from 'react';
import CoursePicker from '@/components/plan/CoursePicker';
import PlannedCourse from '@/components/plan/PlannedCourse';
import UnlistedCourseDialog from '@/components/plan/UnlistedCourseDialog';
import { QuarterFrame } from '@/components/plan/PlanGrid';
import { CardContent } from '@/components/ui/card';
import { afterGraduationText } from '@/domain/graduation';
import { MAX_UNITS_PER_QUARTER, quarterLabel } from '@/domain/DegreePlan';
import type { DegreePlan, PrerequisiteWarning } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import { useConfirmedThrough } from '@/api/queries';

// `afterGraduation` is for a quarter after the plan meets everything to graduate: it's
// muted and says so instead of "0/18 units", but courses can still be added.
export default function QuarterCard({ quarter, warnings, afterGraduation = false }: {
  quarter: number;
  warnings: PrerequisiteWarning[];
  afterGraduation?: boolean;
}) {
  const { plan, changePlan } = usePlan();
  // A confirmed quarter is the same in every plan, so it can't be changed here.
  const locked = quarter <= useConfirmedThrough();
  // The error belongs to the plan it happened on, so any later change clears it.
  const [error, setError] = useState<{ plan: DegreePlan; message: string } | null>(null);
  // The name to start an unlisted course with, while its form is open.
  const [addingUnlisted, setAddingUnlisted] = useState<string | null>(null);

  function add(code: string) {
    try {
      changePlan(plan.addCourse(quarter, code));
    } catch (e) {
      setError({ plan, message: (e as Error).message });
    }
  }

  const units = plan.unitsIn(quarter);
  const unitsText = `${units}/${MAX_UNITS_PER_QUARTER} units`;
  const detail = (
    <>
      {locked && 'Confirmed · '}
      {afterGraduation ? afterGraduationText(units, unitsText) : unitsText}
    </>
  );

  return (
    <QuarterFrame quarter={quarter} detail={detail} afterGraduation={afterGraduation} className="gap-3">
      <CardContent className="flex flex-1 flex-col gap-2 px-3">
        <ul className="space-y-1.5">
          {plan.coursesIn(quarter).map((c) => (
            <PlannedCourse
              key={c.code}
              course={c}
              quarter={quarter}
              warning={warnings.find((w) => w.quarter === quarter && w.course.code === c.code)}
              locked={locked}
            />
          ))}
        </ul>
        {/* mt-auto lines the pickers up across a row. */}
        <div className="mt-auto space-y-2">
          {!locked && (
            <CoursePicker label={`Add a course to ${quarterLabel(quarter)}`} onPick={add} onAddUnlisted={setAddingUnlisted} />
          )}
          {error?.plan === plan && (
            <p className="text-xs text-destructive" role="alert">
              {error.message}
            </p>
          )}
        </div>
      </CardContent>
      {addingUnlisted !== null && (
        <UnlistedCourseDialog quarter={quarter} name={addingUnlisted} onClose={() => setAddingUnlisted(null)} />
      )}
    </QuarterFrame>
  );
}
