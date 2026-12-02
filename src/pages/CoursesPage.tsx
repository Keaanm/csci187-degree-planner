import { useId, useState } from 'react';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router';
import StatusBadge from '@/components/plan/StatusBadge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { byCode } from '@/domain/Course';
import { usePlan } from '@/state/PlanContext';
import { useCatalog } from '@/api/queries';

export default function CoursesPage() {
  const catalog = useCatalog();
  const { plan } = usePlan();
  // The search is in the URL so "All courses" on a course page can come back to it.
  // The box keeps its own text, so fast typing never waits on the URL to catch up.
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const location = useLocation();
  // A link or back/forward can change q while this page stays open; typing only replaces it.
  const navigationType = useNavigationType();
  const [seenKey, setSeenKey] = useState(location.key);
  if (location.key !== seenKey) {
    setSeenKey(location.key);
    if (navigationType !== 'REPLACE') setSearch(searchParams.get('q') ?? '');
  }
  const matches = catalog.search(search).toSorted(byCode);
  const searchId = useId();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Courses</h1>
      <div className="max-w-xl space-y-2">
        <label htmlFor={searchId} className="text-sm font-medium">
          Search courses
        </label>
        <Input
          id={searchId}
          type="search"
          placeholder="Code, title or description"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setSearchParams(e.target.value ? { q: e.target.value } : {}, { replace: true });
          }}
        />
      </div>
      <p className="text-sm text-muted-foreground" role="status">
        {matches.length === 0
          ? `No courses match “${search.trim()}”. Try a course code like CSCI 61, or fewer words.`
          : `${matches.length} of ${catalog.courses.length} courses`}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {matches.map((c) => (
          <Link
            key={c.code}
            to={`/courses/${encodeURIComponent(c.code)}`}
            state={{ backTo: location.pathname + location.search }}
            className="rounded-xl"
          >
            <Card className="h-full gap-2 transition-colors hover:bg-accent">
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2 text-base">
                  {c.code}
                  {plan.isCompleted(c.code) ? (
                    <StatusBadge status="completed">Completed</StatusBadge>
                  ) : (
                    plan.hasCourse(c.code) ? (
                      <StatusBadge status="planned">Planned</StatusBadge>
                    ) : (
                      plan.attempts(c.code).length > 0 && <StatusBadge status="failed">Failed</StatusBadge>
                    )
                  )}
                </CardTitle>
                <CardDescription>
                  {c.title} · {c.units} units
                </CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
