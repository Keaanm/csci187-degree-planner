import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import HeaderSkeleton from '@/components/layout/skeletons/HeaderSkeleton';

// One course's page while it loads.
export default function CourseSkeleton() {
  return (
    <>
      <HeaderSkeleton />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <Skeleton className="h-4 w-24" />
        <div className="space-y-3">
          <Skeleton className="h-8 w-2/3 max-w-lg" />
          <Skeleton className="h-5 w-40" />
        </div>
        <Skeleton className="h-12 w-full max-w-prose" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <Card key={i}>
              <CardContent className="space-y-3">
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </CardContent>
            </Card>
          ))}
        </div>
      </main>
    </>
  );
}
