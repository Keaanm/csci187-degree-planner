import { useState } from 'react';
import type { FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import Field from '@/components/Field';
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
import { CREDIT_KINDS, CREDIT_KIND_LABELS, MAX_CREDITS, creditProblem } from '@/DegreePlan';
import type { CreditKind } from '@/DegreePlan';
import { usePlan } from '@/PlanContext';
import { usePlanRequirements, useRequirements } from '@/queries';

// Other credit: units that aren't a course in our catalog, like AP, transfer or study
// abroad credit, or a Core class. Each is saved with the plan and counts as completed.
export default function OtherCredit() {
  const { plan, changePlan } = usePlan();
  const requirements = useRequirements();
  const [adding, setAdding] = useState(false);
  const full = plan.credits.length >= MAX_CREDITS;

  return (
    <Card className="gap-3 py-4">
      <CardHeader>
        <CardTitle>Other credit</CardTitle>
        <CardDescription>
          AP, transfer and study abroad credit, and classes that aren't in the course list.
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
          <p className="text-sm text-muted-foreground">No other credit yet.</p>
        ) : (
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {plan.credits.map((credit, i) => {
              const toward = requirements.find((r) => r.requirementId === credit.requirementId);
              return (
                <li key={i} className="flex items-start gap-2 rounded-md border p-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <span className="font-medium">{credit.description}</span>{' '}
                    <span className="text-xs text-muted-foreground">
                      {CREDIT_KIND_LABELS[credit.kind]} · {credit.units}u
                    </span>
                    <div className="text-xs text-muted-foreground">
                      {toward ? `Counts toward ${toward.description}` : "Doesn't count toward a requirement"}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-5"
                    aria-label={`Remove ${credit.description}`}
                    onClick={() => changePlan(plan.removeCredit(i))}
                  >
                    <X />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {adding && <CreditDialog onClose={() => setAdding(false)} />}
      </CardContent>
    </Card>
  );
}

// Adds a credit to the open plan. `requirementId` picks the requirement it counts toward.
export function CreditDialog({ requirementId = null, onClose }: { requirementId?: number | null; onClose: () => void }) {
  const { plan, changePlan } = usePlan();
  const requirements = usePlanRequirements().filter((r) => r.requirementId !== null);
  const [kind, setKind] = useState<CreditKind>(requirementId === null ? 'ap' : 'core');
  const [description, setDescription] = useState('');
  const [units, setUnits] = useState('4');
  const [toward, setToward] = useState(requirementId === null ? '' : String(requirementId));
  const [touched, setTouched] = useState(false);
  const credit = {
    kind,
    description,
    units: units.trim() === '' ? NaN : Number(units),
    requirementId: toward === '' ? null : Number(toward),
  };
  const problem = creditProblem(credit) ?? (plan.credits.length >= MAX_CREDITS ? `A plan can have at most ${MAX_CREDITS} credits` : null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (problem) return;
    changePlan(plan.addCredit(credit));
    onClose();
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>Add credit</DialogTitle>
            <DialogDescription>It counts as completed, and as one course toward the requirement you pick.</DialogDescription>
          </DialogHeader>
          <Field label="Kind">
            <NativeSelect value={kind} onChange={(e) => setKind(e.target.value as CreditKind)}>
              {CREDIT_KINDS.map((k) => (
                <NativeSelectOption key={k} value={k}>
                  {CREDIT_KIND_LABELS[k]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Description">
            <Input
              value={description}
              placeholder="AP Calculus BC"
              aria-invalid={touched && !!problem}
              onChange={(e) => setDescription(e.target.value)}
              autoFocus
            />
          </Field>
          <Field label="Units">
            <Input type="number" min={1} max={60} step={1} value={units} onChange={(e) => setUnits(e.target.value)} />
          </Field>
          <Field label="Counts toward">
            <NativeSelect value={toward} onChange={(e) => setToward(e.target.value)}>
              <NativeSelectOption value="">No requirement</NativeSelectOption>
              {requirements.map((r) => (
                <NativeSelectOption key={r.requirementId} value={String(r.requirementId)}>
                  {r.description}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          {touched && problem && (
            <p className="text-sm text-destructive" role="alert">
              {problem}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Add credit</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
