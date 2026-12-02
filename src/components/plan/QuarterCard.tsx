import { useState } from 'react';
import CoursePicker from '@/components/plan/CoursePicker';
import PlannedCourse from '@/components/plan/PlannedCourse';
import type { Removal } from '@/components/plan/PlannedCourse';
import UnlistedCourseDialog from '@/components/plan/UnlistedCourseDialog';
import { QuarterFrame } from '@/components/plan/PlanGrid';
import { Button } from '@/components/ui/button';
import { CardContent } from '@/components/ui/card';
import { afterGraduationText } from '@/domain/graduation';
import { USUAL_UNITS_PER_QUARTER, quarterLabel } from '@/domain/DegreePlan';
import type { DegreePlan, PrerequisiteWarning } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import { useConfirmedThrough, useMe } from '@/api/queries';

// `afterGraduation` is for a quarter after the plan meets everything to graduate: it's
// muted and says so instead of "0/19 units", but courses can still be added.
export default function QuarterCard({ quarter, warnings, afterGraduation = false }: {
  quarter: number;
  warnings: PrerequisiteWarning[];
  afterGraduation?: boolean;
}) {
  const { plan, changePlan } = usePlan();
  // A confirmed quarter is the same in every plan, so it can't be changed here.
  const locked = quarter <= useConfirmedThrough();
  const startYear = useMe()?.startYear ?? null;
  // The error belongs to the plan it happened on, so any later change clears it.
  const [error, setError] = useState<{ plan: DegreePlan; message: string } | null>(null);
  // The name to start an unlisted course with, while its form is open.
  const [addingUnlisted, setAddingUnlisted] = useState<string | null>(null);
  // The last course removed here, offered back while nothing else has changed since and the
  // quarter isn't confirmed (another tab can confirm it).
  const [removed, setRemoved] = useState<Removal | null>(null);
  const undoable = !locked && removed !== null && removed.after === plan ? removed : null;
  // Once the quarter is confirmed, the removal is final, even if it's unlocked later.
  if (locked && removed !== null) setRemoved(null);
  const addLabel = `Add a course to ${quarterLabel(quarter)}`;

  function undo(removal: Removal) {
    changePlan(removal.before);
    // The Undo button goes with the message, so focus moves to the quarter's "Add course"
    // instead of falling back to the top of the page.
    setTimeout(() => document.querySelector<HTMLElement>(`[aria-label="${addLabel}"]`)?.focus());
  }

  function add(code: string) {
    try {
      changePlan(plan.addCourse(quarter, code));
    } catch (e) {
      setError({ plan, message: (e as Error).message });
    }
  }

  const units = plan.unitsIn(quarter);
  // Over SCU's usual limit is an overload: allowed, since students can get one approved, but
  // flagged so it isn't a surprise.
  const overload = units > USUAL_UNITS_PER_QUARTER;
  const unitsText = `${units}/${USUAL_UNITS_PER_QUARTER} units${overload ? ' (overload)' : ''}`;
  const detail = (
    <>
      {locked && 'Confirmed · '}
      <span className={overload ? 'text-amber-700 dark:text-amber-500' : undefined}>
        {afterGraduation ? afterGraduationText(units, unitsText) : unitsText}
      </span>
    </>
  );

  return (
    <QuarterFrame
      quarter={quarter}
      startYear={startYear}
      detail={detail}
      afterGraduation={afterGraduation}
      className="gap-3"
    >
      <CardContent className="flex flex-1 flex-col gap-2 px-3">
        <ul className="space-y-1.5">
          {plan.coursesIn(quarter).map((c) => (
            <PlannedCourse
              key={c.code}
              course={c}
              quarter={quarter}
              warning={warnings.find((w) => w.quarter === quarter && w.course.code === c.code)}
              locked={locked}
              onRemove={setRemoved}
            />
          ))}
        </ul>
        {/* mt-auto lines the pickers up across a row. */}
        <div className="mt-auto space-y-2">
          {/* Screen readers hear "Removed …" from a live region that's always there, which
              takes no space while empty; the visible line has the Undo button. */}
          <p className="sr-only" role="status">
            {undoable && `Removed ${undoable.code}.`}
          </p>
          {undoable && (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              Removed {undoable.code}.
              <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => undo(undoable)}>
                Undo
              </Button>
            </p>
          )}
          {!locked && (
            <CoursePicker label={addLabel} onPick={add} onAddUnlisted={setAddingUnlisted} />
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
