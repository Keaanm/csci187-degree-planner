import type { Course } from '@/domain/Course';
import type { DegreeRequirement } from '@/domain/DegreeRequirement';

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

// A year's quarters, e.g. 0 -> [0, 1, 2] (Year 1), 1 -> [3, 4, 5].
export function yearQuarters(year: number): number[] {
  return TERMS.map((_, term) => year * TERMS.length + term);
}

// The quarter's term on the calendar, for a student who started in Fall of startYear,
// e.g. (2025, 0) -> "Fall 2025", (2025, 1) -> "Winter 2026".
export function calendarTerm(startYear: number, quarter: number): string {
  const fallYear = startYear + Math.floor(quarter / TERMS.length);
  const term = TERMS[quarter % TERMS.length];
  return `${term} ${term === 'Fall' ? fallYear : fallYear + 1}`;
}

// The month and day each term ends. The server uses the same dates.
const TERM_ENDS: Record<(typeof TERMS)[number], string> = { Fall: '12-15', Winter: '03-25', Spring: '06-15' };

// The day a quarter ends, as "YYYY-MM-DD", for a student who started in Fall of startYear:
// its term's end (TERM_ENDS) in its school year.
export function quarterEnd(startYear: number, quarter: number): string {
  const fallYear = startYear + Math.floor(quarter / TERMS.length);
  const term = TERMS[quarter % TERMS.length];
  return `${term === 'Fall' ? fallYear : fallYear + 1}-${TERM_ENDS[term]}`;
}

// The last quarter that has ended at the moment `now` (from its last day on), or null if
// none has.
export function lastEndedQuarter(startYear: number, now: Date): number | null {
  const today = californiaDate(now);
  let last: number | null = null;
  for (let q = 0; q < QUARTER_COUNT; q++) {
    if (today >= quarterEnd(startYear, q)) last = q;
  }
  return last;
}

// The date at SCU when it's `now`, as "YYYY-MM-DD". The server decides which quarters have
// ended in California time, so a browser in another time zone must too, or it would offer
// to confirm a quarter the server says hasn't ended.
function californiaDate(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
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
  // The other credit that counts toward it, by its id or as one of its courses.
  credits: Credit[];
}

// completed: the completed courses meet it. planned: the rest of the plan covers it.
export interface RequirementProgress extends RequirementStatus {
  state: 'completed' | 'planned' | 'missing';
}

export type CourseStatus = 'planned' | 'completed' | 'failed';
export const COURSE_STATUS_LABELS: Record<CourseStatus, string> = {
  planned: 'Planned',
  completed: 'Completed',
  failed: 'Failed',
};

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

// Tabs, line breaks and other control characters, which the server refuses in names and
// descriptions (a pasted tab from a spreadsheet is the usual way one gets in).
export function hasControlCharacter(text: string): boolean {
  // oxlint-disable-next-line no-control-regex
  return /[\u0000-\u001f\u007f]/.test(text);
}
export const MIN_CREDIT_UNITS = 1;
export const MAX_CREDIT_UNITS = 60;

// Units that aren't a course in the plan: a Core or elective class, AP or transfer credit,
// or study abroad. It counts as completed, with its own units. `courseCode` is the catalog
// course it stands in for (AP Calculus for MATH 11), which then counts as completed before
// Year 1 Fall, for prerequisites and requirements. `requirementId` is the University Core
// requirement it meets: Core classes aren't in our catalog, so they can't be named as a
// course. Either can be null. The same shape as the API's.
export interface Credit {
  kind: CreditKind;
  description: string;
  units: number;
  requirementId: number | null;
  courseCode: string | null;
}

// What's wrong with each field of a credit, as the server checks it. A field that's fine
// has no entry, and `count` is for a plan that already has MAX_CREDITS.
export interface CreditProblems {
  description?: string;
  units?: string;
  courseCode?: string;
  count?: string;
}

// "quarter|code": a key for one course in one quarter, since a retaken course is in the
// plan more than once.
export function courseKey(quarter: number, code: string): string {
  return `${quarter}|${code}`;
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
  // courseKey -> status, for every course that isn't planned.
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

  // Why this plan can't take the credit, field by field; empty if it can. The server checks
  // the same rules.
  creditProblems(credit: Credit): CreditProblems {
    const problems: CreditProblems = {};
    const description = credit.description.trim();
    if (!description) problems.description = 'Describe the credit, like "AP Calculus BC"';
    else if ([...description].length > MAX_CREDIT_DESCRIPTION_LENGTH) {
      problems.description = `Use at most ${MAX_CREDIT_DESCRIPTION_LENGTH} characters`;
    } else if (hasControlCharacter(description)) {
      problems.description = 'Remove the tab or line break from the description';
    }
    if (!Number.isInteger(credit.units) || credit.units < MIN_CREDIT_UNITS || credit.units > MAX_CREDIT_UNITS) {
      problems.units = `Units must be a whole number from ${MIN_CREDIT_UNITS} to ${MAX_CREDIT_UNITS}`;
    }
    const code = credit.courseCode;
    if (code != null) {
      // One record per course: either it's in the plan or a credit stands in for it.
      if (!this.offered.some((c) => c.code === code)) problems.courseCode = `${code} isn't in the course list`;
      else if (this.creditFor(code)) problems.courseCode = `Another credit already counts as ${code}`;
      else if (this.attempts(code).length > 0) {
        problems.courseCode = `${code} is already in your plan. Remove it from the plan first.`;
      }
    }
    if (this.credits.length >= MAX_CREDITS) problems.count = `A plan can have at most ${MAX_CREDITS} credits`;
    return problems;
  }

  // Adds other credit, trimming its description. Throws if the server would reject it.
  addCredit(credit: Credit): DegreePlan {
    const [problem] = Object.values(this.creditProblems(credit));
    if (problem) throw new Error(problem);
    const added = { ...credit, description: credit.description.trim() };
    return new DegreePlan(this.offered, this.quarters, this.statuses, [...this.credits, added]);
  }

  // The credit that stands in for the course, if any.
  creditFor(code: string): Credit | undefined {
    return this.credits.find((c) => c.courseCode === code);
  }

  // Removes the credit at that position in `credits`.
  removeCredit(index: number): DegreePlan {
    return new DegreePlan(this.offered, this.quarters, this.statuses, this.credits.filter((_, i) => i !== index));
  }

  creditUnits(): number {
    return this.credits.reduce((sum, c) => sum + c.units, 0);
  }

  // Units toward graduation in the whole plan: courses that aren't failed, and other credit.
  graduationUnits(): number {
    return this.totalUnits() + this.creditUnits();
  }

  // Units toward graduation already earned: completed courses, and other credit.
  completedGraduationUnits(): number {
    return this.completedUnits() + this.creditUnits();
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
  // It doesn't check for an emphasis, which the B.S. also needs: see graduationState.
  graduation(requirements: readonly DegreeRequirement[]): 'completed' | 'planned' | null {
    const progress = this.requirementProgress(requirements);
    if (progress.every((p) => p.state === 'completed') && this.completedGraduationUnits() >= UNITS_TO_GRADUATE) {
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
    return this.statuses.get(courseKey(quarter, code)) ?? 'planned';
  }

  // In the plan and not failed, or a credit stands in for it, so it counts toward requirements.
  hasCourse(code: string): boolean {
    return this.attempts(code).some((a) => a.status !== 'failed') || this.creditFor(code) !== undefined;
  }

  // Adds an offered course to a quarter. Throws if the course isn't offered, a credit
  // already stands in for it, it would put the quarter over MAX_UNITS_PER_QUARTER, or it's
  // already in the plan, unless every attempt so far failed and this quarter is after them
  // (a retake).
  addCourse(quarter: number, code: string): DegreePlan {
    this.checkQuarter(quarter);
    const course = this.offered.find((c) => c.code === code);
    if (!course) {
      throw new Error(`${code} is not an offered course`);
    }
    if (this.creditFor(code)) {
      throw new Error(`You already have credit for ${code}`);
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
    statuses.delete(courseKey(quarter, code));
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
    if (status === 'planned') statuses.delete(courseKey(quarter, code));
    else statuses.set(courseKey(quarter, code), status);
    return new DegreePlan(this.offered, this.quarters, statuses, this.credits);
  }

  // Whether any attempt was passed, or a credit stands in for it.
  isCompleted(code: string): boolean {
    return this.attempts(code).some((a) => a.status === 'completed') || this.creditFor(code) !== undefined;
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

  // Courses placed before (or in the same quarter as) one of their prerequisites,
  // or whose prerequisite isn't in the plan at all. A failed course doesn't meet a
  // prerequisite, and a failed attempt gets no warning of its own. A course a credit stands
  // in for was taken before Year 1 Fall.
  prerequisiteWarnings(): PrerequisiteWarning[] {
    const warnings: PrerequisiteWarning[] = [];
    const takenBefore = new Set(this.creditCodes());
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

  // The courses that count toward requirements: planned or completed, not failed, and the
  // ones credits stand in for.
  courseCodes(): string[] {
    const planned = this.entries()
      .filter((e) => e.status !== 'failed')
      .map((e) => e.course.code);
    return [...this.creditCodes(), ...planned];
  }

  completedCodes(): string[] {
    const completed = this.entries()
      .filter((e) => e.status === 'completed')
      .map((e) => e.course.code);
    return [...this.creditCodes(), ...completed];
  }

  // Same courses in the same quarters and order, with the same statuses and other credit.
  // Compared field by field, so credits loaded from the server match the same credits
  // added here even when their fields come in another order.
  sameAs(other: DegreePlan): boolean {
    const rows = this.toRows();
    const otherRows = other.toRows();
    return (
      rows.length === otherRows.length &&
      rows.every((r, i) => r.code === otherRows[i].code && r.quarter === otherRows[i].quarter && r.status === otherRows[i].status) &&
      this.credits.length === other.credits.length &&
      this.credits.every((c, i) => sameCredit(c, other.credits[i]))
    );
  }

  // This plan with `saved`'s courses in the quarters up to `through` (the confirmed past).
  // Used when another tab confirms quarters while this plan has unsaved edits: the server
  // only accepts the confirmed past's courses as it has them, though their results (completed
  // or failed) can change. So later quarters and changed results are kept from this plan,
  // and which courses are in the past comes from the server.
  withPastFrom(saved: DegreePlan, through: number): DegreePlan {
    if (through < 0) return this;
    const mine = new Map(this.toRows().map((r) => [courseKey(r.quarter, r.code), r.status]));
    const past = saved
      .toRows()
      .filter((r) => r.quarter <= through)
      .map((r) => {
        const status = mine.get(courseKey(r.quarter, r.code));
        return status && status !== 'planned' ? { ...r, status } : r;
      });
    const rows = [...past, ...this.toRows().filter((r) => r.quarter > through)];
    const rebased = DegreePlan.fromRows(rows, this.offered, this.credits);
    return rebased.sameAs(this) ? this : rebased;
  }

  toRows(): PlanCourse[] {
    return this.entries().map((e) => ({ code: e.course.code, quarter: e.quarter, status: e.status }));
  }

  // Rows can be in any order. What the server would now reject (a course that isn't offered,
  // a bad quarter, a quarter over MAX_UNITS_PER_QUARTER, a retake that breaks the rule, a
  // course a credit stands in for, or a bad credit) is skipped: keeping it would make every
  // later save fail. That can only happen if the rules or the course list changed since.
  // A credit whose course isn't offered any more keeps its units without the course. With
  // `requirements`, a credit's link to a requirement that doesn't take credit (one saved
  // before credit had to name its course) is dropped, for the same reason.
  static fromRows(
    rows: readonly PlanCourse[],
    offered: readonly Course[],
    credits: readonly Credit[] = [],
    requirements?: readonly DegreeRequirement[],
  ): DegreePlan {
    let plan = DegreePlan.empty(offered);
    const takesCredit = (id: number | null) => requirements?.some((r) => r.requirementId === id && r.takesCredit) ?? true;
    for (const saved of credits) {
      const credit = takesCredit(saved.requirementId) ? saved : { ...saved, requirementId: null };
      const problems = plan.creditProblems(credit);
      if (problems.description || problems.units || problems.count) continue;
      plan = plan.addCredit(problems.courseCode ? { ...credit, courseCode: null } : credit);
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

  private creditCodes(): string[] {
    return this.credits.flatMap((c) => (c.courseCode === null ? [] : [c.courseCode]));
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

// Other credit always counts, since it's already earned. `codes` already has the courses
// credits stand in for; a credit linked by id counts as one more course, but only toward a
// requirement that takes credit, since for any other it wouldn't say which course it is.
function statusFor(
  requirements: readonly DegreeRequirement[],
  codes: string[],
  credits: readonly Credit[],
  offered: readonly Course[],
): RequirementStatus[] {
  const have = new Set(codes);
  // A course a credit stands in for counts the credit's units, as everywhere else.
  const unitsTaken = (code: string) =>
    have.has(code)
      ? (credits.find((c) => c.courseCode === code)?.units ?? offered.find((c) => c.code === code)?.units ?? 0)
      : 0;
  return requirements.map((requirement) => {
    const toward = requirement.takesCredit
      ? credits.filter((c) => c.requirementId !== null && c.requirementId === requirement.requirementId)
      : [];
    const asCourses = credits.filter((c) => c.courseCode !== null && requirement.courses.includes(c.courseCode));
    const stillNeeded = requirement.stillNeeded(codes, toward.length);
    const unitsShort = requirement.unitsShort(unitsTaken, toward.reduce((sum, c) => sum + c.units, 0));
    return {
      requirement,
      satisfied: stillNeeded === 0 && unitsShort === 0,
      stillNeeded,
      missing: requirement.missingCourses(codes),
      unitsShort,
      credits: [...toward, ...asCourses],
    };
  });
}

function sameCredit(a: Credit, b: Credit): boolean {
  return (
    a.kind === b.kind &&
    a.description === b.description &&
    a.units === b.units &&
    a.requirementId === b.requirementId &&
    a.courseCode === b.courseCode
  );
}
