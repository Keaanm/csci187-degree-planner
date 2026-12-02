import TransferCredit from '@/components/credits/TransferCredit';
import PlanSummary from '@/components/plan/PlanSummary';
import PlanSwitcher from '@/components/plans/PlanSwitcher';
import RequirementsPanel from '@/components/requirements/RequirementsPanel';
import SaveStatus from '@/components/plan/SaveStatus';
import YearRow from '@/components/plan/YearRow';
import { YEARS } from '@/domain/DegreePlan';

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
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-6">
          {/* AP and transfer credit come before Year 1, so that credit starts the timeline. */}
          <TransferCredit />
          {Array.from({ length: YEARS }, (_, year) => (
            <YearRow key={year} year={year} />
          ))}
        </div>
        <RequirementsPanel />
      </div>
    </div>
  );
}
