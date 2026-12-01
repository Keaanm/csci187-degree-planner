import { useEffect, useRef, useState } from 'react';
import type { DegreePlan } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import { usePlans } from '@/state/PlansContext';
import { useConfirmQuarters } from '@/api/queries';

export type Result = 'completed' | 'failed';
const key = (quarter: number, code: string) => `${quarter}|${code}`;

// The "Which courses did you pass?" dialog's state: each course's chosen result in the
// quarters from `first` to `last`, and saving then confirming them. `onClose` runs once
// they're confirmed.
export function useConfirmResults({ first, last, onClose }: { first: number; last: number; onClose: () => void }) {
  const { plan, changePlan, saved, saving, saveError, retrySave } = usePlan();
  const { planId } = usePlans();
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

  return {
    quarters,
    resultOf: (quarter: number, code: string) => results.get(key(quarter, code)),
    choose: (quarter: number, code: string, result: Result) =>
      setResults(new Map(results).set(key(quarter, code), result)),
    // Courses with no result chosen yet.
    missing,
    submit,
    busy: waiting !== null || confirm.isPending,
    // Saving the results, before confirming starts.
    savingResults: waiting !== null && !confirmNow && !confirm.isPending,
    // Why the results didn't save, once the student has tried.
    saveFailure: tried && !waiting && saveError ? saveError : null,
    confirmFailure: confirm.isError ? confirm.error.message : null,
  };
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
