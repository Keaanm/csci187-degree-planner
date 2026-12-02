import { useState } from 'react';
import type { ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { USUAL_UNITS_PER_QUARTER, quarterLabel } from '@/domain/DegreePlan';
import type { DegreePlan } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';

// A "which quarter?" popover opened by `trigger`: `heading`, then `quarters` with their
// units so far. Choosing one saves `choose(quarter)`'s plan and closes it; if `choose`
// throws, its message shows under the list and the popover stays open. `empty` is said
// when there's no quarter to offer.
export default function QuarterPopover({ trigger, heading, quarters, empty, choose, align = 'end' }: {
  trigger: ReactNode;
  heading: string;
  quarters: number[];
  empty: string;
  choose: (quarter: number) => DegreePlan;
  align?: 'start' | 'end';
}) {
  const { plan, changePlan } = usePlan();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');

  function changeOpen(next: boolean) {
    setOpen(next);
    setError('');
  }

  function pick(quarter: number) {
    try {
      changePlan(choose(quarter));
      changeOpen(false);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent className="w-64 p-2" align={align}>
        <p className="px-2 pb-2 text-sm font-medium">{heading}</p>
        {quarters.length === 0 && <p className="px-2 pb-1 text-sm text-muted-foreground">{empty}</p>}
        <ul className="max-h-72 overflow-y-auto">
          {quarters.map((q) => (
            <li key={q}>
              <button
                type="button"
                className="flex w-full justify-between rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
                onClick={() => pick(q)}
              >
                {quarterLabel(q)}
                <span className="text-muted-foreground">
                  {plan.unitsIn(q)}/{USUAL_UNITS_PER_QUARTER}
                  {plan.isOverloaded(q) && ' (overload)'}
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
