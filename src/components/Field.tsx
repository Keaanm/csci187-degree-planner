import { useEffect, useId, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { cloneElement } from 'react';

// After a form is sent with problems, moves focus to the first field with one, so the
// student lands on it (and a screen reader reads its error) instead of staying on the
// button. Put `ref` on the form and call `focusInvalid` after checking the fields.
export function useFocusFirstInvalid() {
  const ref = useRef<HTMLFormElement>(null);
  // Bumped on every check, so the focus moves after React has marked the fields invalid.
  const [checks, setChecks] = useState(0);
  useEffect(() => {
    if (checks > 0) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [checks]);
  return { ref, focusInvalid: () => setChecks((n) => n + 1) };
}

// A label above one input, with an optional hint and error below it. Both are tied to the
// input, so screen readers read them, and an error marks the input invalid.
export default function Field({ label, hint, error, children }: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactElement<{ id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }>;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  // An error takes the hint's place, since it usually says the same thing more urgently.
  const showHint = hint && !error;
  const describedBy = (error ? errorId : showHint ? hintId : '') || undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {cloneElement(children, {
        id,
        'aria-describedby': describedBy,
        ...(error ? { 'aria-invalid': true } : {}),
      })}
      {showHint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
