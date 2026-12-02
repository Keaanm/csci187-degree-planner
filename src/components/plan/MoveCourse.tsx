import { useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import QuarterChoices from '@/components/plan/QuarterChoices';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { QUARTER_COUNT, quarterLabel } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import { useConfirmedThrough } from '@/api/queries';

// Moves a course from `quarter` to another quarter the student picks, keeping its status.
// Confirmed quarters are locked, so they're never offered.
export default function MoveCourse({ code, quarter }: { code: string; quarter: number }) {
  const { plan, changePlan } = usePlan();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const first = useConfirmedThrough() + 1;
  const quarters = Array.from({ length: QUARTER_COUNT - first }, (_, i) => first + i).filter((q) => q !== quarter);

  function changeOpen(next: boolean) {
    setOpen(next);
    setError('');
  }

  function move(to: number) {
    try {
      changePlan(plan.moveCourse(quarter, code, to));
      changeOpen(false);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 gap-1 px-1 text-xs text-muted-foreground has-[>svg]:px-1"
          aria-label={`Move ${code} from ${quarterLabel(quarter)}`}
        >
          <ArrowRightLeft className="size-3.5" /> Move
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-2" align="start">
        <QuarterChoices heading={`Move ${code} to…`} quarters={quarters} onChoose={move} error={error} />
      </PopoverContent>
    </Popover>
  );
}
