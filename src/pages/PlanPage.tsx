import { ArrowDown } from 'lucide-react';
import TransferCredit from '@/components/credits/TransferCredit';
import PlanSummary from '@/components/plan/PlanSummary';
import PlanSwitcher from '@/components/plans/PlanSwitcher';
import RequirementsPanel from '@/components/requirements/RequirementsPanel';
import SaveStatus from '@/components/plan/SaveStatus';
import YearRow from '@/components/plan/YearRow';
import { Button } from '@/components/ui/button';
import { YEARS } from '@/domain/DegreePlan';

const REQUIREMENTS_ID = 'requirements';

export default function PlanPage() {
  return (
    <div className="space-y-6">
      {/* Sticky so the plan's name and save status stay in view while scrolling. */}
      <div className="sticky top-0 z-10 -mx-4 -mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 border-b bg-background/95 px-4 py-2 backdrop-blur">
        <h1 className="sr-only">My Plan</h1>
        <PlanSwitcher />
        <SaveStatus />
      </div>
      <PlanSummary />
      {/* Below lg the requirements come after all four years, far down the page. */}
      <Button asChild variant="outline" size="sm" className="lg:hidden">
        <a href={`#${REQUIREMENTS_ID}`}>
          <ArrowDown />
          Go to requirements
        </a>
      </Button>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-6">
          {/* AP and transfer credit come before Year 1, so that credit starts the timeline. */}
          <TransferCredit />
          {Array.from({ length: YEARS }, (_, year) => (
            <YearRow key={year} year={year} />
          ))}
        </div>
        <RequirementsPanel id={REQUIREMENTS_ID} />
      </div>
    </div>
  );
}
