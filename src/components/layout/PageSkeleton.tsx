import { useLocation } from 'react-router';
import AuthSkeleton from '@/components/layout/skeletons/AuthSkeleton';
import CourseSkeleton from '@/components/layout/skeletons/CourseSkeleton';
import CoursesSkeleton from '@/components/layout/skeletons/CoursesSkeleton';
import PlanSkeleton, { SharedPlanSkeleton } from '@/components/layout/skeletons/PlanSkeleton';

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
