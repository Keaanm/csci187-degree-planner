import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { usePlan } from '@/state/PlanContext';
import { usePlans } from '@/state/PlansContext';

// Shown while another plan waits for the open plan's changes to save: the student can
// stay, or switch now and lose them.
export default function SwitchPlanDialog({ open, onStay, onSwitchNow }: {
  open: boolean;
  onStay: () => void;
  onSwitchNow: () => void;
}) {
  const { openPlan } = usePlans();
  const { saveError } = usePlan();
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onStay()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{saveError ? 'Switch plans without saving?' : 'Your changes are still saving'}</DialogTitle>
          <DialogDescription>
            {saveError
              ? `Your latest changes to “${openPlan.name}” couldn't be saved. If you switch now, they'll be lost.`
              : `The other plan opens as soon as they're saved. If you switch now, they'll be lost.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onStay}>
            Stay on this plan
          </Button>
          <Button variant="destructive" onClick={onSwitchNow}>
            Switch now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
