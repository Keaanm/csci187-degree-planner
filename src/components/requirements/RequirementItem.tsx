import { useState } from 'react';
import { Plus } from 'lucide-react';
import AddToPlan from '@/components/plan/AddToPlan';
import CourseLink from '@/components/courses/CourseLink';
import { CreditDialog } from '@/components/credits/TransferCredit';
import UnlistedCourseDialog from '@/components/plan/UnlistedCourseDialog';
import RequirementStateIcon from '@/components/requirements/RequirementStateIcon';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { RequirementProgress } from '@/domain/DegreePlan';

const LABELS: Record<RequirementProgress['state'], string> = {
  completed: 'Completed',
  planned: 'Covered by your plan',
  missing: 'Not covered',
};

// One requirement: a single line once it's met; otherwise what would meet it. Credit that
// replaces one of a requirement's courses is added from the AP and transfer credit card,
// naming the course. A University Core requirement lists only a few of its classes, so its
// "+" adds any other class (a course that isn't listed) or credit toward it.
export default function RequirementItem({ progress }: { progress: RequirementProgress }) {
  const { requirement, state, stillNeeded, missing, unitsShort, credits, unlisted } = progress;
  const [adding, setAdding] = useState<'course' | 'credit' | null>(null);
  // Some Core requirements, like the Pathway, list no classes at all.
  const listsNone = requirement.courses.length === 0;
  const canAddMore = state === 'missing' && requirement.requirementId !== null && requirement.takesCredit;
  const meetsWith = [...unlisted.map((c) => c.name), ...credits.map((c) => c.description)];

  return (
    <li className="flex gap-2 text-sm">
      <RequirementStateIcon state={state} className="mt-0.5 size-4 shrink-0" label={LABELS[state]} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start gap-1">
          <span className={state === 'completed' ? 'text-muted-foreground' : 'font-medium'}>
            {shortName(requirement.description)}
          </span>
          {canAddMore && (
            // Not modal, so the page behind it doesn't jump while it's open.
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="ml-auto size-5 shrink-0"
                  aria-label={`Add a course or credit for ${requirement.description}`}
                  title="Add a course or credit"
                >
                  <Plus />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setAdding('course')}>Add a course that isn’t listed…</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setAdding('credit')}>Add AP or transfer credit…</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        {state === 'completed' && <div className="sr-only">Completed</div>}
        {state === 'planned' && <div className="text-xs text-blue-700 dark:text-blue-400">Covered by your plan</div>}
        {meetsWith.length > 0 && <div className="text-xs text-muted-foreground">With {meetsWith.join(', ')}</div>}
        {state === 'missing' && listsNone && (stillNeeded > 1 || unitsShort > 0) && (
          <div className="text-xs text-muted-foreground">
            {[stillNeeded > 0 && more(stillNeeded, 'course'), unitsShort > 0 && more(unitsShort, 'unit')]
              .filter(Boolean)
              .join(', ')}
          </div>
        )}
        {state === 'missing' && !listsNone && stillNeeded > 0 && (
          <>
            <div className="text-xs text-muted-foreground">
              Add {stillNeeded === missing.length ? '' : `${stillNeeded === 1 ? 'one' : stillNeeded} of `}
              {stillNeeded === 1 && missing.length === 1 ? 'this course' : 'these courses'}:
            </div>
            <ul className="flex flex-wrap gap-1.5">
              {missing.map((code) => (
                <li key={code} className="flex items-center rounded-md border pl-2 text-xs">
                  <CourseLink code={code} />
                  <AddToPlan code={code} />
                </li>
              ))}
            </ul>
          </>
        )}
        {adding === 'course' && (
          <UnlistedCourseDialog requirementId={requirement.requirementId} onClose={() => setAdding(null)} />
        )}
        {adding === 'credit' && <CreditDialog requirementId={requirement.requirementId} onClose={() => setAdding(null)} />}
      </div>
    </li>
  );
}

// The name without its group's prefix, since the group already says it: "Software
// emphasis: electives" -> "Electives", "Core: Ethics" -> "Ethics".
function shortName(description: string): string {
  const short = description.replace(/^(Core|[\w ]+ emphasis): /, '');
  return short.charAt(0).toUpperCase() + short.slice(1);
}

// "1 more course", "4 more units".
function more(count: number, thing: string): string {
  return `${count} more ${thing}${count === 1 ? '' : 's'}`;
}
