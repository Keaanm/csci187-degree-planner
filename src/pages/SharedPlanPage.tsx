import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import type { SharedPlan as SharedPlanData } from '@/api/client';
import CourseStatusIcon from '@/components/plan/CourseStatusIcon';
import { SharedGraduationStatus } from '@/components/plan/GraduationStatus';
import { AfterGraduationDetail, QuarterFrame, QuarterGrid, YearDetail, YearTitle } from '@/components/plan/PlanGrid';
import RequirementStateIcon from '@/components/requirements/RequirementStateIcon';
import { afterGraduation as afterGraduationIn, requirementCounts } from '@/domain/graduation';
import Logo from '@/components/layout/Logo';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { COURSE_STATUS_LABELS, CREDIT_KIND_LABELS, YEARS, calendarTerm, yearQuarters } from '@/domain/DegreePlan';
import type { Credit, DegreePlan, RequirementProgress } from '@/domain/DegreePlan';
import { UnlistedCourse } from '@/domain/UnlistedCourse';
import UnlistedCourseNote from '@/components/plan/UnlistedCourseNote';
import { requirementsFor, usePrograms, useRequirements, useSharedPlan } from '@/api/queries';

// The same colors as the plan page's requirements panel: green completed, blue covered,
// plain not covered.
const REQUIREMENT_STATE: Record<RequirementProgress['state'], { label: string; color: string }> = {
  completed: { label: 'Completed', color: 'text-green-700 dark:text-green-500' },
  planned: { label: 'Covered by the plan', color: 'text-blue-700 dark:text-blue-400' },
  missing: { label: 'Not covered', color: 'text-muted-foreground' },
};

// A plan someone shared, read-only, for anyone with the link (no login needed).
export default function SharedPlanPage() {
  const { token = '' } = useParams();
  const shared = useSharedPlan(token);
  if (!shared) return <NotShared />;
  return <SharedPlan {...shared} />;
}

// A link that was turned off, never existed, or was cut short.
export function NotShared() {
  return (
    <Page>
      <div className="max-w-prose space-y-2">
        <h1 className="text-2xl font-semibold">This plan isn't shared</h1>
        <p className="text-muted-foreground">
          The student turned this link off, or it isn't a whole link. Ask them to share the plan again.
        </p>
      </div>
    </Page>
  );
}

// The header every shared page has, with no account or navigation.
function Page({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="flex items-center gap-2 font-semibold">
          <Logo className="size-7" />
          SCU Degree Planner
        </div>
        <span className="text-sm text-muted-foreground">A shared plan, read-only</span>
      </header>
      {children}
    </div>
  );
}

function SharedPlan({ plan, name, programId, startYear, lastSaved }: SharedPlanData) {
  const programs = usePrograms();
  const requirements = requirementsFor(useRequirements(), programs, programId);
  const progress = plan.requirementProgress(requirements);
  const counts = requirementCounts(progress, programId);
  const emphasis = programs.find((p) => p.programId === programId)?.name;
  // Like the plan page, quarters after the plan meets everything to graduate say so.
  const afterGraduation = afterGraduationIn(plan, requirements, programId);

  return (
    <Page>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{name}</h1>
        <p className="text-sm text-muted-foreground">
          {emphasis ? `${emphasis} emphasis` : 'No emphasis chosen'} · Started {calendarTerm(startYear, 0)}
          {lastSaved && ` · Last saved ${new Date(lastSaved).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`}
        </p>
      </div>
      <Card className="gap-3">
        <CardContent className="space-y-2">
          <SharedGraduationStatus plan={plan} requirements={requirements} startYear={startYear} emphasisId={programId} />
          <p className="text-sm">
            {counts.completed} of {counts.total} requirements completed, {counts.covered} more covered by the plan
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-6">
          {Array.from({ length: YEARS }, (_, year) => (
            <Year key={year} plan={plan} year={year} startYear={startYear} afterGraduation={afterGraduation} />
          ))}
          <Credits credits={plan.credits} />
        </div>
        <Requirements progress={progress} />
      </div>
    </Page>
  );
}

function Year({ plan, year, startYear, afterGraduation }: {
  plan: DegreePlan;
  year: number;
  startYear: number;
  afterGraduation: (quarter: number) => boolean;
}) {
  const quarters = yearQuarters(year);
  const units = quarters.reduce((sum, q) => sum + plan.unitsIn(q), 0);
  return (
    <section aria-labelledby={`shared-year-${year + 1}`} className="space-y-2">
      <h2 className="flex items-baseline">
        <YearTitle id={`shared-year-${year + 1}`} year={year} startYear={startYear} />{' '}
        {quarters.every(afterGraduation) && <YearDetail><AfterGraduationDetail units={units} /></YearDetail>}
      </h2>
      <QuarterGrid>
        {quarters.map((q) => (
          <Quarter key={q} plan={plan} quarter={q} startYear={startYear} afterGraduation={afterGraduation(q)} />
        ))}
      </QuarterGrid>
    </section>
  );
}

function Quarter({ plan, quarter, startYear, afterGraduation }: {
  plan: DegreePlan;
  quarter: number;
  startYear: number;
  afterGraduation: boolean;
}) {
  // Every requirement, so an unlisted course names its Core requirement whatever the emphasis.
  const requirements = useRequirements();
  const units = plan.unitsIn(quarter);
  // Says so when it's an overload, like the plan page, so an advisor sees it too.
  const unitsText = `${units} units${plan.isOverloaded(quarter) ? ' (overload)' : ''}`;
  return (
    <QuarterFrame
      quarter={quarter}
      startYear={startYear}
      detail={afterGraduation ? <AfterGraduationDetail units={units} unitsText={unitsText} /> : unitsText}
      afterGraduation={afterGraduation}
      className="gap-2"
    >
      <CardContent className="px-3">
        {plan.coursesIn(quarter).length === 0 ? (
          <p className="text-xs text-muted-foreground">No courses</p>
        ) : (
          <ul className="space-y-1.5">
            {plan.coursesIn(quarter).map((c) => {
              const status = plan.statusIn(quarter, c.code);
              return (
                <li key={c.code} className="flex items-start gap-2 rounded-md border p-2 text-sm">
                  <span className="mt-0.5" aria-label={COURSE_STATUS_LABELS[status]} role="img">
                    <CourseStatusIcon status={status} className="size-3.5 shrink-0" />
                  </span>
                  <div className="min-w-0">
                    <span className="font-medium">{c.code}</span>{' '}
                    <span className="text-xs text-muted-foreground">{c.units}u</span>
                    {c instanceof UnlistedCourse ? (
                      <UnlistedCourseNote course={c} requirements={requirements} />
                    ) : (
                      <div className="truncate text-xs text-muted-foreground" title={c.title}>
                        {c.title}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </QuarterFrame>
  );
}

function Credits({ credits }: { credits: readonly Credit[] }) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>AP and transfer credit</CardTitle>
      </CardHeader>
      <CardContent>
        {credits.length === 0 ? (
          <p className="text-sm text-muted-foreground">None</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {credits.map((c, i) => (
              <li key={i}>
                <span className="font-medium">{c.description}</span>{' '}
                <span className="text-muted-foreground">
                  {CREDIT_KIND_LABELS[c.kind]} · {c.units}u
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function Requirements({ progress }: { progress: RequirementProgress[] }) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>Requirements</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2 text-sm">
          {progress.map((p) => {
            const state = REQUIREMENT_STATE[p.state];
            return (
              <li key={p.requirement.description} className="flex gap-2">
                <span className="mt-0.5 shrink-0" role="img" aria-label={state.label}>
                  <RequirementStateIcon state={p.state} className="size-4" />
                </span>
                <div className="min-w-0">
                  <div className="font-medium">{p.requirement.description}</div>
                  <div className={`text-xs ${state.color}`} aria-hidden>
                    {state.label}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
