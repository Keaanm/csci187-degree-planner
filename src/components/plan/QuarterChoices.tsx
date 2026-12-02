import { MAX_UNITS_PER_QUARTER, quarterLabel } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';

// The body of a "which quarter?" popover: a heading, `quarters` with their units so far,
// and `error` (why the last choice didn't work) under them.
export default function QuarterChoices({ heading, quarters, onChoose, error }: {
  heading: string;
  quarters: number[];
  onChoose: (quarter: number) => void;
  error: string;
}) {
  const { plan } = usePlan();
  return (
    <>
      <p className="px-2 pb-2 text-sm font-medium">{heading}</p>
      {quarters.length === 0 && (
        <p className="px-2 pb-1 text-sm text-muted-foreground">There's no quarter left to put it in.</p>
      )}
      <ul className="max-h-72 overflow-y-auto">
        {quarters.map((q) => (
          <li key={q}>
            <button
              type="button"
              className="flex w-full justify-between rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
              onClick={() => onChoose(q)}
            >
              {quarterLabel(q)}
              <span className="text-muted-foreground">
                {plan.unitsIn(q)}/{MAX_UNITS_PER_QUARTER}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p className="px-2 pt-2 text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
