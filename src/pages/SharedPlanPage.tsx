import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import type { SharedPlan as SharedPlanData } from '@/api/client';
import { Circle, CircleCheck, CircleDashed, CircleX } from 'lucide-react';
import { cn } from 'cn';
import GraduationStatus from '@/components/plan/GraduationStatus';
import { afterGraduationText, graduationQuarter } from '@/domain/graduation';
import Logo from '@/components/layout/Logo';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CREDIT_KIND_LABELS, TERMS, YEARS, calendarTerm } from '@/domain/DegreePlan';
import type { CourseStatus } from '@/domain/DegreePlan';
import { requirementsFor, usePrograms, useRequirements, useSharedPlan } from '@/api/queries';

const STATUS: Record<CourseStatus, { label: string; icon: ReactNode }> = {
  planned: { label: 'Planned', icon: <Circle className="size-3.5 shrink-0 text-muted-foreground" /> },
  completed: { label: 'Completed', icon: <CircleCheck className="size-3.5 shrink-0 text-green-600" /> },
  failed: { label: 'Failed', icon: <CircleX className="size-3.5 shrink-0 text-destructive" /> },
};
// The same icons and colors as the plan page's requirements panel: green completed, blue
// covered, plain not covered.
const REQUIREMENT_STATE = {
  completed: { label: 'Completed', color: 'text-green-700 dark:text-green-500', icon: <CircleCheck className="size-4 text-green-600" /> },
  planned: {
    label: 'Covered by the plan',
    color: 'text-blue-700 dark:text-blue-400',
    icon: <CircleDashed className="size-4 text-blue-600 dark:text-blue-400" />,
  },
  missing: { label: 'Not covered', color: 'text-muted-foreground', icon: <Circle className="size-4 text-muted-foreground" /> },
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
  const emphasis = programs.find((p) => p.programId === programId)?.name;
  // Like the plan page, quarters after the plan meets everything to graduate say so.
  const graduated = graduationQuarter(plan, requirements, programId !== null);
  const afterGraduation = (q: number) => graduated !== null && q > graduated;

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
          <GraduationStatus
            plan={plan}
            requirements={requirements}
            startYear={startYear}
            hasEmphasis={programId !== null}
            own={false}
          />
          <p className="text-sm">
            {progress.filter((p) => p.state === 'completed').length} of {progress.length} requirements completed,{' '}
            {progress.filter((p) => p.state === 'planned').length} more covered by the plan
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-6">
          {Array.from({ length: YEARS }, (_, year) => {
            const quarters = TERMS.map((_, t) => year * TERMS.length + t);
            const units = quarters.reduce((sum, q) => sum + plan.unitsIn(q), 0);
            return (
              <section key={year} aria-labelledby={`shared-year-${year + 1}`} className="space-y-2">
                <h2 className="flex items-baseline">
                  <span id={`shared-year-${year + 1}`} className="text-lg font-semibold">
                    Year {year + 1}
                  </span>{' '}
                  {quarters.every(afterGraduation) && (
                    <span className="ml-auto text-sm font-normal text-muted-foreground">{afterGraduationText(units)}</span>
                  )}
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {TERMS.map((term, t) => {
                    const q = year * TERMS.length + t;
                    return (
                      <Card key={q} className={cn('gap-2 py-3', afterGraduation(q) && 'border-dashed bg-muted/40 shadow-none')}>
                        <CardHeader className="flex items-baseline justify-between px-3">
                          <CardTitle className="text-sm">{term}</CardTitle>
                          <CardDescription className="text-xs">
                            {afterGraduation(q)
                              ? `After graduation${plan.unitsIn(q) > 0 ? ` · ${plan.unitsIn(q)} units` : ''}`
                              : `${plan.unitsIn(q)} units`}
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="px-3">
                          {plan.coursesIn(q).length === 0 ? (
                            <p className="text-xs text-muted-foreground">No courses</p>
                          ) : (
                            <ul className="space-y-1.5">
                              {plan.coursesIn(q).map((c) => {
                                const status = STATUS[plan.statusIn(q, c.code)];
                                return (
                                  <li key={c.code} className="flex items-start gap-2 rounded-md border p-2 text-sm">
                                    <span className="mt-0.5" aria-label={status.label} role="img">
                                      {status.icon}
                                    </span>
                                    <div className="min-w-0">
                                      <span className="font-medium">{c.code}</span>{' '}
                                      <span className="text-xs text-muted-foreground">{c.units}u</span>
                                      <div className="truncate text-xs text-muted-foreground" title={c.title}>
                                        {c.title}
                                      </div>
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </section>
            );
          })}
          <Card className="gap-3">
            <CardHeader>
              <CardTitle>Other credit</CardTitle>
            </CardHeader>
            <CardContent>
              {plan.credits.length === 0 ? (
                <p className="text-sm text-muted-foreground">None</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {plan.credits.map((c, i) => (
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
        </div>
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
                      {state.icon}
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
      </div>
    </Page>
  );
}
