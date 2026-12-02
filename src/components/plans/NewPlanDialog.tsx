import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { PlanInfo } from '@/api/client';
import Field from '@/components/auth/Field';
import { planNameProblem } from '@/domain/planName';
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
import { usePlan } from '@/state/PlanContext';
import { usePlans } from '@/state/PlansContext';
import { useCreatePlan } from '@/api/queries';
import { useFocusFirstInvalid } from '@/hooks/useFocusFirstInvalid';

// Makes a plan, empty or a copy of the open one, and opens it.
export default function NewPlanDialog({ copyable, onClose, onCreated }: {
  copyable: PlanInfo;
  onClose: () => void;
  onCreated: (planId: number) => void;
}) {
  const { planId } = usePlans();
  const { saved, saveError } = usePlan();
  const create = useCreatePlan();
  const [name, setName] = useState('');
  const [copy, setCopy] = useState(false);
  const [touched, setTouched] = useState(false);
  // A copy is made from the saved plan, so with unsaved changes it waits for them to save
  // and is then made by itself.
  const [waitingToCopy, setWaitingToCopy] = useState(false);
  const problem = planNameProblem(name);
  const { mutate } = create;
  const { ref, focusInvalid } = useFocusFirstInvalid();

  const make = useCallback(
    (details: { name: string; programId?: number | null; copyFrom?: number }) =>
      mutate(details, {
        onSuccess: (created) => {
          onClose();
          onCreated(created.planId);
        },
        onSettled: () => setWaitingToCopy(false),
      }),
    [mutate, onClose, onCreated],
  );

  // If the save fails, the student decides: fix the save, or copy without the changes.
  if (waitingToCopy && saveError) setWaitingToCopy(false);
  // Once the changes save, the copy is made; waiting ends when making it does.
  const copyNow = waitingToCopy && saved && !create.isPending;
  useEffect(() => {
    if (copyNow) make({ name: name.trim(), programId: copyable.programId, copyFrom: planId });
  }, [copyNow, make, name, planId, copyable.programId]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    focusInvalid();
    if (problem || create.isPending) return;
    if (copy && !saved && !saveError) return setWaitingToCopy(true);
    // The new plan starts with the open plan's emphasis; the student can change it.
    make({ name: name.trim(), programId: copyable.programId, copyFrom: copy ? planId : undefined });
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <form ref={ref} onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>New plan</DialogTitle>
            <DialogDescription>Try a “what if” without changing your other plans.</DialogDescription>
          </DialogHeader>
          <Field label="Name" error={touched && problem ? problem : undefined}>
            <Input
              value={name}
              placeholder="e.g. What if I study abroad"
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </Field>
          <fieldset className="space-y-2 text-sm">
            <legend className="mb-1 font-medium">Start with</legend>
            <label className="flex items-center gap-2">
              <input type="radio" name="start" checked={!copy} onChange={() => setCopy(false)} />
              No courses
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="start" checked={copy} onChange={() => setCopy(true)} />
              <span className="min-w-0 truncate">A copy of “{copyable.name}”</span>
            </label>
          </fieldset>
          {waitingToCopy && !saved && (
            <p className="text-sm text-muted-foreground" role="status">
              Saving your changes first…
            </p>
          )}
          {copy && !saved && saveError && (
            <p className="text-sm text-destructive" role="alert">
              Your latest changes to “{copyable.name}” couldn't be saved, so the copy will have the last saved version.
            </p>
          )}
          {create.isError && (
            <p className="text-sm text-destructive" role="alert">
              Couldn't make the plan: {create.error.message}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending || waitingToCopy}>
              Make plan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
