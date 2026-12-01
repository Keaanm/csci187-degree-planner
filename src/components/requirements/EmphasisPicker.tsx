import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { usePlans } from '@/state/PlansContext';
import { usePrograms, useUpdatePlan } from '@/api/queries';

// Chooses the open plan's CS emphasis, which decides which requirements it checks.
export default function EmphasisPicker() {
  const { openPlan, planId } = usePlans();
  const programs = usePrograms();
  const update = useUpdatePlan();
  const emphases = programs.filter((p) => p.kind === 'emphasis');
  const current = openPlan.programId;
  // While a change saves, show the new choice.
  const shown = update.isPending && update.variables.planId === planId ? update.variables.programId : current;

  return (
    <div className="space-y-1.5">
      <label htmlFor="emphasis-picker" className="text-sm font-medium">
        Emphasis
      </label>
      <NativeSelect
        id="emphasis-picker"
        size="sm"
        value={shown ?? ''}
        disabled={update.isPending}
        onChange={(e) => update.mutate({ planId, programId: e.target.value ? Number(e.target.value) : null })}
      >
        <NativeSelectOption value="">Choose an emphasis</NativeSelectOption>
        {emphases.map((p) => (
          <NativeSelectOption key={p.programId} value={p.programId}>
            {p.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {current === null && !update.isPending && (
        <p className="text-sm text-muted-foreground">Choose your emphasis to see its requirements.</p>
      )}
      {update.isError && (
        <p className="text-sm text-destructive" role="alert">
          Couldn't change the emphasis: {update.error.message}
        </p>
      )}
    </div>
  );
}
