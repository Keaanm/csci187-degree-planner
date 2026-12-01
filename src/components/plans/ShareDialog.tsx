import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { usePlans } from '@/state/PlansContext';
import { useSharePlan, useStopSharing } from '@/api/queries';

// Turns the open plan's read-only link on or off, and shows the link to copy.
export default function ShareDialog({ onClose }: { onClose: () => void }) {
  const { openPlan, planId } = usePlans();
  // Getting the link of a plan that's already shared, and turning it on, are the same
  // request, but they fail with different messages, so each has its own mutation.
  const existing = useSharePlan();
  const share = useSharePlan();
  const stop = useStopSharing();
  const [confirmingOff, setConfirmingOff] = useState(false);

  // Sharing again returns the same link, so a plan that's already shared shows it. Only
  // once, when the dialog opens: turning the link on already returns it. (The ref also
  // stops React's development double run of effects from asking twice.)
  const needsExisting = useRef(openPlan.shared);
  const { mutate: getExisting } = existing;
  useEffect(() => {
    if (!needsExisting.current) return;
    needsExisting.current = false;
    getExisting(planId);
  }, [getExisting, planId]);

  const token = openPlan.shared ? (share.data ?? existing.data ?? null) : null;

  // Clearing the link also unmounts ShareLink, which forgets whether it was copied.
  const turnOff = () =>
    stop.mutate(planId, {
      onSuccess: () => {
        share.reset();
        existing.reset();
      },
    });

  const error = stop.isError
    ? `Couldn't turn the link off: ${stop.error.message}`
    : share.isError
      ? `Couldn't turn the link on: ${share.error.message}`
      : existing.isError && openPlan.shared
        ? `Couldn't get the link: ${existing.error.message}`
        : '';

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share “{openPlan.name}”</DialogTitle>
          <DialogDescription>
            Anyone with the link, like your advisor, can see this plan without logging in: its courses, other credit,
            emphasis and requirements, as last saved. They can't change it or see your email.
          </DialogDescription>
        </DialogHeader>
        {!openPlan.shared && <p className="text-sm">The link is off.</p>}
        {openPlan.shared && !token && existing.isPending && (
          <p className="text-sm text-muted-foreground" role="status">
            Getting the link…
          </p>
        )}
        {token && <ShareLink link={`${window.location.origin}/shared/${token}`} />}
        {error && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <p className="text-destructive" role="alert">
              {error}
            </p>
            {existing.isError && openPlan.shared && !stop.isError && (
              <Button size="sm" variant="outline" className="h-7" onClick={() => getExisting(planId)}>
                Try again
              </Button>
            )}
          </div>
        )}
        <DialogFooter>
          {openPlan.shared ? (
            <Button variant="destructive" disabled={stop.isPending} onClick={() => setConfirmingOff(true)}>
              Turn off link
            </Button>
          ) : (
            <Button disabled={share.isPending} onClick={() => share.mutate(planId)}>
              Turn on link
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
      <TurnOffDialog open={confirmingOff} onOpenChange={setConfirmingOff} onTurnOff={turnOff} />
    </Dialog>
  );
}

// The link in a box, with a button to copy it.
function ShareLink({ link }: { link: string }) {
  const [copy, setCopy] = useState<'copied' | 'byHand' | null>(null);
  const linkBox = useRef<HTMLInputElement>(null);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopy('copied');
    } catch {
      // No clipboard (a page served over plain http) or no permission: select the link so
      // the student can copy it themselves.
      setCopy('byHand');
      linkBox.current?.focus();
      linkBox.current?.select();
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex gap-2">
        <Input ref={linkBox} readOnly value={link} aria-label="Share link" onFocus={(e) => e.target.select()} />
        <Button variant="outline" onClick={copyLink}>
          {copy === 'copied' ? 'Copied' : 'Copy link'}
        </Button>
      </div>
      {copy === 'byHand' && (
        <p className="text-xs text-muted-foreground" role="status">
          Press Ctrl+C (⌘C on a Mac) to copy the link.
        </p>
      )}
    </div>
  );
}

// Turning the link off breaks it for everyone it was sent to, so it asks first.
function TurnOffDialog({ open, onOpenChange, onTurnOff }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTurnOff: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Turn off the link?</AlertDialogTitle>
          <AlertDialogDescription>
            Anyone you sent it to, like your advisor, can't open it anymore. Turning the link on again makes a new
            one.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it on</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onTurnOff}>
            Turn off link
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
