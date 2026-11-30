import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import QuarterCard from '@/components/QuarterCard';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { TERMS } from '@/DegreePlan';
import type { PrerequisiteWarning } from '@/DegreePlan';
import { usePlan } from '@/PlanContext';
import { useConfirmedThrough } from '@/queries';

// One year of the plan. A year whose results are all confirmed can't change, so it starts
// folded into one line, which opens on click.
export default function YearRow({ year }: { year: number }) {
  const { plan } = usePlan();
  const quarters = TERMS.map((_, term) => year * TERMS.length + term);
  const confirmed = quarters.at(-1)! <= useConfirmedThrough();
  const [open, setOpen] = useState(!confirmed);
  const warnings = plan.prerequisiteWarnings();
  const units = quarters.reduce((sum, q) => sum + plan.unitsIn(q), 0);
  // The year's name labels its section; the units are extra detail in the heading.
  const name = (
    <span id={`year-${year + 1}`} className="text-lg font-semibold">
      Year {year + 1}
    </span>
  );
  const detail = (
    <span className="ml-auto text-sm font-normal text-muted-foreground">
      {confirmed && 'Confirmed · '}
      {units} units
    </span>
  );

  return (
    <section aria-labelledby={`year-${year + 1}`} className="space-y-2">
      {confirmed ? (
        <Collapsible open={open} onOpenChange={setOpen} className="space-y-2">
          {/* The button goes inside the heading, so it's still a heading to screen readers. */}
          <h2>
            <CollapsibleTrigger className="flex w-full items-baseline gap-1.5 rounded-sm text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
              <ChevronRight
                className={`size-4 shrink-0 self-center text-muted-foreground transition-transform ${open ? 'rotate-90' : ''}`}
              />
              {name} {detail}
            </CollapsibleTrigger>
          </h2>
          <CollapsibleContent>
            <Quarters quarters={quarters} warnings={warnings} />
          </CollapsibleContent>
        </Collapsible>
      ) : (
        <>
          <h2 className="flex items-baseline">
            {name} {detail}
          </h2>
          <Quarters quarters={quarters} warnings={warnings} />
        </>
      )}
    </section>
  );
}

function Quarters({ quarters, warnings }: { quarters: number[]; warnings: PrerequisiteWarning[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {quarters.map((q) => (
        <QuarterCard key={q} quarter={q} warnings={warnings} />
      ))}
    </div>
  );
}
