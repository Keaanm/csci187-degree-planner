import { Card, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import HeaderSkeleton from '@/components/layout/skeletons/HeaderSkeleton';

// How many placeholder course cards to show: enough to fill the first screen.
const SKELETON_COURSES = 9;

// The course list while it loads.
export default function CoursesSkeleton() {
  return (
    <>
      <HeaderSkeleton />
      <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-9 w-full max-w-md" />
        <Skeleton className="h-4 w-28" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: SKELETON_COURSES }, (_, i) => (
            <Card key={i} className="gap-2">
              <CardHeader className="space-y-2">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-4 w-4/5" />
              </CardHeader>
            </Card>
          ))}
        </div>
      </main>
    </>
  );
}
