import { useEffect, useRef, useState } from 'react';
import { CalendarCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { lastEndedQuarter, quarterLabel } from '@/domain/DegreePlan';
import type { DegreePlan } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import { usePlans } from '@/state/PlansContext';
import { useConfirmQuarters, useConfirmedThrough, useMe, useUnlockQuarters } from '@/api/queries';

type Result = 'completed' | 'failed';
const key = (quarter: number, code: string) => `${quarter}|${code}`;

// Finished quarters, shown in the plan's summary: once quarters have ended, asks the student which courses in them they
// passed. Confirming saves the results, copies those quarters into every plan, and locks
// them. `today` is for the tests; otherwise it's today, kept up to date (see useToday).
export default function FinishedQuarters({ today: todayProp }: { today?: Date }) {
  const student = useMe();
  const confirmed = useConfirmedThrough();
  const [editing, setEditing] = useState<'new' | 'all' | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const now = useToday();
  const today = todayProp ?? now;
  const last = student ? lastEndedQuarter(student.startYear, today) : null;
  if (last === null) return null;

  const unconfirmed = confirmed < last;
  return (
    <>
      {unconfirmed ? (
        <Alert>
          <CalendarCheck />
          <AlertTitle>
            {confirmed + 1 === last
              ? `${quarterLabel(last)} has ended`
              : `${quarterLabel(confirmed + 1)} to ${quarterLabel(last)} have ended`}
          </AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            Confirm which courses you passed, so they count as completed in all your plans.
            <Button size="sm" onClick={() => setEditing('new')}>
              Confirm results
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {confirmed >= 0 && (
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          Results confirmed through {quarterLabel(confirmed)}.
          <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setEditing('all')}>
            Change results
          </Button>
          <span aria-hidden="true">·</span>
          {/* Change results only changes Passed and Failed, so a course that was left out, or
              is in the wrong quarter, needs the quarters unlocked. */}
          <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setUnlocking(true)}>
            Unlock past quarters
          </Button>
        </p>
      )}
      {unlocking && <UnlockDialog onClose={() => setUnlocking(false)} />}
      {editing && (
        <ConfirmDialog
          first={editing === 'all' ? 0 : confirmed + 1}
          // Never fewer quarters than already confirmed, even if this computer's clock is behind.
          last={Math.max(last, confirmed)}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

// Asks before unlocking every confirmed quarter, since the student then has to confirm
// results again to count them as completed and lock them in every plan.
function UnlockDialog({ onClose }: { onClose: () => void }) {
  const unlock = useUnlockQuarters();
  return (
    <AlertDialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Unlock past quarters?</AlertDialogTitle>
          <AlertDialogDescription>
            You can then add, remove and move courses in quarters that have ended, in any of your plans. When
            you're done, confirm results again so they count as completed and lock in all your plans.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {unlock.isError && (
          <p className="text-sm text-destructive" role="alert">
            Couldn't unlock: {unlock.error.message}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Keep them locked</AlertDialogCancel>
          <AlertDialogAction
            disabled={unlock.isPending}
            onClick={(e) => {
              // Stay open until it's done, so a failure can say why.
              e.preventDefault();
              unlock.mutate(undefined, { onSuccess: onClose });
            }}
          >
            {unlock.isPending ? 'Unlocking…' : 'Unlock'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// Today's date, checked again when the window comes back into focus and every hour, so a
// tab left open past the end of a quarter still offers "Confirm results".
function useToday(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    window.addEventListener('focus', refresh);
    const timer = setInterval(refresh, 60 * 60 * 1000);
    return () => {
      window.removeEventListener('focus', refresh);
      clearInterval(timer);
    };
  }, []);
  return now;
}

function ConfirmDialog({ first, last, onClose }: { first: number; last: number; onClose: () => void }) {
  const { plan, changePlan, saved, saving, saveError, retrySave } = usePlan();
  const { planId, openPlan } = usePlans();
  const confirm = useConfirmQuarters();
  const { mutate } = confirm;
  const quarters = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  // Each course's result, starting from what the plan already says.
  const [results, setResults] = useState(() => {
    const start = new Map<string, Result>();
    for (const q of quarters) {
      for (const c of plan.coursesIn(q)) {
        const status = plan.statusIn(q, c.code);
        if (status !== 'planned') start.set(key(q, c.code), status);
      }
    }
    return start;
  });
  // The results are saved to the plan first, then confirmed. If confirming fails, the plan
  // they came from is put back (and saved again), so nothing is confirmed and this plan's
  // past stays the same as the other plans'.
  // 'retry' waits for a save tried again to start, since until then the last save's error
  // is still showing; 'save' waits for it to finish.
  const [waiting, setWaiting] = useState<'save' | 'retry' | null>(null);
  // A save error only belongs to this dialog once the student has pressed Confirm; before
  // that it's from an earlier edit, and the page already shows it.
  const [tried, setTried] = useState(false);
  const before = useRef<DegreePlan | null>(null);
  const missing = quarters.flatMap((q) => plan.coursesIn(q).filter((c) => !results.has(key(q, c.code))));

  if (waiting === 'retry' && saving) setWaiting('save');
  if (waiting === 'save' && !saved && saveError) setWaiting(null);
  // Once the results save, they're confirmed; waiting ends when confirming does.
  const confirmNow = waiting === 'save' && saved && !confirm.isPending;
  useEffect(() => {
    if (!confirmNow) return;
    mutate(
      { confirmedThrough: last, planId },
      {
        onSuccess: onClose,
        onError: () => {
          if (before.current) changePlan(before.current);
        },
        onSettled: () => setWaiting(null),
      },
    );
  }, [confirmNow, mutate, last, planId, onClose, changePlan]);

  const submit = () => {
    if (missing.length > 0 || waiting || confirm.isPending) return;
    setTried(true);
    const next = withResults(plan, results);
    if (next !== plan) {
      before.current = plan;
      changePlan(next);
      setWaiting('save');
    } else if (saveError) {
      // The plan already has these results but they didn't save, so changing it again does
      // nothing: save it again instead.
      before.current ??= plan;
      retrySave();
      setWaiting('retry');
    } else {
      before.current ??= plan;
      setWaiting('save');
    }
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Which courses did you pass?</DialogTitle>
          <DialogDescription>
            From “{openPlan.name}”. Confirming copies {quarters.length === 1 ? 'this quarter' : 'these quarters'} into
            all your plans, since your past is the same in each, and locks {quarters.length === 1 ? 'it' : 'them'}.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {quarters.map((q) => (
            <section key={q} aria-label={quarterLabel(q)} className="space-y-2">
              <h3 className="text-sm font-medium">{quarterLabel(q)}</h3>
              {plan.coursesIn(q).length === 0 && <p className="text-sm text-muted-foreground">No courses</p>}
              {plan.coursesIn(q).map((c) => {
                const retaken = plan.attempts(c.code).some((a) => a.quarter > q);
                const result = results.get(key(q, c.code));
                const choose = (r: Result) => setResults(new Map(results).set(key(q, c.code), r));
                return (
                  <fieldset key={c.code} className="flex items-center justify-between gap-3 text-sm">
                    <legend className="sr-only">{`${c.code} in ${quarterLabel(q)}`}</legend>
                    <span>
                      {c.code} <span className="text-muted-foreground">{c.title}</span>
                    </span>
                    <span className="flex shrink-0 gap-3">
                      {(['completed', 'failed'] as const).map((r) => (
                        <label key={r} className="flex items-center gap-1">
                          <input
                            type="radio"
                            name={key(q, c.code)}
                            checked={result === r}
                            disabled={retaken}
                            onChange={() => choose(r)}
                          />
                          {r === 'completed' ? 'Passed' : 'Failed'}
                        </label>
                      ))}
                    </span>
                  </fieldset>
                );
              })}
            </section>
          ))}
        </div>
        {missing.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Choose Passed or Failed for {missing.map((c) => c.code).join(', ')}.
          </p>
        )}
        {waiting && !confirmNow && !confirm.isPending && (
          <p className="text-sm text-muted-foreground" role="status">
            Saving your results…
          </p>
        )}
        {tried && saveError && !waiting && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <p className="text-destructive" role="alert">
              Your results couldn't be saved: {saveError}
            </p>
            <Button size="sm" variant="outline" className="h-7" onClick={submit}>
              Try again
            </Button>
          </div>
        )}
        {confirm.isError && (
          <p className="text-sm text-destructive" role="alert">
            Couldn't confirm: {confirm.error.message}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Not now
          </Button>
          <Button disabled={missing.length > 0 || waiting !== null || confirm.isPending} onClick={submit}>
            Confirm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// The plan with each chosen result. A retaken attempt is already failed and can't be
// changed in the dialog, so setStatus never has to change one.
function withResults(plan: DegreePlan, results: Map<string, Result>): DegreePlan {
  return [...results].reduce((p, [k, r]) => {
    const split = k.indexOf('|');
    const [q, code] = [Number(k.slice(0, split)), k.slice(split + 1)];
    return p.statusIn(q, code) === r ? p : p.setStatus(q, code, r);
  }, plan);
}
