import type { Course } from './Course';
import type { DegreeRequirement } from './DegreeRequirement';

export const YEARS = 4;
export const TERMS = ['Fall', 'Winter', 'Spring'] as const;
export const QUARTER_COUNT = YEARS * TERMS.length;
export const MAX_UNITS_PER_QUARTER = 18;

// Label for a quarter index, e.g. 0 -> "Year 1 Fall", 4 -> "Year 2 Winter".
export function quarterLabel(quarter: number): string {
  const year = Math.floor(quarter / TERMS.length) + 1;
  return `Year ${year} ${TERMS[quarter % TERMS.length]}`;
}

// The day a quarter ends, for a student who started in Fall of startYear: Dec 15 (Fall),
// Mar 25 (Winter) or Jun 15 (Spring) of its school year. The server uses the same dates.
export function quarterEnd(startYear: number, quarter: number): Date {
  const fallYear = startYear + Math.floor(quarter / TERMS.length);
  if (quarter % TERMS.length === 0) return new Date(fallYear, 11, 15);
  if (quarter % TERMS.length === 1) return new Date(fallYear + 1, 2, 25);
  return new Date(fallYear + 1, 5, 15);
}

// The last quarter that has ended by `today` (from its last day on), or null if none has.
export function lastEndedQuarter(startYear: number, today: Date): number | null {
  let last: number | null = null;
  for (let q = 0; q < QUARTER_COUNT; q++) {
    if (today >= quarterEnd(startYear, q)) last = q;
  }
  return last;
}

export interface PrerequisiteWarning {
  course: Course;
  quarter: number;
  // Unmet prerequisite groups; any one course in a group would meet it.
  missing: string[][];
}

export interface RequirementStatus {
  requirement: DegreeRequirement;
  satisfied: boolean;
  stillNeeded: number;
  missing: string[];
}

// completed: the completed courses meet it. planned: the rest of the plan covers it.
export interface RequirementProgress extends RequirementStatus {
  state: 'completed' | 'planned' | 'missing';
}

export interface RequirementUnits {
  needed: number;
  completed: number;
  planned: number;
}

export type CourseStatus = 'planned' | 'completed' | 'failed';

// One time a course is in the plan. A course can be in the plan more than once only to
// retake it: every attempt but the last is failed, each in a later quarter than the one before.
export interface Attempt {
  quarter: number;
  status: CourseStatus;
}

// One course in the plan, as sent to and from the API.
export interface PlanCourse {
  code: string;
  quarter: number;
  status: CourseStatus;
}

// A student's 4-year plan: the courses in each quarter, and whether each is planned,
// completed or failed. Immutable: methods that change the plan return a new DegreePlan.
// `offered` is the list of courses that can be added; the app passes the courses from the API.
export class DegreePlan {
  readonly quarters: readonly (readonly Course[])[];
  // "quarter|code" -> status, for every course that isn't planned.
  private readonly statuses: ReadonlyMap<string, Exclude<CourseStatus, 'planned'>>;
  private readonly offered: readonly Course[];

  private constructor(
    offered: readonly Course[],
    quarters: readonly (readonly Course[])[],
    statuses: ReadonlyMap<string, Exclude<CourseStatus, 'planned'>>,
  ) {
    this.offered = offered;
    this.quarters = quarters;
    this.statuses = statuses;
  }

  static empty(offered: readonly Course[]): DegreePlan {
    return new DegreePlan(offered, Array.from({ length: QUARTER_COUNT }, () => []), new Map());
  }

  coursesIn(quarter: number): readonly Course[] {
    this.checkQuarter(quarter);
    return this.quarters[quarter];
  }

  // Every time the course is in the plan, earliest first.
  attempts(code: string): Attempt[] {
    const attempts: Attempt[] = [];
    this.quarters.forEach((courses, quarter) => {
      if (courses.some((c) => c.code === code)) attempts.push({ quarter, status: this.statusIn(quarter, code) });
    });
    return attempts;
  }

  // The course's status in that quarter. Throws if it isn't in that quarter.
  statusIn(quarter: number, code: string): CourseStatus {
    if (!this.coursesIn(quarter).some((c) => c.code === code)) {
      throw new Error(`${code} is not in ${quarterLabel(quarter)}`);
    }
    return this.statuses.get(key(quarter, code)) ?? 'planned';
  }

  // In the plan and not failed, so it counts toward requirements.
  hasCourse(code: string): boolean {
    return this.attempts(code).some((a) => a.status !== 'failed');
  }

  // Adds an offered course to a quarter. Throws if the course isn't offered, would put the
  // quarter over MAX_UNITS_PER_QUARTER, or is already in the plan, unless every attempt so
  // far failed and this quarter is after them (a retake).
  addCourse(quarter: number, code: string): DegreePlan {
    this.checkQuarter(quarter);
    const course = this.offered.find((c) => c.code === code);
    if (!course) {
      throw new Error(`${code} is not an offered course`);
    }
    const attempts = this.attempts(code);
    if (attempts.some((a) => a.status !== 'failed')) {
      throw new Error(`${code} is already in the plan`);
    }
    const last = attempts.at(-1);
    if (last && quarter <= last.quarter) {
      throw new Error(`Retake ${code} after ${quarterLabel(last.quarter)}, when it was failed`);
    }
    if (this.unitsIn(quarter) + course.units > MAX_UNITS_PER_QUARTER) {
      throw new Error(`${quarterLabel(quarter)} can't have more than ${MAX_UNITS_PER_QUARTER} units`);
    }
    return this.withQuarter(quarter, [...this.quarters[quarter], course]);
  }

  removeCourse(quarter: number, code: string): DegreePlan {
    this.checkQuarter(quarter);
    const statuses = new Map(this.statuses);
    statuses.delete(key(quarter, code));
    return new DegreePlan(
      this.offered,
      this.quarters.map((q, i) => (i === quarter ? q.filter((c) => c.code !== code) : q)),
      statuses,
    );
  }

  // Changes one attempt's status. An attempt that was retaken later stays failed, so the
  // plan keeps following the retake rule; remove the retake first.
  setStatus(quarter: number, code: string, status: CourseStatus): DegreePlan {
    const current = this.statusIn(quarter, code);
    if (status === current) return this;
    const retake = this.attempts(code).find((a) => a.quarter > quarter);
    if (retake) {
      throw new Error(`${code} is retaken in ${quarterLabel(retake.quarter)}, so this attempt stays failed`);
    }
    const statuses = new Map(this.statuses);
    if (status === 'planned') statuses.delete(key(quarter, code));
    else statuses.set(key(quarter, code), status);
    return new DegreePlan(this.offered, this.quarters, statuses);
  }

  // Whether any attempt was passed.
  isCompleted(code: string): boolean {
    return this.attempts(code).some((a) => a.status === 'completed');
  }

  // Marks the latest attempt completed.
  markCompleted(code: string): DegreePlan {
    const last = this.attempts(code).at(-1);
    if (!last) {
      throw new Error(`${code} is not in the plan`);
    }
    return this.setStatus(last.quarter, code, 'completed');
  }

  // Marks the latest attempt planned. Does nothing for a course that isn't in the plan.
  markPlanned(code: string): DegreePlan {
    const last = this.attempts(code).at(-1);
    return last ? this.setStatus(last.quarter, code, 'planned') : this;
  }

  // Every course in the quarter, failed ones too: a failed course was still taken that quarter.
  unitsIn(quarter: number): number {
    return this.coursesIn(quarter).reduce((sum, c) => sum + c.units, 0);
  }

  // Units of the courses that aren't failed.
  totalUnits(): number {
    return this.entries()
      .filter((e) => e.status !== 'failed')
      .reduce((sum, e) => sum + e.course.units, 0);
  }

  completedUnits(): number {
    return this.entries()
      .filter((e) => e.status === 'completed')
      .reduce((sum, e) => sum + e.course.units, 0);
  }

  // Units the requirements take (choosing the fewest units in "choose N" requirements),
  // and how many of them the completed and the planned courses cover.
  requirementUnits(requirements: readonly DegreeRequirement[]): RequirementUnits {
    const unitsOf = (codes: string[]) =>
      codes.reduce((sum, code) => sum + (this.offered.find((c) => c.code === code)?.units ?? 0), 0);
    const totals = { needed: 0, completed: 0, planned: 0 };
    for (const { courses, count } of requirements) {
      const fewest = [...courses].sort((a, b) => unitsOf([a]) - unitsOf([b])).slice(0, count);
      const completed = courses.filter((c) => this.isCompleted(c)).slice(0, count);
      const planned = courses
        .filter((c) => this.hasCourse(c) && !this.isCompleted(c))
        .slice(0, count - completed.length);
      // Capped so extra or larger courses never count past what the requirement needs.
      const needed = unitsOf(fewest);
      const completedUnits = Math.min(unitsOf(completed), needed);
      totals.needed += needed;
      totals.completed += completedUnits;
      totals.planned += Math.min(unitsOf(planned), needed - completedUnits);
    }
    return totals;
  }

  // Courses placed before (or in the same quarter as) one of their prerequisites,
  // or whose prerequisite isn't in the plan at all. A failed course doesn't meet a
  // prerequisite, and a failed attempt gets no warning of its own.
  prerequisiteWarnings(): PrerequisiteWarning[] {
    const warnings: PrerequisiteWarning[] = [];
    const takenBefore = new Set<string>();
    this.quarters.forEach((courses, quarter) => {
      const counted = courses.filter((c) => this.statusIn(quarter, c.code) !== 'failed');
      for (const course of counted) {
        const missing = course.prerequisites.filter((group) => !group.some((p) => takenBefore.has(p)));
        if (missing.length > 0) warnings.push({ course, quarter, missing });
      }
      for (const course of counted) takenBefore.add(course.code);
    });
    return warnings;
  }

  // Counts planned and completed courses.
  requirementStatus(requirements: readonly DegreeRequirement[]): RequirementStatus[] {
    return statusFor(requirements, this.courseCodes());
  }

  completedRequirementStatus(requirements: readonly DegreeRequirement[]): RequirementStatus[] {
    return statusFor(requirements, this.completedCodes());
  }

  // stillNeeded and missing count the whole plan.
  requirementProgress(requirements: readonly DegreeRequirement[]): RequirementProgress[] {
    const completed = this.completedRequirementStatus(requirements);
    return this.requirementStatus(requirements).map((status, i) => ({
      ...status,
      state: completed[i].satisfied ? 'completed' : status.satisfied ? 'planned' : 'missing',
    }));
  }

  // The courses that count toward requirements: planned or completed, not failed.
  courseCodes(): string[] {
    return this.entries()
      .filter((e) => e.status !== 'failed')
      .map((e) => e.course.code);
  }

  completedCodes(): string[] {
    return this.entries()
      .filter((e) => e.status === 'completed')
      .map((e) => e.course.code);
  }

  // Same courses in the same quarters and order, with the same statuses.
  sameAs(other: DegreePlan): boolean {
    return JSON.stringify(this.toRows()) === JSON.stringify(other.toRows());
  }

  toRows(): PlanCourse[] {
    return this.entries().map((e) => ({ code: e.course.code, quarter: e.quarter, status: e.status }));
  }

  // Rows can be in any order. Rows that are no longer valid (a course that isn't offered,
  // a bad quarter, or a retake that breaks the rule) are skipped.
  static fromRows(rows: readonly PlanCourse[], offered: readonly Course[]): DegreePlan {
    let plan = DegreePlan.empty(offered);
    const byQuarter = [...rows].sort((a, b) => a.quarter - b.quarter);
    for (const row of byQuarter) {
      try {
        plan = plan.addCourse(row.quarter, row.code);
        if (row.status === 'completed' || row.status === 'failed') {
          plan = plan.setStatus(row.quarter, row.code, row.status);
        }
      } catch {
        // Skip rows that are no longer valid.
      }
    }
    return plan;
  }

  // Every course in the plan with its quarter and status, in quarter order.
  private entries(): { course: Course; quarter: number; status: CourseStatus }[] {
    return this.quarters.flatMap((courses, quarter) =>
      courses.map((course) => ({ course, quarter, status: this.statusIn(quarter, course.code) })),
    );
  }

  private withQuarter(quarter: number, courses: Course[]): DegreePlan {
    return new DegreePlan(this.offered, this.quarters.map((q, i) => (i === quarter ? courses : q)), this.statuses);
  }

  private checkQuarter(quarter: number): void {
    if (!Number.isInteger(quarter) || quarter < 0 || quarter >= QUARTER_COUNT) {
      throw new RangeError(`Quarter must be an integer from 0 to ${QUARTER_COUNT - 1}`);
    }
  }
}

function statusFor(requirements: readonly DegreeRequirement[], codes: string[]): RequirementStatus[] {
  return requirements.map((requirement) => {
    const stillNeeded = requirement.stillNeeded(codes);
    return { requirement, satisfied: stillNeeded === 0, stillNeeded, missing: requirement.missingCourses(codes) };
  });
}

function key(quarter: number, code: string): string {
  return `${quarter}|${code}`;
}
