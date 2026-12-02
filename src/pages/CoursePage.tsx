import { Link, useParams } from 'react-router';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import AddToPlan from '@/components/plan/AddToPlan';
import BackLink from '@/components/layout/BackLink';
import CourseLink from '@/components/courses/CourseLink';
import StatusBadge from '@/components/plan/StatusBadge';
import PrerequisiteGraph from '@/components/courses/PrerequisiteGraph';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { Course } from '@/domain/Course';
import { COURSE_STATUS_LABELS, quarterLabel } from '@/domain/DegreePlan';
import type { DegreeRequirement } from '@/domain/DegreeRequirement';
import { usePlan } from '@/state/PlanContext';
import { useCatalog } from '@/api/queries';

export default function CoursePage() {
  const { code = '' } = useParams();
  const catalog = useCatalog();
  const course = catalog.find(code);

  if (!course) {
    return (
      <div className="space-y-4">
        <BackLink />
        <h1 className="text-2xl font-semibold">Course not found</h1>
        <p className="text-muted-foreground">
          No offered course has the code {code}.{' '}
          <Link to="/courses" className="underline underline-offset-4 hover:text-foreground">
            Search all courses
          </Link>{' '}
          instead.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <BackLink />
      <CourseHeading course={course} />
      <p className="max-w-prose">{course.description}</p>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <PrerequisitesCard course={course} />
        <SatisfiesCard requirements={catalog.requirementsSatisfiedBy(course.code)} />
      </div>

      {course.prerequisites.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Prerequisite chain</CardTitle>
            <CardDescription>Every course to take before {course.code}, and the prerequisites of those.</CardDescription>
          </CardHeader>
          <CardContent>
            {/* Keyed by course: following a link in the graph keeps this page mounted, and a new
                graph must check again whether it needs to scroll. */}
            <PrerequisiteGraph key={course.code} code={course.code} />
          </CardContent>
        </Card>
      )}

      <RequiredBy courses={catalog.coursesRequiring(course.code)} />
    </div>
  );
}

function CourseHeading({ course }: { course: Course }) {
  const { plan } = usePlan();
  // AP or transfer credit that stands in for this course, which counts as completed.
  const credit = plan.creditFor(course.code);
  return (
    <div>
      <h1 className="text-2xl font-semibold">
        {course.code}: {course.title}
      </h1>
      <div className="mt-2 flex flex-wrap gap-2">
        <Badge variant="secondary">{course.units} units</Badge>
        {plan.attempts(course.code).map((a) => (
          <StatusBadge key={a.quarter} status={a.status}>
            {COURSE_STATUS_LABELS[a.status]} in {quarterLabel(a.quarter)}
          </StatusBadge>
        ))}
        {credit && <StatusBadge status="completed">Completed with credit: {credit.description}</StatusBadge>}
      </div>
      {/* Straight from looking it up, without going back to the plan to search again. A course
          whose every attempt failed can be added again, as a retake. */}
      {!plan.hasCourse(course.code) && (
        <div className="mt-3">
          <AddToPlan
            code={course.code}
            after={plan.attempts(course.code).at(-1)?.quarter}
            trigger={
              <Button variant="outline" size="sm">
                <Plus /> Add to plan
              </Button>
            }
          />
        </div>
      )}
    </div>
  );
}

function PrerequisitesCard({ course }: { course: Course }) {
  return (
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
  );
}

function SatisfiesCard({ requirements }: { requirements: readonly DegreeRequirement[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Satisfies</CardTitle>
        <CardDescription>Degree requirements this course counts toward.</CardDescription>
      </CardHeader>
      <CardContent className="text-sm">
        {requirements.length === 0 ? (
          <p className="text-muted-foreground">Not required by the major or this plan's emphasis</p>
        ) : (
          <ul className="list-disc space-y-1 pl-5">
            {requirements.map((r) => (
              <li key={r.description}>{r.description}</li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function RequiredBy({ courses }: { courses: readonly Course[] }) {
  if (courses.length === 0) return null;
  return (
    <p className="text-sm text-muted-foreground">
      Prerequisite for{' '}
      {courses.map((c, i) => (
        <span key={c.code}>
          {i > 0 && ', '}
          <CourseLink code={c.code} />
        </span>
      ))}
    </p>
  );
}
