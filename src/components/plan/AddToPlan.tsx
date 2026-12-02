import type { ReactElement } from 'react';
import { Plus } from 'lucide-react';
import QuarterPopover from '@/components/plan/QuarterPopover';
import { Button } from '@/components/ui/button';
import { quartersFrom } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import { useConfirmedThrough } from '@/api/queries';
import { TOUCH_TARGET } from '@/lib/touchTarget';

// Adds a course to a quarter the student picks. With `after`, it retakes a course failed in
// that quarter, so it only offers the quarters after it. Confirmed quarters are locked, so
// they're never offered. `trigger` replaces the button that opens it (a "+", or "Retake"
// with `after`).
export default function AddToPlan({ code, after, trigger }: { code: string; after?: number; trigger?: ReactElement }) {
  const { plan } = usePlan();
  const first = Math.max(after === undefined ? 0 : after + 1, useConfirmedThrough() + 1);
  const defaultTrigger =
    after === undefined ? (
      <Button variant="ghost" size="icon" className={`${TOUCH_TARGET} size-6`} aria-label={`Add ${code} to the plan`}>
        <Plus />
      </Button>
    ) : (
      <Button variant="link" size="sm" className="h-auto p-0 text-xs" aria-label={`Retake ${code}`}>
        Retake
      </Button>
    );
  return (
    <QuarterPopover
      trigger={trigger ?? defaultTrigger}
      heading={after === undefined ? `Add ${code} to…` : `Retake ${code} in…`}
      quarters={quartersFrom(first)}
      empty="There's no quarter left to add it to."
      choose={(quarter) => plan.addCourse(quarter, code)}
    />
  );
}
