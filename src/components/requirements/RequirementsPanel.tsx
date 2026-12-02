import { useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import EmphasisPicker from '@/components/requirements/EmphasisPicker';
import RequirementItem from '@/components/requirements/RequirementItem';
import RequirementStateIcon from '@/components/requirements/RequirementStateIcon';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { RequirementProgress } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import { usePlans } from '@/state/PlansContext';
import { requirementCounts } from '@/domain/graduation';
import { usePlanRequirements, usePrograms } from '@/api/queries';

// The plan's requirements in three groups (the major, the emphasis, the University Core),
// each with how many are completed. Every group can be folded away; the Core, a long list
// met with other credit, starts folded. The emphasis group holds the emphasis picker. Until
// an emphasis is chosen, choosing one is its only requirement, and it counts in the total
// like any other, since the B.S. needs an emphasis.
export default function RequirementsPanel({ id }: { id?: string }) {
  const requirements = usePlanRequirements();
  const programs = usePrograms();
  const { openPlan } = usePlans();
  const { plan } = usePlan();
  const progress = plan.requirementProgress(requirements);
  const kindOf = (p: RequirementProgress) => programs.find((g) => g.programId === p.requirement.programId)?.kind;
  const emphasis = programs.find((p) => p.programId === openPlan.programId);
  const { completed, covered, total } = requirementCounts(progress, openPlan.programId);

  return (
    // On wide screens the panel is always the window's height, beside the plan: opening or
    // closing a group never changes its size, and only the groups scroll.
    // `scroll-mt` keeps its top below the plan page's sticky bar when a link jumps to `id`.
    <Card id={id} className="scroll-mt-16 gap-4 lg:sticky lg:top-16 lg:h-[calc(100vh-5rem)] lg:overflow-hidden">
      <CardHeader>
        <CardTitle>Requirements</CardTitle>
        <CardDescription>
          {completed} of {total} requirements completed
          {covered > 0 && `, ${covered} more covered by your plan`}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 lg:min-h-0 lg:flex-1">
        <div className="space-y-4 lg:-mr-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-3">
          <Group title="Major" items={progress.filter((p) => kindOf(p) === 'major')} />
          <Group
            title={emphasis ? `${emphasis.name} emphasis` : 'Emphasis'}
            items={progress.filter((p) => kindOf(p) === 'emphasis')}
            unmet={emphasis ? undefined : <ChooseEmphasis />}
          >
            <EmphasisPicker />
          </Group>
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

// `children` come first inside it, like the emphasis picker; a group with them always
// shows. `unmet` is one more requirement, not met, listed first and counted, like choosing
// an emphasis.
function Group({ title, hint, items, children, unmet, startOpen = true }: {
  title: string;
  hint?: string;
  items: RequirementProgress[];
  children?: ReactNode;
  unmet?: ReactNode;
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const count = items.length + (unmet ? 1 : 0);
  if (count === 0 && !children) return null;
  const done = items.filter((p) => p.state === 'completed').length;
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="border-t pt-3">
      <CollapsibleTrigger className="flex w-full items-center gap-1.5 rounded-sm text-left text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <ChevronRight className={`size-4 text-muted-foreground transition-transform ${open ? 'rotate-90' : ''}`} />
        {title}
        <span className="ml-auto shrink-0 font-normal text-muted-foreground" aria-hidden="true">
          {done}/{count}
        </span>
        <span className="sr-only">
          , {done} of {count} completed
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 pt-3">
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        {children}
        <ul className="space-y-3">
          {unmet}
          {items.map((p) => (
            <RequirementItem key={p.requirement.description} progress={p} />
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

// The emphasis group's one requirement while the plan has no emphasis.
function ChooseEmphasis() {
  return (
    <li className="flex gap-2 text-sm">
      <RequirementStateIcon state="missing" className="mt-0.5 size-4 shrink-0" label="Not covered" />
      <div>
        <div className="font-medium">Choose your emphasis</div>
        <div className="text-xs text-muted-foreground">The B.S. needs one. Its requirements show here once you do.</div>
      </div>
    </li>
  );
}
