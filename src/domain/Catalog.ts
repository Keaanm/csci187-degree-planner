import type { Course } from '@/domain/Course';
import type { DegreeRequirement } from '@/domain/DegreeRequirement';

// The offered courses and the degree requirements, and the lookups across them.
export class Catalog {
  readonly courses: readonly Course[];
  readonly requirements: readonly DegreeRequirement[];

  constructor(courses: readonly Course[], requirements: readonly DegreeRequirement[]) {
    this.courses = courses;
    this.requirements = requirements;
  }

  find(code: string): Course | undefined {
    return this.courses.find((c) => c.code === code);
  }

  // Courses whose code, title or description contains the search (ignoring case). A code
  // also matches without its space, so "csci161" finds CSCI 161.
  search(search: string): Course[] {
    const term = search.trim().toLowerCase();
    const squashed = term.replace(/\s+/g, '');
    return this.courses.filter(
      (c) =>
        [c.code, c.title, c.description].some((text) => text.toLowerCase().includes(term)) ||
        c.code.toLowerCase().replace(/\s+/g, '').includes(squashed),
    );
  }

  requirementsSatisfiedBy(code: string): DegreeRequirement[] {
    return this.requirements.filter((r) => r.courses.includes(code));
  }

  coursesRequiring(code: string): Course[] {
    return this.courses.filter((c) => c.prerequisites.some((group) => group.includes(code)));
  }
}
