import { useId } from 'react';
import type { ReactElement } from 'react';
import { cloneElement } from 'react';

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
