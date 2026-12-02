import { useEffect, useState } from 'react';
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
import { COURSE_STATUS_LABELS, calendarTerm, courseKey, lastEndedQuarter, quarterLabel } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import { usePlans } from '@/state/PlansContext';
import { useConfirmedThrough, useMe, useUnlockQuarters } from '@/api/queries';
import { useConfirmResults } from '@/hooks/useConfirmResults';
import { TOUCH_TARGET } from '@/lib/touchTarget';

// Shown in the plan's summary: once quarters have ended and have courses, asks the student
// which courses in them they passed. Confirming saves the results, copies those quarters into every plan,
// and locks them. `today` is for the tests; otherwise it's today, kept up to date (see useToday).
export default function FinishedQuarters({ today: todayProp }: { today?: Date }) {
  const student = useMe();
  const { plan } = usePlan();
  const confirmed = useConfirmedThrough();
  const [editing, setEditing] = useState<'new' | 'all' | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const now = useToday();
  const today = todayProp ?? now;
  if (!student) return null;
  const last = lastEndedQuarter(student.startYear, today);
  if (last === null) return null;
  const lastTerm = calendarTerm(student.startYear, last);

  // Ended quarters that aren't confirmed are asked about once the open plan has courses in
  // them. Confirming copies the open plan's quarters into every plan, so an empty plan isn't
  // asked: confirming it would empty those quarters everywhere.
  const askToConfirm = plan.hasCoursesBetween(confirmed + 1, last);
  return (
    <>
      {askToConfirm ? (
        <Alert>
          <CalendarCheck />
          <AlertTitle>
            {confirmed + 1 === last
              ? `${quarterLabel(last)} (${lastTerm}) has ended`
              : `${quarterLabel(confirmed + 1)} to ${quarterLabel(last)} (${lastTerm}) have ended`}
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
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground pointer-coarse:gap-x-3 pointer-coarse:gap-y-5">
          Results confirmed through {quarterLabel(confirmed)}.
          <Button variant="link" size="sm" className={`${TOUCH_TARGET} h-auto p-0`} onClick={() => setEditing('all')}>
            Change results
          </Button>
          <span aria-hidden="true">·</span>
          {/* Change results only changes Completed and Failed, so a course that was left out, or
              is in the wrong quarter, needs the quarters unlocked. */}
          <Button variant="link" size="sm" className={`${TOUCH_TARGET} h-auto p-0`} onClick={() => setUnlocking(true)}>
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

const HOUR_MS = 60 * 60 * 1000;

// Today's date, checked again when the window comes back into focus and every hour, so a
// tab left open past the end of a quarter still offers "Confirm results".
function useToday(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    window.addEventListener('focus', refresh);
    const timer = setInterval(refresh, HOUR_MS);
    return () => {
      window.removeEventListener('focus', refresh);
      clearInterval(timer);
    };
  }, []);
  return now;
}

function ConfirmDialog({ first, last, onClose }: { first: number; last: number; onClose: () => void }) {
  const { plan } = usePlan();
  const { openPlan } = usePlans();
  const { quarters, resultOf, choose, missing, submit, busy, savingResults, saveFailure, confirmFailure } =
    useConfirmResults({ first, last, onClose });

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
                const result = resultOf(q, c.code);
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
                            name={courseKey(q, c.code)}
                            checked={result === r}
                            disabled={retaken}
                            onChange={() => choose(q, c.code, r)}
                          />
                          {COURSE_STATUS_LABELS[r]}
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
            Choose Completed or Failed for {missing.map((c) => c.code).join(', ')}.
          </p>
        )}
        {savingResults && (
          <p className="text-sm text-muted-foreground" role="status">
            Saving your results…
          </p>
        )}
        {saveFailure && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <p className="text-destructive" role="alert">
              Your results couldn't be saved: {saveFailure}
            </p>
            <Button size="sm" variant="outline" className="h-7" onClick={submit}>
              Try again
            </Button>
          </div>
        )}
        {confirmFailure && (
          <p className="text-sm text-destructive" role="alert">
            Couldn't confirm: {confirmFailure}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Not now
          </Button>
          <Button disabled={missing.length > 0 || busy} onClick={submit}>
            Confirm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
