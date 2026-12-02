import { useState } from 'react';
import { Plus } from 'lucide-react';
import QuarterChoices from '@/components/plan/QuarterChoices';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { QUARTER_COUNT } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import { useConfirmedThrough } from '@/api/queries';
import { TOUCH_TARGET } from '@/lib/touchTarget';

// Adds a course to a quarter the student picks. With `after`, it retakes a course failed in
// that quarter, so it only offers the quarters after it. Confirmed quarters are locked, so
// they're never offered. `label` shows the button as text, like "Add to plan", instead of a "+".
export default function AddToPlan({ code, after, label }: { code: string; after?: number; label?: string }) {
  const { plan, changePlan } = usePlan();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const confirmed = useConfirmedThrough();
  const first = Math.max(after === undefined ? 0 : after + 1, confirmed + 1);
  const quarters = Array.from({ length: QUARTER_COUNT - first }, (_, i) => first + i);

  function changeOpen(next: boolean) {
    setOpen(next);
    setError('');
  }

  function add(quarter: number) {
    try {
      changePlan(plan.addCourse(quarter, code));
      changeOpen(false);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        {after !== undefined ? (
          <Button variant="link" size="sm" className="h-auto p-0 text-xs" aria-label={`Retake ${code}`}>
            Retake
          </Button>
        ) : label ? (
          <Button variant="outline" size="sm">
            <Plus /> {label}
          </Button>
        ) : (
          <Button variant="ghost" size="icon" className={`${TOUCH_TARGET} size-6`} aria-label={`Add ${code} to the plan`}>
            <Plus />
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-64 p-2" align="end">
        <QuarterChoices
          heading={after === undefined ? `Add ${code} to…` : `Retake ${code} in…`}
          quarters={quarters}
          onChoose={add}
          error={error}
        />
      </PopoverContent>
    </Popover>
  );
}
