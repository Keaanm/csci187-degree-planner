import { useEffect, useRef, useState } from 'react';
import { CircleAlert, LogOut, X } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { calendarTerm } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import type { Student } from '@/api/client';
import { useLogOut } from '@/api/queries';

// A round avatar with the student's initial, opening a menu with their email and Log out.
// With unsaved changes, logging out asks first:
// it logs out by itself as soon as the changes save, or right away if the student chooses
// to lose them.
export default function AccountMenu({ student }: { student: Student }) {
  const { saved, saveError } = usePlan();
  const logOut = useLogOut();
  const [confirming, setConfirming] = useState(false);
  // "Log out" with unsaved changes asks first, once the menu has closed.
  const askToLogOut = useRef(false);
  const { mutate: logOutNow } = logOut;

  // Logging out waits for the changes to save. The dialog hides once they have, and
  // confirming ends when the logout does, so a failed one doesn't ask again later.
  const waitingToLogOut = confirming && !logOut.isPending;
  useEffect(() => {
    if (waitingToLogOut && saved) logOutNow(undefined, { onSettled: () => setConfirming(false) });
  }, [waitingToLogOut, saved, logOutNow]);

  return (
    <div className="relative flex items-center gap-2 text-sm">
      {/* Floats just below the header, so on a phone it doesn't squeeze the navigation. */}
      {logOut.isError && (
        <Alert variant="destructive" className="absolute top-full right-0 z-30 mt-3 w-72 max-w-[calc(100vw-2rem)] pr-10 shadow-md">
          <CircleAlert />
          <AlertTitle>Couldn't log out</AlertTitle>
          <AlertDescription>{logOut.error.message.replace(/\.?$/, '.')} You're still logged in.</AlertDescription>
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-2 right-2 size-7"
            aria-label="Dismiss"
            onClick={() => logOut.reset()}
          >
            <X />
          </Button>
        </Alert>
      )}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          className="rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          aria-label={`Account: ${student.email}`}
          disabled={logOut.isPending}
        >
          <Avatar>
            <AvatarFallback className="bg-primary text-sm font-medium text-primary-foreground">
              {student.email.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        </DropdownMenuTrigger>
        {/* The confirm dialog opens once the menu has closed, so it keeps focus. */}
        <DropdownMenuContent
          align="end"
          className="w-64"
          onCloseAutoFocus={(e) => {
            if (!askToLogOut.current) return;
            e.preventDefault();
            askToLogOut.current = false;
            setConfirming(true);
          }}
        >
          <DropdownMenuLabel className="font-normal">
            <div className="truncate text-sm font-medium text-foreground" title={student.email}>
              {student.email}
            </div>
            <div className="text-xs text-muted-foreground">Started {calendarTerm(student.startYear, 0)}</div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              if (saved) logOut.mutate();
              else askToLogOut.current = true;
            }}
          >
            <LogOut /> Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={waitingToLogOut && !saved} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{saveError ? 'Log out without saving?' : 'Your changes are still saving'}</DialogTitle>
            <DialogDescription>
              {saveError
                ? "Your latest changes couldn't be saved. If you log out now, they'll be lost."
                : "You'll be logged out as soon as they're saved. If you log out now, they'll be lost."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Stay logged in
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirming(false);
                logOut.mutate();
              }}
            >
              Log out now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
