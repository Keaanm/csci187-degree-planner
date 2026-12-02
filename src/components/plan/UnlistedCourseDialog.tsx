import { useState } from 'react';
import type { FormEvent } from 'react';
import Field from '@/components/auth/Field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { MAX_COURSE_UNITS, MIN_COURSE_UNITS, USUAL_UNITS_PER_QUARTER, QUARTER_COUNT, UNITS_TO_GRADUATE, quarterLabel } from '@/domain/DegreePlan';
import { UnlistedCourse } from '@/domain/UnlistedCourse';
import { usePlan } from '@/state/PlanContext';
import { useConfirmedThrough, usePlanRequirements } from '@/api/queries';
import { useFocusFirstInvalid } from '@/hooks/useFocusFirstInvalid';

// Most classes are 4 units, so a new course starts there.
const DEFAULT_UNITS = 4;

// Adds a course that isn't in the course list, or edits one (`editing`, in `quarter`).
// Without `quarter`, the student picks one of the quarters that aren't confirmed.
// `name` and `requirementId` fill in those fields, like the search text from the course
// picker or the Core requirement it was opened from.
export default function UnlistedCourseDialog({ quarter, editing, name = '', requirementId = null, onClose }: {
  quarter?: number;
  editing?: UnlistedCourse;
  name?: string;
  requirementId?: number | null;
  onClose: () => void;
}) {
  const { plan, changePlan } = usePlan();
  const confirmed = useConfirmedThrough();
  const requirements = usePlanRequirements();
  const progress = plan.requirementProgress(requirements);
  const core = progress.filter((p) => p.requirement.takesCredit && p.requirement.requirementId !== null);
  const open = Array.from({ length: QUARTER_COUNT - confirmed - 1 }, (_, i) => confirmed + 1 + i);

  const [fields, setFields] = useState({
    name: editing?.name ?? name,
    units: String(editing?.units ?? DEFAULT_UNITS),
    requirementId: String(editing?.requirementId ?? requirementId ?? ''),
    // The first open quarter with room for it, so the default is one that works.
    quarter: String(quarter ?? plan.firstWithRoom(open, DEFAULT_UNITS) ?? ''),
  });
  const change = (field: keyof typeof fields) => (value: string) => setFields({ ...fields, [field]: value });
  const course = {
    name: fields.name,
    units: fields.units.trim() === '' ? NaN : Number(fields.units),
    requirementId: fields.requirementId === '' ? null : Number(fields.requirementId),
  };
  const where = fields.quarter === '' ? null : Number(fields.quarter);
  const problems = where === null ? {} : plan.unlistedProblems(where, course, editing?.name);
  // Problems show once the student tries to save, each under its own field.
  const [submitted, setSubmitted] = useState(false);
  const shown = submitted ? problems : {};
  const { ref, focusInvalid } = useFocusFirstInvalid();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (where === null) return;
    if (Object.keys(problems).length > 0) {
      focusInvalid();
      return;
    }
    changePlan(editing ? plan.editUnlistedCourse(where, editing.name, course) : plan.addUnlistedCourse(where, course));
    onClose();
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <form ref={ref} onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.name}` : 'Add a course that isn’t listed'}</DialogTitle>
            <DialogDescription>
              For a class we don’t list, like most University Core classes. It counts toward its quarter’s units and
              the {UNITS_TO_GRADUATE} units, and toward the Core requirement you pick.
            </DialogDescription>
          </DialogHeader>
          <Field label="Course" hint="Its code and title, like PHIL 26: Ethics" error={shown.name}>
            <Input value={fields.name} onChange={(e) => change('name')(e.target.value)} autoFocus />
          </Field>
          <Field label="Units" error={shown.units}>
            <Input
              type="number"
              min={MIN_COURSE_UNITS}
              max={MAX_COURSE_UNITS}
              step={1}
              value={fields.units}
              onChange={(e) => change('units')(e.target.value)}
            />
          </Field>
          {quarter === undefined && (
            <Field label="Quarter" error={where === null && submitted ? 'Every quarter is confirmed' : undefined}>
              <NativeSelect value={fields.quarter} onChange={(e) => change('quarter')(e.target.value)}>
                {open.map((q) => (
                  <NativeSelectOption key={q} value={String(q)}>
                    {quarterLabel(q)} ({plan.unitsIn(q)}/{USUAL_UNITS_PER_QUARTER} units{plan.isOverloaded(q) && ', overload'})
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          )}
          <Field label="Meets a University Core requirement">
            <NativeSelect value={fields.requirementId} onChange={(e) => change('requirementId')(e.target.value)}>
              <NativeSelectOption value="">None</NativeSelectOption>
              {core.map(({ requirement, state }) => (
                <NativeSelectOption key={requirement.requirementId} value={String(requirement.requirementId)}>
                  {requirement.description}
                  {state === 'completed' && ' (met)'}
                  {state === 'planned' && ' (covered by your plan)'}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">{editing ? 'Save' : 'Add course'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
