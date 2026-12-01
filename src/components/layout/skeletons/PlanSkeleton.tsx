import type { ReactNode } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { TERMS } from '@/domain/DegreePlan';
import HeaderSkeleton, { SharedHeaderSkeleton } from '@/components/layout/skeletons/HeaderSkeleton';

// How many placeholder years and requirements to show: enough to fill the first screen.
const SKELETON_YEARS = 2;
const SKELETON_REQUIREMENTS = 5;

// The plan page while it loads.
export default function PlanSkeleton() {
  return (
    <>
      <HeaderSkeleton />
      <PlanBody title={<Skeleton className="h-7 w-40" />} />
    </>
  );
}

// A shared plan's page has a larger title, its name.
export function SharedPlanSkeleton() {
  return (
    <>
      <SharedHeaderSkeleton />
      <PlanBody title={<Skeleton className="h-8 w-48" />} />
    </>
  );
}

// The plan's title, summary, years and requirements, under either header.
function PlanBody({ title }: { title: ReactNode }) {
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      {title}
      <Card className="gap-3 py-4">
        <CardContent className="space-y-3">
          <Skeleton className="h-5 w-3/4 max-w-xl" />
          <Skeleton className="h-2.5 w-full rounded-full" />
          <Skeleton className="h-4 w-64" />
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-6">
          {Array.from({ length: SKELETON_YEARS }, (_, year) => (
            <div key={year} className="space-y-2">
              <Skeleton className="h-6 w-20" />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {TERMS.map((term) => (
                  <Card key={term} className="gap-3 py-3">
                    <CardContent className="space-y-2 px-3">
                      <Skeleton className="h-4 w-16" />
                      <Skeleton className="h-12 w-full" />
                      <Skeleton className="h-12 w-full" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
        <Card className="gap-4">
          <CardHeader className="space-y-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-48" />
          </CardHeader>
          <CardContent className="space-y-4">
            {Array.from({ length: SKELETON_REQUIREMENTS }, (_, i) => (
              <div key={i} className="flex gap-2">
                <Skeleton className="size-4 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-4/5" />
                  <Skeleton className="h-6 w-3/5" />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
