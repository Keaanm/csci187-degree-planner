import type { Course } from '@/domain/Course';
import type { DegreeRequirement } from '@/domain/DegreeRequirement';
import { UnlistedCourse } from '@/domain/UnlistedCourse';
import type { UnlistedCourseFields } from '@/domain/UnlistedCourse';

export const YEARS = 4;
export const TERMS = ['Fall', 'Winter', 'Spring'] as const;
export const QUARTER_COUNT = YEARS * TERMS.length;
// SCU's usual limit for a quarter. Going over it is an overload, which needs approval.
export const USUAL_UNITS_PER_QUARTER = 19;
// The most units a quarter can have, even with an overload approved. The server has the same
// limits (kMaxUnitsPerQuarter and kMaxCourseUnits in server/src/PlanRules.h).
export const MAX_UNITS_PER_QUARTER = 25;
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

// A year of the plan's school year, like "2025–26" for Year 1 of a student who started in
// Fall 2025.
export function schoolYear(startYear: number, year: number): string {
  const fall = startYear + year;
  return `${fall}–${String(fall + 1).slice(-2)}`;
}

// The quarters from `first` to the plan's last, like the open ones after the confirmed past.
export function quartersFrom(first: number): number[] {
  return Array.from({ length: Math.max(0, QUARTER_COUNT - first) }, (_, i) => first + i);
}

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
  // The unlisted courses that count toward it (planned or completed ones, as counted).
  unlisted: UnlistedCourse[];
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
// The kinds a new credit can be. A Core or elective class taken at SCU now goes in its
// quarter as a course that isn't listed; credits saved with those kinds still count.
export const NEW_CREDIT_KINDS: readonly CreditKind[] = ['ap', 'transfer', 'abroad'];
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

// What's wrong with a name or description the student typed (`field`), as the server checks
// it, or undefined if nothing is. It's trimmed, and counted in code points, so an emoji is
// one character. `empty` asks for one when it's blank.
export function textProblem(text: string, maxLength: number, field: string, empty: string): string | undefined {
  const trimmed = text.trim();
  if (!trimmed) return empty;
  if ([...trimmed].length > maxLength) return `Use at most ${maxLength} characters`;
  if (hasControlCharacter(trimmed)) return `Remove the tab or line break from the ${field}`;
  return undefined;
}
export const MIN_CREDIT_UNITS = 1;
export const MAX_CREDIT_UNITS = 60;

// Units that aren't a course in the plan: a Core or elective class, AP or transfer credit,
// or study abroad. It counts as completed, with its own units. `courseCode` is the catalog
// course it stands in for (AP Calculus for MATH 11), which then counts as completed before
// Year 1 Fall, for prerequisites and requirements. `requirementId` is the University Core
// requirement it meets, for a Core class that isn't one of the few the area lists (or was
// taken elsewhere). Either can be null. The same shape as the API's.
export interface Credit {
  kind: CreditKind;
  description: string;
  units: number;
  requirementId: number | null;
  courseCode: string | null;
}

// The longest name an unlisted course can have: the same as a credit's description.
export const MAX_UNLISTED_NAME_LENGTH = MAX_CREDIT_DESCRIPTION_LENGTH;
export const MIN_COURSE_UNITS = 1;
// The most units one course can have.
export const MAX_COURSE_UNITS = 18;

// What's wrong with each field of an unlisted course, as the server checks it. A field
// that's fine has no entry.
export interface UnlistedCourseProblems {
  name?: string;
  units?: string;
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

// One course in the plan, as sent to and from the API. For an unlisted course, `code` is
// its name and `unlisted` has the rest of what the student entered.
export interface PlanCourse {
  code: string;
  quarter: number;
  status: CourseStatus;
  unlisted?: Omit<UnlistedCourseFields, 'name'>;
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

  // Why this plan can't take the credit, field by field; empty if it can. `replacing` is the
  // index of the credit being edited, which this one replaces. The server checks the same rules.
  creditProblems(credit: Credit, replacing?: number): CreditProblems {
    const problems: CreditProblems = {};
    const description = textProblem(
      credit.description,
      MAX_CREDIT_DESCRIPTION_LENGTH,
      'description',
      'Describe the credit, like "AP Calculus BC"',
    );
    if (description) problems.description = description;
    if (!Number.isInteger(credit.units) || credit.units < MIN_CREDIT_UNITS || credit.units > MAX_CREDIT_UNITS) {
      problems.units = `Units must be a whole number from ${MIN_CREDIT_UNITS} to ${MAX_CREDIT_UNITS}`;
    }
    const code = credit.courseCode;
    if (code != null) {
      // One record per course: either it's in the plan or a credit stands in for it.
      if (!this.offered.some((c) => c.code === code)) problems.courseCode = `${code} isn't in the course list`;
      else if (this.credits.some((c, i) => c.courseCode === code && i !== replacing)) {
        problems.courseCode = `Another credit already counts as ${code}`;
      } else if (this.attempts(code).length > 0) {
        problems.courseCode = `${code} is already in your plan. Remove it from the plan first.`;
      }
    }
    if (replacing === undefined && this.credits.length >= MAX_CREDITS) {
      problems.count = `A plan can have at most ${MAX_CREDITS} credits`;
    }
    return problems;
  }

  // Adds other credit, trimming its description. Throws if the server would reject it.
  addCredit(credit: Credit): DegreePlan {
    const [problem] = Object.values(this.creditProblems(credit));
    if (problem) throw new Error(problem);
    const added = { ...credit, description: credit.description.trim() };
    return new DegreePlan(this.offered, this.quarters, this.statuses, [...this.credits, added]);
  }

  // Changes the credit at `index`, keeping its place. Throws if the server would reject it.
  replaceCredit(index: number, credit: Credit): DegreePlan {
    const [problem] = Object.values(this.creditProblems(credit, index));
    if (problem) throw new Error(problem);
    const replaced = { ...credit, description: credit.description.trim() };
    return new DegreePlan(this.offered, this.quarters, this.statuses, this.credits.map((c, i) => (i === index ? replaced : c)));
  }

  creditFor(code: string): Credit | undefined {
    return this.credits.find((c) => c.courseCode === code);
  }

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
  // An unlisted course already in the plan can be added again too, to retake it.
  addCourse(quarter: number, code: string): DegreePlan {
    this.checkQuarter(quarter);
    const course = this.offered.find((c) => c.code === code) ?? this.unlistedCourse(code);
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

  // Why this plan can't take the unlisted course in `quarter`, field by field; empty if it
  // can. `replacing` is the name of the unlisted course being edited in that quarter, which
  // the new fields replace. The server checks the same rules.
  unlistedProblems(quarter: number, fields: UnlistedCourseFields, replacing?: string): UnlistedCourseProblems {
    this.checkQuarter(quarter);
    const problems: UnlistedCourseProblems = {};
    const name = fields.name.trim();
    const nameProblem =
      textProblem(name, MAX_UNLISTED_NAME_LENGTH, 'name', 'Name the course, like "PHIL 26: Ethics"') ??
      // Keeping the same name only changes its units or requirement, so its retakes still fit.
      (name === replacing ? undefined : this.nameTaken(quarter, name, replacing));
    if (nameProblem) problems.name = nameProblem;

    const replaced = replacing === undefined ? 0 : (this.coursesIn(quarter).find((c) => c.code === replacing)?.units ?? 0);
    if (!Number.isInteger(fields.units) || fields.units < MIN_COURSE_UNITS || fields.units > MAX_COURSE_UNITS) {
      problems.units = `Units must be a whole number from ${MIN_COURSE_UNITS} to ${MAX_COURSE_UNITS}`;
    } else if (this.unitsIn(quarter) - replaced + fields.units > MAX_UNITS_PER_QUARTER) {
      problems.units = `${quarterLabel(quarter)} can't have more than ${MAX_UNITS_PER_QUARTER} units`;
    }
    return problems;
  }

  // Adds a course that isn't in the course list, trimming its name. Throws if the server
  // would reject it.
  addUnlistedCourse(quarter: number, fields: UnlistedCourseFields): DegreePlan {
    const course = this.checkedUnlisted(quarter, fields);
    return this.withQuarter(quarter, [...this.quarters[quarter], course]);
  }

  // Changes the unlisted course `name` in `quarter`, keeping its place and status.
  editUnlistedCourse(quarter: number, name: string, fields: UnlistedCourseFields): DegreePlan {
    const status = this.statusIn(quarter, name);
    const course = this.checkedUnlisted(quarter, fields, name);
    const statuses = new Map(this.statuses);
    statuses.delete(courseKey(quarter, name));
    if (status !== 'planned') statuses.set(courseKey(quarter, course.code), status);
    return new DegreePlan(
      this.offered,
      this.quarters.map((q, i) => (i === quarter ? q.map((c) => (c.code === name ? course : c)) : q)),
      statuses,
      this.credits,
    );
  }

  // Why `name` can't be a new unlisted course in `quarter`, or undefined if it can: it's a
  // listed course, or the plan already has a course by that name (ignoring case) that
  // wasn't failed in an earlier quarter. `replacing` is the course in `quarter` it replaces.
  private nameTaken(quarter: number, name: string, replacing?: string): string | undefined {
    const listed = this.offered.find((c) => sameName(c.code, name));
    if (listed) return `${listed.code} is in the course list, so search for it instead`;
    const others = this.entries().filter(
      (e) => sameName(e.course.code, name) && !(e.quarter === quarter && e.course.code === replacing),
    );
    const other = others.find((e) => e.course.code !== name);
    if (other) return `${name} is already in your plan as ${other.course.code}`;
    if (others.some((e) => e.status !== 'failed')) return `${name} is already in your plan`;
    const last = others.at(-1);
    if (last && quarter <= last.quarter) return `Retake ${name} after ${quarterLabel(last.quarter)}, when it was failed`;
    return undefined;
  }

  // The quarter with the course's attempt that isn't failed, or undefined if it has none.
  plannedIn(code: string): number | undefined {
    return this.attempts(code).find((a) => a.status !== 'failed')?.quarter;
  }

  // The unlisted course with that name, from any quarter, or undefined.
  unlistedCourse(name: string): UnlistedCourse | undefined {
    for (const courses of this.quarters) {
      const course = courses.find((c) => c.code === name);
      if (course instanceof UnlistedCourse) return course;
    }
    return undefined;
  }

  // Moves a course from one quarter to another, keeping its status. Throws, leaving the plan
  // as it was, if the course can't go there: the other quarter is full, or a retake would
  // no longer come after its failed attempt.
  moveCourse(from: number, code: string, to: number): DegreePlan {
    if (to === from) throw new Error(`${code} is already in ${quarterLabel(to)}`);
    const status = this.statusIn(from, code);
    const retake = this.attempts(code).find((a) => a.quarter > from);
    if (retake) throw new Error(`${code} is retaken in ${quarterLabel(retake.quarter)}, so move the retake instead`);
    const course = this.coursesIn(from).find((c) => c.code === code)!;
    const removed = this.removeCourse(from, code);
    // An unlisted course keeps its own units and requirement, which can differ from an
    // earlier failed attempt's.
    const moved = course instanceof UnlistedCourse ? removed.addUnlistedCourse(to, course) : removed.addCourse(to, code);
    return status === 'planned' ? moved : moved.setStatus(to, code, status);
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

  // The first of `quarters` with room for `units` more without an overload, or the first of
  // them if none has.
  firstWithRoom(quarters: readonly number[], units: number): number | undefined {
    return quarters.find((q) => this.unitsIn(q) + units <= USUAL_UNITS_PER_QUARTER) ?? quarters[0];
  }

  // Over SCU's usual units: allowed, since a student can get an overload approved.
  isOverloaded(quarter: number): boolean {
    return this.unitsIn(quarter) > USUAL_UNITS_PER_QUARTER;
  }

  // Whether any quarter from `first` to `last` has a course in it.
  hasCoursesBetween(first: number, last: number): boolean {
    for (let q = first; q <= last; q++) if (this.coursesIn(q).length > 0) return true;
    return false;
  }

  // Every course in the quarter, failed ones too: a failed course was still taken that quarter.
  unitsIn(quarter: number): number {
    return this.coursesIn(quarter).reduce((sum, c) => sum + c.units, 0);
  }

  // The units in a year's quarters (year 0 is Year 1), counted the same way as unitsIn.
  unitsInYear(year: number): number {
    return yearQuarters(year).reduce((sum, q) => sum + this.unitsIn(q), 0);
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
    const unlisted = this.unlistedWith((status) => status !== 'failed');
    return statusFor(requirements, this.courseCodes(), this.credits, unlisted, this.offered);
  }

  completedRequirementStatus(requirements: readonly DegreeRequirement[]): RequirementStatus[] {
    const unlisted = this.unlistedWith((status) => status === 'completed');
    return statusFor(requirements, this.completedCodes(), this.credits, unlisted, this.offered);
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
      rows.every((r, i) => sameRow(r, otherRows[i])) &&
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
    return this.entries().map(({ course, quarter, status }) => {
      const row: PlanCourse = { code: course.code, quarter, status };
      if (course instanceof UnlistedCourse) row.unlisted = { units: course.units, requirementId: course.requirementId };
      return row;
    });
  }

  // Rows can be in any order. What the server would now reject (a course that isn't offered,
  // a bad quarter, a quarter over MAX_UNITS_PER_QUARTER, a retake that breaks the rule, a
  // course a credit stands in for, or a bad credit) is skipped: keeping it would make every
  // later save fail. That can only happen if the rules or the course list changed since.
  // A credit whose course isn't offered any more keeps its units without the course. With
  // `requirements`, a credit's or unlisted course's link to a requirement that doesn't take
  // credit (a credit saved before credit had to name its course) is dropped, for the same reason.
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
        if (row.unlisted) {
          const requirementId = takesCredit(row.unlisted.requirementId) ? row.unlisted.requirementId : null;
          plan = plan.addUnlistedCourse(row.quarter, { name: row.code, units: row.unlisted.units, requirementId });
        } else {
          plan = plan.addCourse(row.quarter, row.code);
        }
        if (row.status === 'completed' || row.status === 'failed') {
          plan = plan.setStatus(row.quarter, row.code, row.status);
        }
      } catch {
        // Skip rows that are no longer valid.
      }
    }
    return plan;
  }

  // The unlisted courses whose status passes `counts`, from every quarter.
  private unlistedWith(counts: (status: CourseStatus) => boolean): UnlistedCourse[] {
    return this.entries().flatMap(({ course, status }) =>
      course instanceof UnlistedCourse && counts(status) ? [course] : [],
    );
  }

  // The unlisted course `fields` describe, trimmed, after checking it fits in `quarter`.
  private checkedUnlisted(quarter: number, fields: UnlistedCourseFields, replacing?: string): UnlistedCourse {
    const [problem] = Object.values(this.unlistedProblems(quarter, fields, replacing));
    if (problem) throw new Error(problem);
    return new UnlistedCourse({ ...fields, name: fields.name.trim() });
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
// An unlisted course meeting a requirement counts the same way.
function statusFor(
  requirements: readonly DegreeRequirement[],
  codes: string[],
  credits: readonly Credit[],
  unlisted: readonly UnlistedCourse[],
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
    const meeting = requirement.takesCredit
      ? unlisted.filter((c) => c.requirementId !== null && c.requirementId === requirement.requirementId)
      : [];
    const extraUnits = [...toward, ...meeting].reduce((sum, c) => sum + c.units, 0);
    const stillNeeded = requirement.stillNeeded(codes, toward.length + meeting.length);
    const unitsShort = requirement.unitsShort(unitsTaken, extraUnits);
    return {
      requirement,
      satisfied: stillNeeded === 0 && unitsShort === 0,
      stillNeeded,
      missing: requirement.missingCourses(codes),
      unitsShort,
      credits: [...toward, ...asCourses],
      unlisted: meeting,
    };
  });
}

// Course names and codes match ignoring the case of A to Z, so "phil 26" and "PHIL 26" are
// one course. Only ASCII letters, the same as the server, so both refuse the same names.
function sameName(a: string, b: string): boolean {
  const lower = (text: string) => text.replace(/[A-Z]/g, (c) => c.toLowerCase());
  return lower(a) === lower(b);
}

function sameRow(a: PlanCourse, b: PlanCourse): boolean {
  return (
    a.code === b.code &&
    a.quarter === b.quarter &&
    a.status === b.status &&
    a.unlisted?.units === b.unlisted?.units &&
    a.unlisted?.requirementId === b.unlisted?.requirementId
  );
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
