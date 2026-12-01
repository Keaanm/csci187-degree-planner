// A degree requirement, satisfied when enough of the courses it lists have been taken
// or planned. By default every listed course is needed; `count` allows "choose N of these".
// `programId` is the program it belongs to (the major, an emphasis or the University Core),
// and `requirementId` its id from the API, when known. `units` is the fewest units it needs,
// for the Core Pathway; other requirements have none.
export class DegreeRequirement {
  readonly description: string;
  readonly courses: string[];
  readonly count: number;
  readonly programId: number | null;
  readonly requirementId: number | null;
  readonly units: number | null;

  constructor({ description, courses, count = courses.length, programId = null, requirementId = null, units = null }: {
    description: string;
    courses: string[];
    count?: number;
    programId?: number | null;
    requirementId?: number | null;
    units?: number | null;
  }) {
    this.description = description;
    this.courses = courses;
    this.count = count;
    this.programId = programId;
    this.requirementId = requirementId;
    this.units = units;
  }

  // Whether a credit can count toward it by its id. Only a University Core requirement can:
  // Core classes aren't in our catalog, so it lists no courses. Credit toward any other
  // requirement names one of its courses instead (Credit.courseCode), so it's clear which.
  get takesCredit(): boolean {
    return this.courses.length === 0;
  }

  // How many more of the listed courses are needed. Each credit toward it counts as one.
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
