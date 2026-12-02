export type ProgramKind = 'major' | 'emphasis' | 'core';

// A degree requirement, satisfied when enough of the courses it lists have been taken
// or planned. By default every listed course is needed; `count` allows "choose N of these".
// `programId` is the program it belongs to (the major, an emphasis or the University Core),
// `programKind` that program's kind, and `requirementId` its id from the API, when known.
// `units` is the fewest units it needs, for the Core Pathway; other requirements have none.
export class DegreeRequirement {
  readonly description: string;
  readonly courses: string[];
  readonly count: number;
  readonly programId: number | null;
  readonly programKind: ProgramKind | null;
  readonly requirementId: number | null;
  readonly units: number | null;

  constructor({
    description,
    courses,
    count = courses.length,
    programId = null,
    programKind = null,
    requirementId = null,
    units = null,
  }: {
    description: string;
    courses: string[];
    count?: number;
    programId?: number | null;
    programKind?: ProgramKind | null;
    requirementId?: number | null;
    units?: number | null;
  }) {
    this.description = description;
    this.courses = courses;
    this.count = count;
    this.programId = programId;
    this.programKind = programKind;
    this.requirementId = requirementId;
    this.units = units;
  }

  // Whether a credit or an unlisted course can count toward it by its id. Only a University
  // Core requirement can, the same rule as the server's: we list only a few of a Core area's
  // classes. Credit toward any other requirement names one of its courses instead
  // (Credit.courseCode), so it's clear which.
  get takesCredit(): boolean {
    return this.programKind === 'core';
  }

  // Whether a student can pick it for a credit or an unlisted course to count toward: it
  // takes credit, and has the id the credit is saved with.
  get isCreditTarget(): boolean {
    return this.takesCredit && this.requirementId !== null;
  }

  // Each credit toward it counts as one of the listed courses.
  stillNeeded(codes: Iterable<string>, credits = 0): number {
    const have = new Set(codes);
    const taken = this.courses.filter((c) => have.has(c)).length;
    return Math.max(0, this.count - taken - credits);
  }

  // How many more units it needs, for a requirement with a units minimum; 0 for any other.
  // `unitsTaken` gives a listed course's units if it's taken or planned, or 0, and
  // `creditUnits` is the units of the credits toward it.
  unitsShort(unitsTaken: (code: string) => number, creditUnits = 0): number {
    if (this.units === null) return 0;
    const courseUnits = this.courses.reduce((sum, code) => sum + unitsTaken(code), 0);
    return Math.max(0, this.units - courseUnits - creditUnits);
  }

  // Listed courses that haven't been taken or planned yet.
  missingCourses(codes: Iterable<string>): string[] {
    const have = new Set(codes);
    return this.courses.filter((c) => !have.has(c));
  }
}

// The courses that only University Core requirements list, like ENGL 1A. MATH 11 meets the
// Core's Mathematics but is a major course too, so it isn't one.
export function coreOnlyCourses(requirements: readonly DegreeRequirement[]): Set<string> {
  const forMajor = new Set(requirements.filter((r) => !r.takesCredit).flatMap((r) => r.courses));
  return new Set(requirements.filter((r) => r.takesCredit).flatMap((r) => r.courses.filter((c) => !forMajor.has(c))));
}

// Courses in the two groups course lists show them in: the major's (and anything else), then
// the University Core classes we list (only a few of them).
export function courseGroups<C extends { code: string }>(
  courses: readonly C[],
  requirements: readonly DegreeRequirement[],
): { heading: string; courses: C[] }[] {
  const coreOnly = coreOnlyCourses(requirements);
  return [
    { heading: 'Major and other courses', courses: courses.filter((c) => !coreOnly.has(c.code)) },
    { heading: 'University Core (a few of the classes)', courses: courses.filter((c) => coreOnly.has(c.code)) },
  ];
}
