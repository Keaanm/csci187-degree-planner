import { ArrowRightLeft } from 'lucide-react';
import QuarterPopover from '@/components/plan/QuarterPopover';
import { Button } from '@/components/ui/button';
import { quarterLabel, quartersFrom } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import { useConfirmedThrough } from '@/api/queries';

// Moves a course from `quarter` to another quarter the student picks, keeping its status.
// Confirmed quarters are locked, so they're never offered.
export default function MoveCourse({ code, quarter }: { code: string; quarter: number }) {
  const { plan } = usePlan();
  const quarters = quartersFrom(useConfirmedThrough() + 1).filter((q) => q !== quarter);
  return (
    <QuarterPopover
      trigger={
        <Button
          variant="ghost"
          size="sm"
          className="h-6 gap-1 px-1 text-xs text-muted-foreground has-[>svg]:px-1"
          aria-label={`Move ${code} from ${quarterLabel(quarter)}`}
        >
          <ArrowRightLeft className="size-3.5" /> Move
        </Button>
      }
      heading={`Move ${code} to…`}
      quarters={quarters}
      empty="There's no other open quarter to move it to."
      choose={(to) => plan.moveCourse(quarter, code, to)}
      align="start"
    />
  );
}
