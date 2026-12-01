import { Button } from '@/components/ui/button';
import { usePlan } from '@/state/PlanContext';

// The plan saves itself; this shows how that's going, quietly next to the plan's name, and
// only stands out when a save fails.
export default function SaveStatus() {
  const { saved, lastSaved, saving, saveError, retrySave } = usePlan();

  if (saveError) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-destructive" role="alert">
          Couldn't save: {saveError}
        </span>
        <Button size="sm" variant="outline" className="h-7" onClick={retrySave}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <p className="text-sm text-muted-foreground" role="status" aria-label="Save status">
      {saving ? 'Saving…' : saved ? savedText(lastSaved) : 'Unsaved changes'}
    </p>
  );
}

function savedText(lastSaved: string | null): string {
  // A plan nobody has saved yet says nothing: it saves itself once it changes.
  if (!lastSaved) return '';
  const saved = new Date(lastSaved);
  const today = saved.toDateString() === new Date().toDateString();
  return `Saved ${today ? saved.toLocaleTimeString([], { timeStyle: 'short' }) : saved.toLocaleDateString([], { dateStyle: 'medium' })}`;
}
