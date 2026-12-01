import { useState } from 'react';
import { Circle, CircleCheck, CircleDashed, Plus } from 'lucide-react';
import AddToPlan from '@/components/plan/AddToPlan';
import CourseLink from '@/components/courses/CourseLink';
import { CreditDialog } from '@/components/credits/OtherCredit';
import { Button } from '@/components/ui/button';
import type { RequirementProgress } from '@/domain/DegreePlan';

const icons = {
  completed: <CircleCheck className="mt-0.5 size-4 shrink-0 text-green-600" aria-label="Completed" />,
  planned: <CircleDashed className="mt-0.5 size-4 shrink-0 text-blue-600 dark:text-blue-400" aria-label="Covered by your plan" />,
  missing: <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Not covered" />,
};

// One requirement: a single line once it's met; otherwise what would meet it. Credit that
// replaces one of a requirement's courses is added from the Other credit card, naming the
// course; a Core requirement, which only credit meets, also has its own "+".
export default function RequirementItem({ progress }: { progress: RequirementProgress }) {
  const { requirement, state, stillNeeded, missing, unitsShort, credits } = progress;
  const [adding, setAdding] = useState(false);
  // A University Core requirement lists no courses, so only other credit meets it.
  const creditOnly = requirement.takesCredit;
  const addCredit = state === 'missing' && requirement.requirementId !== null && creditOnly;

  return (
    <li className="flex gap-2 text-sm">
      {icons[state]}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start gap-1">
          <span className={state === 'completed' ? 'text-muted-foreground' : 'font-medium'}>
            {shortName(requirement.description)}
          </span>
          {addCredit && (
            <Button
              variant="ghost"
              size="icon"
              className="ml-auto size-5 shrink-0"
              aria-label={`Add credit for ${requirement.description}`}
              title="Add credit"
              onClick={() => setAdding(true)}
            >
              <Plus />
            </Button>
          )}
        </div>
        {state === 'completed' && <div className="sr-only">Completed</div>}
        {state === 'planned' && <div className="text-xs text-blue-700 dark:text-blue-400">Covered by your plan</div>}
        {credits.length > 0 && (
          <div className="text-xs text-muted-foreground">With {credits.map((c) => c.description).join(', ')}</div>
        )}
        {state === 'missing' && creditOnly && (stillNeeded > 1 || unitsShort > 0) && (
          <div className="text-xs text-muted-foreground">
            {[stillNeeded > 0 && more(stillNeeded, 'credit'), unitsShort > 0 && more(unitsShort, 'unit')]
              .filter(Boolean)
              .join(', ')}
          </div>
        )}
        {state === 'missing' && !creditOnly && stillNeeded > 0 && (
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
        {adding && <CreditDialog requirementId={requirement.requirementId} onClose={() => setAdding(false)} />}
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

// "1 more credit", "4 more units".
function more(count: number, thing: string): string {
  return `${count} more ${thing}${count === 1 ? '' : 's'}`;
}
