import { useParams } from 'react-router';
import BackLink from '@/components/layout/BackLink';
import CourseLink from '@/components/courses/CourseLink';
import StatusBadge from '@/components/plan/StatusBadge';
import PrerequisiteGraph from '@/components/courses/PrerequisiteGraph';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { quarterLabel } from '@/domain/DegreePlan';
import { usePlan } from '@/state/PlanContext';
import { useCatalog } from '@/api/queries';

export default function CoursePage() {
  const { code = '' } = useParams();
  const catalog = useCatalog();
  const { plan } = usePlan();
  const course = catalog.find(code);

  if (!course) {
    return (
      <div className="space-y-4">
        <BackLink />
        <h1 className="text-2xl font-semibold">Course not found</h1>
        <p className="text-muted-foreground">No offered course has the code {code}. Search all courses instead.</p>
      </div>
    );
  }

  const satisfies = catalog.requirementsSatisfiedBy(course.code);
  const requiredBy = catalog.coursesRequiring(course.code);
  const attempts = plan.attempts(course.code);
  // AP or transfer credit that stands in for this course, which counts as completed.
  const credit = plan.creditFor(course.code);
  const STATUS = { planned: 'Planned', completed: 'Completed', failed: 'Failed' } as const;

  return (
    <div className="space-y-6">
      <BackLink />
      <div>
        <h1 className="text-2xl font-semibold">
          {course.code}: {course.title}
        </h1>
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge variant="secondary">{course.units} units</Badge>
          {attempts.map((a) => (
            <StatusBadge key={a.quarter} status={a.status}>
              {STATUS[a.status]} in {quarterLabel(a.quarter)}
            </StatusBadge>
          ))}
          {credit && <StatusBadge status="completed">Completed with credit: {credit.description}</StatusBadge>}
        </div>
      </div>
      <p className="max-w-prose">{course.description}</p>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Prerequisites</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {course.prerequisites.length === 0 ? (
              <p className="text-muted-foreground">None</p>
            ) : (
              <ul className="list-disc space-y-1 pl-5">
                {course.prerequisites.map((group) => (
                  <li key={group.join()}>
                    {group.map((p, i) => (
                      <span key={p}>
                        {i > 0 && ' or '}
                        <CourseLink code={p} />
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Satisfies</CardTitle>
            <CardDescription>Degree requirements this course counts toward.</CardDescription>
          </CardHeader>
          <CardContent className="text-sm">
            {satisfies.length === 0 ? (
              <p className="text-muted-foreground">Not required by the major or this plan's emphasis</p>
            ) : (
              <ul className="list-disc space-y-1 pl-5">
                {satisfies.map((r) => (
                  <li key={r.description}>{r.description}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {course.prerequisites.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Prerequisite chain</CardTitle>
            <CardDescription>Every course to take before {course.code}, and the prerequisites of those.</CardDescription>
          </CardHeader>
          <CardContent>
            <PrerequisiteGraph code={course.code} />
          </CardContent>
        </Card>
      )}

      {requiredBy.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Prerequisite for{' '}
          {requiredBy.map((c, i) => (
            <span key={c.code}>
              {i > 0 && ', '}
              <CourseLink code={c.code} />
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
