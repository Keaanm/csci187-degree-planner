import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MAX_UNITS_PER_QUARTER, QUARTER_COUNT, quarterLabel } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import { useConfirmedThrough } from '@/api/queries';

// Adds a course to a quarter the student picks. With `after`, it retakes a course failed in
// that quarter, so it only offers the quarters after it. Confirmed quarters are locked, so
// they're never offered.
export default function AddToPlan({ code, after }: { code: string; after?: number }) {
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
        {after === undefined ? (
          <Button variant="ghost" size="icon" className="size-6" aria-label={`Add ${code} to the plan`}>
            <Plus />
          </Button>
        ) : (
          <Button variant="link" size="sm" className="h-auto p-0 text-xs" aria-label={`Retake ${code}`}>
            Retake
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-64 p-2" align="end">
        <p className="px-2 pb-2 text-sm font-medium">
          {after === undefined ? `Add ${code} to…` : `Retake ${code} in…`}
        </p>
        {quarters.length === 0 && (
          <p className="px-2 pb-1 text-sm text-muted-foreground">There's no quarter left to add it to.</p>
        )}
        <ul className="max-h-72 overflow-y-auto">
          {quarters.map((q) => (
            <li key={q}>
              <button
                type="button"
                className="flex w-full justify-between rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
                onClick={() => add(q)}
              >
                {quarterLabel(q)}
                <span className="text-muted-foreground">
                  {plan.unitsIn(q)}/{MAX_UNITS_PER_QUARTER}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {error && (
          <p className="px-2 pt-2 text-xs text-destructive" role="alert">
            {error}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
