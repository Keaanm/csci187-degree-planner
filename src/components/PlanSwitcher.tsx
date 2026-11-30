import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ChevronDown, Link2, Pencil, Plus, Trash2 } from 'lucide-react';
import { MAX_PLAN_NAME_LENGTH } from '@/api';
import { hasControlCharacter } from '@/DegreePlan';
import type { PlanInfo } from '@/api';
import Field from '@/components/Field';
import { useFocusFirstInvalid } from '@/useFocusFirstInvalid';
import ShareDialog from '@/components/ShareDialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { usePlan } from '@/PlanContext';
import { usePlans } from '@/PlansContext';
import { useCreatePlan, useDeletePlan, useUpdatePlan } from '@/queries';

type OpenDialog = 'new' | 'rename' | 'delete' | 'share' | null;

// The open plan's name, as a menu: it lists the student's plans to switch between, and
// makes, renames, shares and deletes plans, each in its own dialog.
// Opening another plan waits until the open plan's changes are saved, so none are lost.
export default function PlanSwitcher() {
  const { plans, openPlan: current, planId, selectPlan, opening } = usePlans();
  const { saved, saveError } = usePlan();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  // The dialog picked from the menu, opened when the menu has closed.
  const chosen = useRef<OpenDialog>(null);
  // A plan to open as soon as the open plan's changes are saved.
  const [waitingFor, setWaitingFor] = useState<number | null>(null);

  useEffect(() => {
    if (waitingFor !== null && saved) {
      setWaitingFor(null);
      selectPlan(waitingFor);
    }
  }, [waitingFor, saved, selectPlan]);

  const open = (id: number) => {
    if (id === planId) return;
    if (saved) selectPlan(id);
    else setWaitingFor(id);
  };

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {/* Not modal, so a dialog opened from it gets focus and clicks normally. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="h-9 max-w-full gap-1 px-2 text-xl font-semibold"
            aria-label={`Plan: ${current.name}`}
            disabled={opening}
          >
            <span className="truncate">{current.name}</span>
            <ChevronDown className="size-4 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        {/* A dialog chosen from the menu opens once the menu has closed, so the two don't
            fight over focus; then the dialog focuses its own first field. */}
        <DropdownMenuContent
          align="start"
          className="max-w-80"
          onCloseAutoFocus={(e) => {
            if (!chosen.current) return;
            e.preventDefault();
            setDialog(chosen.current);
            chosen.current = null;
          }}
        >
          <DropdownMenuLabel>Your plans</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={String(planId)} onValueChange={(id) => open(Number(id))}>
            {plans.map((p) => (
              <DropdownMenuRadioItem key={p.planId} value={String(p.planId)}>
                <span className="truncate">{p.name}</span>
                {p.shared && <span className="ml-auto text-xs text-muted-foreground">Shared</span>}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => (chosen.current = 'new')}>
            <Plus /> New plan…
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => (chosen.current = 'rename')}>
            <Pencil /> Rename…
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => (chosen.current = 'share')}>
            <Link2 /> {current.shared ? 'Sharing…' : 'Share…'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" disabled={plans.length === 1} onSelect={() => (chosen.current = 'delete')}>
            <Trash2 /> Delete…
            {plans.length === 1 && <span className="ml-auto text-xs">Your only plan</span>}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {opening && (
        <span className="text-sm text-muted-foreground" role="status">
          Opening…
        </span>
      )}

      {dialog === 'new' && <NewPlanDialog copyable={current} onClose={() => setDialog(null)} onCreated={open} />}
      {dialog === 'rename' && <RenameDialog planId={planId} name={current.name} onClose={() => setDialog(null)} />}
      {dialog === 'share' && <ShareDialog onClose={() => setDialog(null)} />}
      {dialog === 'delete' && <DeleteDialog planId={planId} name={current.name} onClose={() => setDialog(null)} />}

      <Dialog open={waitingFor !== null} onOpenChange={(isOpen) => !isOpen && setWaitingFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{saveError ? 'Switch plans without saving?' : 'Your changes are still saving'}</DialogTitle>
            <DialogDescription>
              {saveError
                ? `Your latest changes to “${current.name}” couldn't be saved. If you switch now, they'll be lost.`
                : `The other plan opens as soon as they're saved. If you switch now, they'll be lost.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWaitingFor(null)}>
              Stay on this plan
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                const id = waitingFor;
                setWaitingFor(null);
                if (id !== null) selectPlan(id);
              }}
            >
              Switch now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// The name as the server checks it: trimmed, 1 to 60 characters (code points, so an emoji
// counts as one). The inputs have no maxLength, which would count UTF-16 units instead.
function nameProblem(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Give the plan a name';
  if ([...trimmed].length > MAX_PLAN_NAME_LENGTH) return `Use at most ${MAX_PLAN_NAME_LENGTH} characters`;
  if (hasControlCharacter(trimmed)) return 'Remove the tab or line break from the name';
  return null;
}

function NewPlanDialog({ copyable, onClose, onCreated }: {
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
  const problem = nameProblem(name);
  const { mutate } = create;
  const { ref, focusInvalid } = useFocusFirstInvalid();

  const make = useCallback(
    (details: { name: string; programId?: number | null; copyFrom?: number }) =>
      mutate(details, {
        onSuccess: (created) => {
          onClose();
          onCreated(created.planId);
        },
      }),
    [mutate, onClose, onCreated],
  );

  useEffect(() => {
    if (!waitingToCopy) return;
    if (saved) {
      setWaitingToCopy(false);
      make({ name: name.trim(), programId: copyable.programId, copyFrom: planId });
    } else if (saveError) {
      setWaitingToCopy(false);  // the student decides: fix the save, or copy without them
    }
  }, [waitingToCopy, saved, saveError, make, name, planId, copyable.programId]);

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
              placeholder="What if I study abroad"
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
          {waitingToCopy && (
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

function RenameDialog({ planId, name: oldName, onClose }: { planId: number; name: string; onClose: () => void }) {
  const rename = useUpdatePlan();
  const [name, setName] = useState(oldName);
  const [touched, setTouched] = useState(false);
  const problem = nameProblem(name);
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

function DeleteDialog({ planId, name, onClose }: { planId: number; name: string; onClose: () => void }) {
  const { plans, selectPlan } = usePlans();
  const remove = useDeletePlan();
  // The oldest plan left opens instead. Delete is turned off for the only plan.
  const next = plans.find((p) => p.planId !== planId)?.planId;
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete “{name}”?</DialogTitle>
          <DialogDescription>
            The plan and all its courses are deleted. This can't be undone. Your oldest remaining plan opens instead.
          </DialogDescription>
        </DialogHeader>
        {remove.isError && (
          <p className="text-sm text-destructive" role="alert">
            Couldn't delete the plan: {remove.error.message}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Keep it
          </Button>
          <Button variant="destructive" disabled={remove.isPending} onClick={() =>
              next !== undefined &&
              remove.mutate({ planId, next }, { onSuccess: () => { onClose(); selectPlan(next); } })
            }>
            Delete plan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
