import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Link2, Pencil, Plus, Trash2 } from 'lucide-react';
import DeletePlanDialog from '@/components/plans/DeletePlanDialog';
import NewPlanDialog from '@/components/plans/NewPlanDialog';
import RenamePlanDialog from '@/components/plans/RenamePlanDialog';
import ShareDialog from '@/components/plans/ShareDialog';
import SwitchPlanDialog from '@/components/plans/SwitchPlanDialog';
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
import { usePlan } from '@/state/PlanContext';
import { usePlans } from '@/state/PlansContext';

type OpenDialog = 'new' | 'rename' | 'delete' | 'share' | null;

// The open plan's name, as a menu: it lists the student's plans to switch between, and
// makes, renames, shares and deletes plans, each in its own dialog. "New plan" and "Share"
// are buttons beside it too.
// Opening another plan waits until the open plan's changes are saved, so none are lost.
export default function PlanSwitcher() {
  const { plans, openPlan: current, planId, selectPlan, opening } = usePlans();
  const { saved } = usePlan();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const shareLabel = current.shared ? 'Sharing' : 'Share';
  // The dialog picked from the menu, opened when the menu has closed.
  const chosen = useRef<OpenDialog>(null);
  // A plan to open as soon as the open plan's changes are saved. It never needs clearing
  // once it opens: opening a plan remounts everything inside PlanProvider, this included.
  const [waitingFor, setWaitingFor] = useState<number | null>(null);

  useEffect(() => {
    if (waitingFor !== null && saved) selectPlan(waitingFor);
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
      {/* The two things students look for most, in view as well as in the menu. On a phone
          they're icons, with the same names for screen readers. */}
      <Button variant="outline" size="sm" onClick={() => setDialog('new')} disabled={opening} aria-label="New plan">
        <Plus /> <span className="hidden sm:inline">New plan</span>
      </Button>
      <Button variant="outline" size="sm" onClick={() => setDialog('share')} disabled={opening} aria-label={shareLabel}>
        <Link2 /> <span className="hidden sm:inline">{shareLabel}</span>
      </Button>
      {opening && (
        <span className="text-sm text-muted-foreground" role="status">
          Opening…
        </span>
      )}

      {dialog === 'new' && <NewPlanDialog copyable={current} onClose={() => setDialog(null)} onCreated={open} />}
      {dialog === 'rename' && <RenamePlanDialog planId={planId} name={current.name} onClose={() => setDialog(null)} />}
      {dialog === 'share' && <ShareDialog onClose={() => setDialog(null)} />}
      {dialog === 'delete' && <DeletePlanDialog planId={planId} name={current.name} onClose={() => setDialog(null)} />}

      <SwitchPlanDialog
        open={waitingFor !== null && !saved}
        onStay={() => setWaitingFor(null)}
        onSwitchNow={() => {
          const id = waitingFor;
          setWaitingFor(null);
          if (id !== null) selectPlan(id);
        }}
      />
    </div>
  );
}
