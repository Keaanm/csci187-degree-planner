import FinishedQuarters from '@/components/plan/FinishedQuarters';
import GraduationStatus from '@/components/plan/GraduationStatus';
import { Card, CardContent } from '@/components/ui/card';
import { UNITS_TO_GRADUATE } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import { usePlans } from '@/state/PlansContext';
import { useMe, usePlanRequirements } from '@/api/queries';

// Am I on track? The headline says what's left, and one bar shows units out of the 175
// needed to graduate: completed (with other credit), then planned. Below them, finished
// quarters to confirm.
export default function PlanSummary() {
  const requirements = usePlanRequirements();
  const { plan } = usePlan();
  const { openPlan } = usePlans();
  const student = useMe();
  const completed = plan.graduationUnits(true);
  const planned = plan.graduationUnits() - completed;
  const toGo = Math.max(0, UNITS_TO_GRADUATE - completed - planned);
  const percent = (n: number) => `${Math.min(100, (n / UNITS_TO_GRADUATE) * 100)}%`;
  const empty = plan.toRows().length === 0 && plan.credits.length === 0;

  return (
    <Card className="gap-3 py-4">
      <CardContent className="space-y-3">
        <GraduationStatus
          plan={plan}
          requirements={requirements}
          startYear={student?.startYear ?? null}
          hasEmphasis={openPlan.programId !== null}
        />
        <div
          className="flex h-2.5 overflow-hidden rounded-full bg-muted"
          role="img"
          aria-label={`${completed} units completed and ${planned} planned, of ${UNITS_TO_GRADUATE}`}
        >
          <div className="bg-primary" style={{ width: percent(completed) }} />
          <div className="bg-primary/35" style={{ width: percent(planned) }} />
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-primary" /> {completed} units completed
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-primary/35" /> {planned} planned
          </span>
          <span>
            {toGo} to go, of {UNITS_TO_GRADUATE}
          </span>
        </div>
        <FinishedQuarters />
        {empty && (
          <p className="text-sm text-muted-foreground">
            Start by adding the courses you've already taken, and any AP or transfer credit.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
