import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { TERMS } from '@/domain/DegreePlan';

// How many placeholder years, requirements and course cards to show: enough to fill the
// first screen.
const SKELETON_YEARS = 2;
const SKELETON_REQUIREMENTS = 5;
const SKELETON_COURSES = 9;

// The page's shape while its data loads, so nothing jumps when it arrives. It follows the
// address: the plan, the course list, a course, a shared plan, or the log-in card.
export default function PageSkeleton() {
  const { pathname } = useLocation();
  let body = <PlanSkeleton />;
  if (pathname === '/login' || pathname === '/signup') body = <AuthSkeleton />;
  else if (pathname === '/courses') body = <CoursesSkeleton />;
  else if (pathname.startsWith('/courses/')) body = <CourseSkeleton />;
  else if (pathname.startsWith('/shared/')) body = <SharedPlanSkeleton />;

  return (
    <div role="status" aria-label="Loading" aria-busy="true">
      <span className="sr-only">Loading…</span>
      {body}
    </div>
  );
}

// The app's header: the logo, the navigation and the account menu.
function Header() {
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
function SharedHeader() {
  return (
    <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 border-b px-4 pt-6 pb-4">
      <Skeleton className="h-7 w-48" />
      <Skeleton className="h-4 w-36" />
    </div>
  );
}

function PlanSkeleton() {
  return (
    <>
      <Header />
      <PlanBody title={<Skeleton className="h-7 w-40" />} />
    </>
  );
}

// A shared plan's page has a larger title, its name.
function SharedPlanSkeleton() {
  return (
    <>
      <SharedHeader />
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

function CoursesSkeleton() {
  return (
    <>
      <Header />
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

function CourseSkeleton() {
  return (
    <>
      <Header />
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

function AuthSkeleton() {
  return (
    <div className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-6 px-4 py-10">
      <div className="flex items-center justify-center gap-2">
        <Skeleton className="size-8 rounded-md" />
        <Skeleton className="h-5 w-40" />
      </div>
      <Card>
        <CardHeader className="space-y-2">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-4 w-56" />
        </CardHeader>
        <CardContent className="space-y-4">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
          <Skeleton className="h-9 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}
