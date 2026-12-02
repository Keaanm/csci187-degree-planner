import { useState } from 'react';
import { ChevronDown, Pencil, TriangleAlert, X } from 'lucide-react';
import AddToPlan from '@/components/plan/AddToPlan';
import MoveCourse from '@/components/plan/MoveCourse';
import CourseStatusIcon from '@/components/plan/CourseStatusIcon';
import UnlistedCourseDialog from '@/components/plan/UnlistedCourseDialog';
import UnlistedCourseNote from '@/components/plan/UnlistedCourseNote';
import CourseLink from '@/components/courses/CourseLink';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { Course } from '@/domain/Course';
import { COURSE_STATUS_LABELS, quarterLabel } from '@/domain/DegreePlan';
import type { CourseStatus, DegreePlan, PrerequisiteWarning } from '@/domain/DegreePlan';
import { UnlistedCourse } from '@/domain/UnlistedCourse';
import { usePlan } from '@/state/PlanContext';
import { usePlanRequirements } from '@/api/queries';
import { TOUCH_TARGET } from '@/lib/touchTarget';

// A course removed from a quarter: the plan before and the plan after, so it can be undone
// while the plan is still the one after.
export interface Removal {
  code: string;
  before: DegreePlan;
  after: DegreePlan;
}

// `locked` is for a confirmed quarter: its results change with "Change results" instead.
export default function PlannedCourse({ course, quarter, warning, locked = false, onRemove }: {
  course: Course;
  quarter: number;
  warning?: PrerequisiteWarning;
  locked?: boolean;
  onRemove: (removal: Removal) => void;
}) {
  const { plan, changePlan } = usePlan();
  const status = plan.statusIn(quarter, course.code);
  // A failed attempt that was retaken later stays failed, so the plan follows the retake rule.
  const retake = plan.attempts(course.code).find((a) => a.quarter > quarter);
  const failed = status === 'failed';
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [editing, setEditing] = useState(false);
  const unlisted = course instanceof UnlistedCourse ? course : null;
  const requirements = usePlanRequirements();
  const remove = () => {
    const after = plan.removeCourse(quarter, course.code);
    onRemove({ code: course.code, before: plan, after });
    changePlan(after);
    // The course (and its remove button) is gone, so focus moves to the quarter's "Add course"
    // instead of falling back to the top of the page, once React has removed it.
    const addLabel = `Add a course to ${quarterLabel(quarter)}`;
    setTimeout(() => document.querySelector<HTMLElement>(`[aria-label="${addLabel}"]`)?.focus());
  };

  return (
    <li className="flex items-start gap-2 rounded-md border p-2 text-sm pointer-coarse:gap-5">
      <div className="min-w-0 flex-1">
        {unlisted ? <span className="font-medium break-words">{unlisted.name}</span> : <CourseLink code={course.code} />}{' '}
        <span className="text-xs text-muted-foreground">{course.units}u</span>
        {unlisted ? (
          <UnlistedCourseNote course={unlisted} requirements={requirements} failed={failed} />
        ) : (
          <div className={`truncate text-sm text-muted-foreground ${failed ? 'line-through' : ''}`} title={course.title}>
            {course.title}
          </div>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-1">
          <StatusMenu course={course} quarter={quarter} locked={locked} />
          {!locked && !retake && <MoveCourse code={course.code} quarter={quarter} />}
        </div>
        {failed && (
          <div className="mt-1 flex items-center gap-1 text-sm text-destructive">
            {retake ? (
              `Failed, retaken in ${quarterLabel(retake.quarter)}`
            ) : (
              <>
                Failed
                <AddToPlan code={course.code} after={quarter} />
              </>
            )}
          </div>
        )}
        {warning && (
          <p className="mt-1 flex gap-1 text-sm text-amber-700 dark:text-amber-500">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
            Take {warning.missing.map((group) => group.join(' or ')).join(', and ')} in an earlier quarter first
          </p>
        )}
      </div>
      {!locked && unlisted && (
        <Button
          variant="ghost"
          size="icon"
          className={`${TOUCH_TARGET} size-5`}
          onClick={() => setEditing(true)}
          aria-label={`Edit ${unlisted.name} in ${quarterLabel(quarter)}`}
        >
          <Pencil />
        </Button>
      )}
      {editing && unlisted && <UnlistedCourseDialog quarter={quarter} editing={unlisted} onClose={() => setEditing(false)} />}
      {!locked && (
        <Button
          variant="ghost"
          size="icon"
          className={`${TOUCH_TARGET} size-5`}
          // A planned course is quick to add back, but a result isn't, so that asks first.
          onClick={() => (status === 'planned' ? remove() : setConfirmingRemove(true))}
          aria-label={`Remove ${course.code} from ${quarterLabel(quarter)}`}
        >
          <X />
        </Button>
      )}
      <AlertDialog open={confirmingRemove} onOpenChange={setConfirmingRemove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {course.code} from {quarterLabel(quarter)}?
            </AlertDialogTitle>
            <AlertDialogDescription>It's marked {status}. Removing it clears that too.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove}>
              Remove course
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

// The course's status as a small labeled button, like "Planned", which opens a menu to change it.
function StatusMenu({ course, quarter, locked }: { course: Course; quarter: number; locked: boolean }) {
  const { plan, changePlan } = usePlan();
  const status = plan.statusIn(quarter, course.code);
  const retake = plan.attempts(course.code).find((a) => a.quarter > quarter);
  return (
    // Not modal, so the plan behind it doesn't jump while it's open.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className={`${TOUCH_TARGET} flex h-6 shrink-0 items-center gap-1 rounded-md border px-1.5 text-xs outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:hover:bg-transparent`}
        aria-label={`${course.code} status: ${COURSE_STATUS_LABELS[status]}`}
        title={
          retake
            ? `Failed. Retaken in ${quarterLabel(retake.quarter)}.`
            : locked
              ? `${COURSE_STATUS_LABELS[status]}. Confirmed; use “Change results” to change it.`
              : `${COURSE_STATUS_LABELS[status]}. Click to change.`
        }
        disabled={!!retake || locked}
      >
        <CourseStatusIcon status={status} className="size-3.5" />
        {COURSE_STATUS_LABELS[status]}
        {!retake && !locked && <ChevronDown className="size-3 text-muted-foreground" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>{course.code}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={status}
          onValueChange={(next) => changePlan(plan.setStatus(quarter, course.code, next as CourseStatus))}
        >
          {(['planned', 'completed', 'failed'] as const).map((s) => (
            <DropdownMenuRadioItem key={s} value={s}>
              {COURSE_STATUS_LABELS[s]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
