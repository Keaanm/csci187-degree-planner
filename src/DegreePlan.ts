import type { Course } from './Course';
import type { DegreeRequirement } from './DegreeRequirement';

export const YEARS = 4;
export const TERMS = ['Fall', 'Winter', 'Spring'] as const;
export const QUARTER_COUNT = YEARS * TERMS.length;
export const MAX_UNITS_PER_QUARTER = 18;
// SCU's B.S. needs 175 units in all, counting courses outside the requirements too.
export const UNITS_TO_GRADUATE = 175;

// Label for a quarter index, e.g. 0 -> "Year 1 Fall", 4 -> "Year 2 Winter".
export function quarterLabel(quarter: number): string {
  const year = Math.floor(quarter / TERMS.length) + 1;
  return `Year ${year} ${TERMS[quarter % TERMS.length]}`;
}

// The quarter's term on the calendar, for a student who started in Fall of startYear,
// e.g. (2025, 0) -> "Fall 2025", (2025, 1) -> "Winter 2026".
export function calendarTerm(startYear: number, quarter: number): string {
  const fallYear = startYear + Math.floor(quarter / TERMS.length);
  const term = TERMS[quarter % TERMS.length];
  return `${term} ${term === 'Fall' ? fallYear : fallYear + 1}`;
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
  // Courses (or credits) still needed.
  stillNeeded: number;
  missing: string[];
  // Units still needed, for a requirement with a units minimum (the Core Pathway).
  unitsShort: number;
  // The other credit that counts toward it.
  credits: Credit[];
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

export const CREDIT_KINDS = ['core', 'elective', 'ap', 'transfer', 'abroad'] as const;
export type CreditKind = (typeof CREDIT_KINDS)[number];
export const CREDIT_KIND_LABELS: Record<CreditKind, string> = {
  core: 'Core class',
  elective: 'Elective',
  ap: 'AP',
  transfer: 'Transfer',
  abroad: 'Study abroad',
};
export const MAX_CREDITS = 100;
export const MAX_CREDIT_DESCRIPTION_LENGTH = 100;
export const MAX_CREDIT_UNITS = 60;

// Units that aren't a course in our catalog: a Core or elective class, AP or transfer
// credit, or study abroad. It counts as completed, and as one course toward
// `requirementId` (null for none). The same shape as the API's.
export interface Credit {
  kind: CreditKind;
  description: string;
  units: number;
  requirementId: number | null;
}

// Why a credit can't be added, as the server checks it, or null if it can.
export function creditProblem(credit: Credit): string | null {
  const description = credit.description.trim();
  if (!description) return 'Describe the credit, like "AP Calculus BC"';
  if ([...description].length > MAX_CREDIT_DESCRIPTION_LENGTH) {
    return `Use at most ${MAX_CREDIT_DESCRIPTION_LENGTH} characters`;
  }
  if (!Number.isInteger(credit.units) || credit.units < 1 || credit.units > MAX_CREDIT_UNITS) {
    return `Units must be a whole number from 1 to ${MAX_CREDIT_UNITS}`;
  }
  return null;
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
  // Other credit, in the order it was added.
  readonly credits: readonly Credit[];

  private constructor(
    offered: readonly Course[],
    quarters: readonly (readonly Course[])[],
    statuses: ReadonlyMap<string, Exclude<CourseStatus, 'planned'>>,
    credits: readonly Credit[],
  ) {
    this.offered = offered;
    this.quarters = quarters;
    this.statuses = statuses;
    this.credits = credits;
  }

  static empty(offered: readonly Course[]): DegreePlan {
    return new DegreePlan(offered, Array.from({ length: QUARTER_COUNT }, () => []), new Map(), []);
  }

  // Adds other credit, trimming its description. Throws if the server would reject it.
  addCredit(credit: Credit): DegreePlan {
    const problem = creditProblem(credit);
    if (problem) throw new Error(problem);
    if (this.credits.length >= MAX_CREDITS) throw new Error(`A plan can have at most ${MAX_CREDITS} credits`);
    const added = { ...credit, description: credit.description.trim() };
    return new DegreePlan(this.offered, this.quarters, this.statuses, [...this.credits, added]);
  }

  // Removes the credit at that position in `credits`.
  removeCredit(index: number): DegreePlan {
    return new DegreePlan(this.offered, this.quarters, this.statuses, this.credits.filter((_, i) => i !== index));
  }

  creditUnits(): number {
    return this.credits.reduce((sum, c) => sum + c.units, 0);
  }

  // Units toward graduation: courses that aren't failed, and other credit. With
  // `completedOnly`, only completed courses and other credit.
  graduationUnits(completedOnly = false): number {
    return (completedOnly ? this.completedUnits() : this.totalUnits()) + this.creditUnits();
  }

  // The last quarter with a course that isn't failed, or null for a plan with none.
  lastQuarter(): number | null {
    for (let q = QUARTER_COUNT - 1; q >= 0; q--) {
      if (this.coursesIn(q).some((c) => this.statusIn(q, c.code) !== 'failed')) return q;
    }
    return null;
  }

  // Whether the plan meets every requirement and UNITS_TO_GRADUATE: 'completed' when the
  // completed courses and other credit do, 'planned' when the whole plan does, or null.
  // The B.S. needs an emphasis, so without one (`hasEmphasis` false) it's never met.
  graduation(requirements: readonly DegreeRequirement[], hasEmphasis = true): 'completed' | 'planned' | null {
    if (!hasEmphasis) return null;
    const progress = this.requirementProgress(requirements);
    if (progress.every((p) => p.state === 'completed') && this.graduationUnits(true) >= UNITS_TO_GRADUATE) {
      return 'completed';
    }
    if (progress.every((p) => p.state !== 'missing') && this.graduationUnits() >= UNITS_TO_GRADUATE) return 'planned';
    return null;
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
      this.credits,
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
    return new DegreePlan(this.offered, this.quarters, statuses, this.credits);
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
    return statusFor(requirements, this.courseCodes(), this.credits, this.offered);
  }

  completedRequirementStatus(requirements: readonly DegreeRequirement[]): RequirementStatus[] {
    return statusFor(requirements, this.completedCodes(), this.credits, this.offered);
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

  // Same courses in the same quarters and order, with the same statuses and other credit.
  sameAs(other: DegreePlan): boolean {
    return JSON.stringify([this.toRows(), this.credits]) === JSON.stringify([other.toRows(), other.credits]);
  }

  toRows(): PlanCourse[] {
    return this.entries().map((e) => ({ code: e.course.code, quarter: e.quarter, status: e.status }));
  }

  // Rows can be in any order. Rows that are no longer valid (a course that isn't offered,
  // a bad quarter, or a retake that breaks the rule) are skipped.
  static fromRows(rows: readonly PlanCourse[], offered: readonly Course[], credits: readonly Credit[] = []): DegreePlan {
    let plan = DegreePlan.empty(offered);
    for (const credit of credits) {
      try {
        plan = plan.addCredit(credit);
      } catch {
        // Skip credits that are no longer valid.
      }
    }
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
    return new DegreePlan(
      this.offered,
      this.quarters.map((q, i) => (i === quarter ? courses : q)),
      this.statuses,
      this.credits,
    );
  }

  private checkQuarter(quarter: number): void {
    if (!Number.isInteger(quarter) || quarter < 0 || quarter >= QUARTER_COUNT) {
      throw new RangeError(`Quarter must be an integer from 0 to ${QUARTER_COUNT - 1}`);
    }
  }
}

// Other credit always counts, since it's already earned.
function statusFor(
  requirements: readonly DegreeRequirement[],
  codes: string[],
  credits: readonly Credit[],
  offered: readonly Course[],
): RequirementStatus[] {
  const have = new Set(codes);
  return requirements.map((requirement) => {
    const toward = credits.filter((c) => c.requirementId !== null && c.requirementId === requirement.requirementId);
    const stillNeeded = requirement.stillNeeded(codes, toward.length);
    let unitsShort = 0;
    if (requirement.units !== null) {
      const courseUnits = requirement.courses
        .filter((code) => have.has(code))
        .reduce((sum, code) => sum + (offered.find((c) => c.code === code)?.units ?? 0), 0);
      const creditUnits = toward.reduce((sum, c) => sum + c.units, 0);
      unitsShort = Math.max(0, requirement.units - courseUnits - creditUnits);
    }
    return {
      requirement,
      satisfied: stillNeeded === 0 && unitsShort === 0,
      stillNeeded,
      missing: requirement.missingCourses(codes),
      unitsShort,
      credits: toward,
    };
  });
}

function key(quarter: number, code: string): string {
  return `${quarter}|${code}`;
}
