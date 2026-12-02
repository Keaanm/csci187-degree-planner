import { Course } from '@/domain/Course';

// What the student enters for a course that isn't in the course list. `requirementId` is
// the University Core requirement it meets, if any.
export interface UnlistedCourseFields {
  name: string;
  units: number;
  requirementId: number | null;
}

// A course the student added that isn't in the course list, like one of the many University
// Core classes we don't list. It sits in a quarter like any course, and its name stands in
// for a code. It has no prerequisites or description, since the student only gives its name.
export class UnlistedCourse extends Course {
  readonly requirementId: number | null;

  constructor({ name, units, requirementId }: UnlistedCourseFields) {
    super({ code: name, title: '', description: '', units });
    this.requirementId = requirementId;
  }

  get name(): string {
    return this.code;
  }

  get fields(): UnlistedCourseFields {
    return { name: this.name, units: this.units, requirementId: this.requirementId };
  }
}
