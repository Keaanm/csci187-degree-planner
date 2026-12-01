import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import EmphasisPicker from '@/components/requirements/EmphasisPicker';
import RequirementItem from '@/components/requirements/RequirementItem';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { RequirementProgress } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import { usePlans } from '@/state/PlansContext';
import { usePlanRequirements, usePrograms } from '@/api/queries';

// The plan's requirements in three groups (the major, the emphasis, the University Core),
// each with how many are completed. Every group can be folded away; the Core, a long list
// met with other credit, starts folded.
export default function RequirementsPanel() {
  const requirements = usePlanRequirements();
  const programs = usePrograms();
  const { openPlan } = usePlans();
  const { plan } = usePlan();
  const progress = plan.requirementProgress(requirements);
  const kindOf = (p: RequirementProgress) => programs.find((g) => g.programId === p.requirement.programId)?.kind;
  const emphasis = programs.find((p) => p.programId === openPlan.programId);
  const completed = progress.filter((p) => p.state === 'completed').length;
  const covered = progress.filter((p) => p.state === 'planned').length;

  return (
    // On wide screens the panel is always the window's height, beside the plan: opening or
    // closing a group never changes its size, and only the groups scroll.
    <Card className="gap-4 lg:sticky lg:top-16 lg:h-[calc(100vh-5rem)] lg:overflow-hidden">
      <CardHeader>
        <CardTitle>Requirements</CardTitle>
        <CardDescription>
          {completed} of {progress.length} requirements completed
          {covered > 0 && `, ${covered} more covered by your plan`}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 lg:min-h-0 lg:flex-1">
        <EmphasisPicker />
        <div className="space-y-4 lg:-mr-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-3">
          <Group title="Major" items={progress.filter((p) => kindOf(p) === 'major')} />
          {emphasis && (
            <Group title={`${emphasis.name} emphasis`} items={progress.filter((p) => kindOf(p) === 'emphasis')} />
          )}
          <Group
            title="University Core"
            hint="Met with Core classes, AP or transfer credit, or study abroad."
            items={progress.filter((p) => kindOf(p) === 'core')}
            startOpen={false}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function Group({ title, hint, items, startOpen = true }: {
  title: string;
  hint?: string;
  items: RequirementProgress[];
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  if (items.length === 0) return null;
  const done = items.filter((p) => p.state === 'completed').length;
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="border-t pt-3">
      <CollapsibleTrigger className="flex w-full items-center gap-1.5 rounded-sm text-left text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <ChevronRight className={`size-4 text-muted-foreground transition-transform ${open ? 'rotate-90' : ''}`} />
        {title}
        <span className="ml-auto shrink-0 font-normal text-muted-foreground" aria-hidden="true">
          {done}/{items.length}
        </span>
        <span className="sr-only">
          , {done} of {items.length} completed
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 pt-3">
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        <ul className="space-y-3">
          {items.map((p) => (
            <RequirementItem key={p.requirement.description} progress={p} />
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}
