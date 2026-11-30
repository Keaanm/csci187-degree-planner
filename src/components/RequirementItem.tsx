import { useState } from 'react';
import { Circle, CircleCheck, CircleDashed } from 'lucide-react';
import AddToPlan from '@/components/AddToPlan';
import CourseLink from '@/components/CourseLink';
import { CreditDialog } from '@/components/OtherCredit';
import { Button } from '@/components/ui/button';
import type { RequirementProgress } from '@/DegreePlan';

const icons = {
  completed: <CircleCheck className="mt-0.5 size-4 shrink-0 text-green-600" aria-label="Completed" />,
  planned: <CircleDashed className="mt-0.5 size-4 shrink-0 text-green-600" aria-label="Covered by your plan" />,
  missing: <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Not covered" />,
};

export default function RequirementItem({ progress }: { progress: RequirementProgress }) {
  const { requirement, state, stillNeeded, missing, unitsShort, credits } = progress;
  const [adding, setAdding] = useState(false);
  // A University Core requirement lists no courses, so only other credit meets it.
  const creditOnly = requirement.courses.length === 0;

  return (
    <li className="flex gap-2 text-sm">
      {icons[state]}
      <div className="min-w-0 flex-1">
        <div className="font-medium">{requirement.description}</div>
        {state === 'completed' && <div className="text-muted-foreground">Completed</div>}
        {state === 'planned' && <div className="text-muted-foreground">Covered by your plan</div>}
        {credits.length > 0 && (
          <div className="text-xs text-muted-foreground">With {credits.map((c) => c.description).join(', ')}</div>
        )}
        {state === 'missing' && creditOnly && (
          <div className="text-muted-foreground">
            {stillNeeded > 0
              ? `Needs ${stillNeeded === 1 ? 'a' : stillNeeded} Core, AP or transfer credit${stillNeeded === 1 ? '' : 's'}`
              : ''}
            {stillNeeded > 0 && unitsShort > 0 && ', and '}
            {unitsShort > 0 && `${stillNeeded > 0 ? '' : 'Needs '}${unitsShort} more units`}
          </div>
        )}
        {state === 'missing' && !creditOnly && stillNeeded > 0 && (
          <>
            <div className="text-muted-foreground">
              Add {stillNeeded === missing.length ? '' : `${stillNeeded} of `}
              {stillNeeded === 1 && missing.length === 1 ? 'this course' : 'these courses'}:
            </div>
            <ul className="mt-1 flex flex-wrap gap-1.5">
              {missing.map((code) => (
                <li key={code} className="flex items-center rounded-md border pl-2 text-xs">
                  <CourseLink code={code} />
                  <AddToPlan code={code} />
                </li>
              ))}
            </ul>
          </>
        )}
        {state === 'missing' && requirement.requirementId !== null && (
          <Button
            variant="link"
            size="sm"
            className="h-auto p-0 text-xs"
            aria-label={`Add credit for ${requirement.description}`}
            onClick={() => setAdding(true)}
          >
            {creditOnly ? 'Add credit' : 'Or add AP or transfer credit'}
          </Button>
        )}
        {adding && <CreditDialog requirementId={requirement.requirementId} onClose={() => setAdding(false)} />}
      </div>
    </li>
  );
}
