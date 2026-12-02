import { useState } from 'react';
import type { FormEvent } from 'react';
import { Pencil, Plus, X } from 'lucide-react';
import Field from '@/components/auth/Field';
import SearchSelect from '@/components/credits/SearchSelect';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { CREDIT_KIND_LABELS, MAX_CREDITS, MAX_CREDIT_UNITS, MIN_CREDIT_UNITS, NEW_CREDIT_KINDS } from '@/domain/DegreePlan';
import type { Credit, CreditKind } from '@/domain/DegreePlan';
import type { Course } from '@/domain/Course';
import { coreOnlyCourses } from '@/domain/DegreeRequirement';
import { usePlan } from '@/state/PlanContext';
import { useCourses, usePlanRequirements } from '@/api/queries';
import { TOUCH_TARGET } from '@/lib/touchTarget';
import { useFocusFirstInvalid } from '@/hooks/useFocusFirstInvalid';

// Credits shown before "Show all": enough to see what's there without pushing the 4-year
// plan far down the page (a student with their whole University Core has 20 or more).
const SHOWN_AT_FIRST = 4;
// A new credit starts at a typical class's units.
const DEFAULT_CREDIT_UNITS = 4;

// The open plan's requirements that credit can count toward by id: the University Core's.
function useCoreRequirements() {
  return usePlanRequirements().filter((r) => r.takesCredit && r.requirementId !== null);
}

// AP and transfer credit ("other credit" in the API): units earned outside the student's
// SCU quarters, like AP, transfer or study abroad credit. Each is saved with the plan and
// counts as completed. Classes taken at SCU go in their quarter instead.
export default function TransferCredit() {
  const { plan } = usePlan();
  const core = useCoreRequirements();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  // The credit being removed, asked about first: what the student typed would be lost.
  const [removing, setRemoving] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? plan.credits : plan.credits.slice(0, SHOWN_AT_FIRST);
  const hidden = plan.credits.length - shown.length;
  const full = plan.credits.length >= MAX_CREDITS;

  return (
    <Card className="gap-3 py-4">
      <CardHeader>
        <CardTitle>AP and transfer credit</CardTitle>
        <CardDescription>
          AP, transfer and study abroad credit. It counts as completed before Year 1.
          {plan.credits.length > 0 && ` ${plan.creditUnits()} units in all.`}
        </CardDescription>
        <CardAction>
          <Button
            size="sm"
            variant="outline"
            disabled={full}
            title={full ? `A plan can have at most ${MAX_CREDITS} credits` : undefined}
            onClick={() => setAdding(true)}
          >
            <Plus /> Add credit
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {plan.credits.length === 0 ? (
          <p className="text-sm text-muted-foreground">No AP or transfer credit yet.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {shown.map((credit, i) => (
              // Looked up in the open plan's requirements, so it never names one the plan doesn't check.
              <CreditRow
                key={i}
                credit={credit}
                toward={core.find((r) => r.requirementId === credit.requirementId)?.description}
                onEdit={() => setEditing(i)}
                onRemove={() => setRemoving(i)}
              />
            ))}
          </ul>
        )}
        {plan.credits.length > SHOWN_AT_FIRST && (
          <Button variant="link" size="sm" className="mt-2 h-auto p-0" onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Show fewer' : `Show all ${plan.credits.length} credits (${hidden} more)`}
          </Button>
        )}
        {adding && <CreditDialog onClose={() => setAdding(false)} />}
        {editing !== null && <CreditDialog editing={editing} onClose={() => setEditing(null)} />}
        <RemoveCreditDialog index={removing} onClose={() => setRemoving(null)} />
      </CardContent>
    </Card>
  );
}

// One credit in the list: what it is, and what it counts as or toward (`toward`, a Core
// requirement's description).
function CreditRow({ credit, toward, onEdit, onRemove }: {
  credit: Credit;
  toward: string | undefined;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex items-start gap-2 rounded-md border p-2 text-sm">
      <div className="min-w-0 flex-1">
        <span className="font-medium">{credit.description}</span>{' '}
        <span className="text-xs text-muted-foreground">
          {CREDIT_KIND_LABELS[credit.kind]} · {credit.units}u
        </span>
        <div className="text-xs text-muted-foreground">{countsAs(credit, toward)}</div>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className={`${TOUCH_TARGET} size-5`}
        aria-label={`Edit ${credit.description}`}
        onClick={onEdit}
      >
        <Pencil />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className={`${TOUCH_TARGET} size-5`}
        aria-label={`Remove ${credit.description}`}
        onClick={onRemove}
      >
        <X />
      </Button>
    </li>
  );
}

// Asks before removing the credit at `index` (open while it isn't null): what the student
// typed would be lost.
function RemoveCreditDialog({ index, onClose }: { index: number | null; onClose: () => void }) {
  const { plan, changePlan } = usePlan();
  return (
    <AlertDialog open={index !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove “{index !== null ? plan.credits[index]?.description : ''}”?</AlertDialogTitle>
          <AlertDialogDescription>Its units and what it counts toward come off the plan.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              if (index !== null) changePlan(plan.removeCredit(index));
              onClose();
            }}
          >
            Remove credit
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// What a credit counts as, for its card: "Counts as MATH 11 and toward Core: Ethics".
function countsAs(credit: Credit, toward: string | undefined): string {
  if (credit.courseCode && toward) return `Counts as ${credit.courseCode} and toward ${toward}`;
  if (credit.courseCode) return `Counts as ${credit.courseCode}`;
  if (toward) return `Counts toward ${toward}`;
  return "Doesn't count toward a requirement";
}

// Adds a credit to the open plan, or edits the one at index `editing`. `requirementId` picks
// the Core requirement a new credit counts toward.
export function CreditDialog({ requirementId = null, editing, onClose }: {
  requirementId?: number | null;
  editing?: number;
  onClose: () => void;
}) {
  const { plan, changePlan } = usePlan();
  const core = useCoreRequirements();
  const courses = useCourses();
  const coreOnly = coreOnlyCourses(usePlanRequirements());
  const old = editing === undefined ? undefined : plan.credits[editing];
  const [kind, setKind] = useState<CreditKind>(old?.kind ?? (requirementId === null ? 'ap' : 'transfer'));
  const [description, setDescription] = useState(old?.description ?? '');
  const [units, setUnits] = useState(String(old?.units ?? DEFAULT_CREDIT_UNITS));
  const [courseCode, setCourseCode] = useState(old?.courseCode ?? '');
  const [toward, setToward] = useState(String(old?.requirementId ?? requirementId ?? ''));
  // A credit saved as a Core class or elective keeps that kind while it's edited.
  const kinds = old && !NEW_CREDIT_KINDS.includes(old.kind) ? [old.kind, ...NEW_CREDIT_KINDS] : NEW_CREDIT_KINDS;
  // Problems show once the student tries to add it, each under its own field.
  const [submitted, setSubmitted] = useState(false);
  const credit: Credit = {
    kind,
    description,
    units: units.trim() === '' ? NaN : Number(units),
    requirementId: toward === '' ? null : Number(toward),
    courseCode: courseCode === '' ? null : courseCode,
  };
  const problems = plan.creditProblems(credit, editing);
  const shown = submitted ? problems : {};
  const { ref, focusInvalid } = useFocusFirstInvalid();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(problems).length > 0) {
      focusInvalid();
      return;
    }
    changePlan(editing === undefined ? plan.addCredit(credit) : plan.replaceCredit(editing, credit));
    onClose();
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <form ref={ref} onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{old ? `Edit ${old.description}` : 'Add AP or transfer credit'}</DialogTitle>
            <DialogDescription>
              It counts as completed. Community college classes, like Running Start, are transfer credit.
              A class you take at SCU goes in its quarter instead.
            </DialogDescription>
          </DialogHeader>
          <Field label="Kind">
            <NativeSelect value={kind} onChange={(e) => setKind(e.target.value as CreditKind)}>
              {kinds.map((k) => (
                <NativeSelectOption key={k} value={k}>
                  {CREDIT_KIND_LABELS[k]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Description" error={shown.description}>
            <Input value={description} placeholder="AP Calculus BC" onChange={(e) => setDescription(e.target.value)} autoFocus />
          </Field>
          <Field label="Units" error={shown.units}>
            <Input type="number" min={MIN_CREDIT_UNITS} max={MAX_CREDIT_UNITS} step={1} value={units} onChange={(e) => setUnits(e.target.value)} />
          </Field>
          <Field
            label="Counts as course"
            hint="Like MATH 11 for AP Calculus AB. It then meets that course's prerequisites and requirements."
            error={shown.courseCode}
          >
            <SearchSelect
              value={courseCode}
              onChange={setCourseCode}
              none="No course"
              placeholder="Search courses…"
              groups={courseGroups(courses, coreOnly)}
            />
          </Field>
          <Field
            label="Counts toward a Core requirement"
            hint="Optional. Leave it as None for credit that only counts toward your units, like an elective."
          >
            <SearchSelect
              value={toward}
              onChange={setToward}
              none="None"
              placeholder="Search Core requirements…"
              groups={[
                {
                  heading: 'University Core',
                  options: core.map((r) => ({ value: String(r.requirementId), label: r.description })),
                },
              ]}
            />
          </Field>
          {shown.count && (
            <p className="text-sm text-destructive" role="alert">
              {shown.count}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">{old ? 'Save' : 'Add credit'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// The courses a credit can count as, grouped like the "Add course" picker: the major's (and
// anything else), then the University Core classes we list.
function courseGroups(courses: readonly Course[], coreOnly: ReadonlySet<string>) {
  const option = (c: Course) => ({ value: c.code, label: `${c.code}: ${c.title}` });
  return [
    { heading: 'Major and other courses', options: courses.filter((c) => !coreOnly.has(c.code)).map(option) },
    { heading: 'University Core (a few of the classes)', options: courses.filter((c) => coreOnly.has(c.code)).map(option) },
  ];
}
