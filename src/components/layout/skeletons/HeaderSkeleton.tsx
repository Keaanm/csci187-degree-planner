import { Skeleton } from '@/components/ui/skeleton';

// The app's header: the logo, the navigation and the account menu.
export default function HeaderSkeleton() {
  return (
    <div className="border-b">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-5">
          <Skeleton className="size-7 rounded-md" />
          <Skeleton className="hidden h-4 w-36 sm:block" />
          <Skeleton className="h-4 w-14" />
          <Skeleton className="h-4 w-14" />
        </div>
        <Skeleton className="size-8 rounded-full" />
      </div>
    </div>
  );
}

// A shared plan's header, with no navigation or account.
export function SharedHeaderSkeleton() {
  return (
    <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 border-b px-4 pt-6 pb-4">
      <Skeleton className="h-7 w-48" />
      <Skeleton className="h-4 w-36" />
    </div>
  );
}
