import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { usePlans } from '@/PlansContext';
import { useSharePlan, useStopSharing } from '@/queries';

// Turns the open plan's read-only link on or off, and shows the link to copy.
export default function ShareDialog({ onClose }: { onClose: () => void }) {
  const { openPlan, planId } = usePlans();
  const share = useSharePlan();
  const stop = useStopSharing();
  const [copied, setCopied] = useState(false);
  const { mutate } = share;
  // Sharing again returns the same link, so a plan that's already shared shows it.
  useEffect(() => {
    if (openPlan.shared) mutate(planId);
  }, [openPlan.shared, mutate, planId]);

  const token = openPlan.shared && share.isSuccess && share.variables === planId ? share.data : null;
  const link = token ? `${window.location.origin}/shared/${token}` : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // No clipboard (or no permission): the link is selected in the box to copy by hand.
      setCopied(false);
    }
  };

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
        {openPlan.shared && !token && !share.isError && (
          <p className="text-sm text-muted-foreground" role="status">
            Getting the link…
          </p>
        )}
        {token && (
          <div className="flex gap-2">
            <Input readOnly value={link} aria-label="Share link" onFocus={(e) => e.target.select()} />
            <Button variant="outline" onClick={copy}>
              {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
        )}
        {(share.isError || stop.isError) && (
          <p className="text-sm text-destructive" role="alert">
            {share.isError ? "Couldn't turn the link on" : "Couldn't turn the link off"}:{' '}
            {(share.error ?? stop.error)?.message}
          </p>
        )}
        <DialogFooter>
          {openPlan.shared ? (
            <Button
              variant="destructive"
              disabled={stop.isPending}
              onClick={() => stop.mutate(planId, { onSuccess: () => setCopied(false) })}
            >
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
    </Dialog>
  );
}
