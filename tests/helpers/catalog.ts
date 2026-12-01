import { Course } from '@/domain/Course';
import { DegreeRequirement } from '@/domain/DegreeRequirement';
import courseData from '@/data/courses.json';
import programData from '@/data/programs.json';
import requirementData from '@/data/requirements.json';

// The seed data as domain objects, so the unit tests can use the real courses and requirements.
// The app itself loads them from the API.
export const catalog: Course[] = courseData.map(
  (c) => new Course(c.code, c.title, c.description, c.units, c.prerequisites),
);

// The requirements a plan with the Software emphasis checks: the major's and Software's.
const checkedPrograms = new Set([programData[0].name, 'Software']);
export const requirements: DegreeRequirement[] = requirementData
  .filter((r) => checkedPrograms.has(r.program))
  .map((r) => new DegreeRequirement(r.description, r.courses, 'count' in r ? r.count : undefined));

