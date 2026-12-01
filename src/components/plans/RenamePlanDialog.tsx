import { useState } from 'react';
import type { FormEvent } from 'react';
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
import { useUpdatePlan } from '@/api/queries';
import { useFocusFirstInvalid } from '@/hooks/useFocusFirstInvalid';

// Renames a plan. Its courses stay the same.
export default function RenamePlanDialog({ planId, name: oldName, onClose }: { planId: number; name: string; onClose: () => void }) {
  const rename = useUpdatePlan();
  const [name, setName] = useState(oldName);
  const [touched, setTouched] = useState(false);
  const problem = planNameProblem(name);
  const { ref, focusInvalid } = useFocusFirstInvalid();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    focusInvalid();
    if (problem) return;
    if (name.trim() === oldName) return onClose();
    rename.mutate({ planId, name: name.trim() }, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <form ref={ref} onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>Rename plan</DialogTitle>
            <DialogDescription>Only the name changes. The courses stay the same.</DialogDescription>
          </DialogHeader>
          <Field label="Name" error={touched && problem ? problem : undefined}>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </Field>
          {rename.isError && (
            <p className="text-sm text-destructive" role="alert">
              Couldn't rename the plan: {rename.error.message}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={rename.isPending}>
              Rename
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
