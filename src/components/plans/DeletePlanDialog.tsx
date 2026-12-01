import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { usePlans } from '@/state/PlansContext';
import { useDeletePlan } from '@/api/queries';

// Deletes a plan, after asking, and opens the oldest plan left.
export default function DeletePlanDialog({ planId, name, onClose }: { planId: number; name: string; onClose: () => void }) {
  const { plans, selectPlan } = usePlans();
  const remove = useDeletePlan();
  // The oldest plan left opens instead. Delete is turned off for the only plan.
  const next = plans.find((p) => p.planId !== planId)?.planId;
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete “{name}”?</DialogTitle>
          <DialogDescription>
            The plan and all its courses are deleted. This can't be undone. Your oldest remaining plan opens instead.
          </DialogDescription>
        </DialogHeader>
        {remove.isError && (
          <p className="text-sm text-destructive" role="alert">
            Couldn't delete the plan: {remove.error.message}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Keep it
          </Button>
          <Button variant="destructive" disabled={remove.isPending} onClick={() =>
              next !== undefined &&
              remove.mutate({ planId, next }, { onSuccess: () => { onClose(); selectPlan(next); } })
            }>
            Delete plan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
