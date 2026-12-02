import type { DegreeRequirement } from '@/domain/DegreeRequirement';
import type { UnlistedCourse } from '@/domain/UnlistedCourse';

// The line under an unlisted course: the University Core requirement it meets, looked up in
// `requirements`, or that it isn't in the course list. A failed one is struck through.
export default function UnlistedCourseNote({ course, requirements, failed = false }: {
  course: UnlistedCourse;
  requirements: readonly DegreeRequirement[];
  failed?: boolean;
}) {
  const meets = requirements.find((r) => r.requirementId !== null && r.requirementId === course.requirementId);
  return (
    <div className={`text-sm text-muted-foreground ${failed ? 'line-through' : ''}`}>
      {meets ? `Counts toward ${meets.description}` : 'Not in the course list'}
    </div>
  );
}
