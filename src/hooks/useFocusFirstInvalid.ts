import { useEffect, useRef, useState } from 'react';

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
