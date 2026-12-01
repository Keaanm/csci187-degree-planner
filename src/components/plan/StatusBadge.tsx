import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import type { CourseStatus } from '@/domain/DegreePlan';

// A course's status as a badge, in the same colors as everywhere else: green completed,
// blue in the plan, red failed.
const COLORS: Record<CourseStatus, string> = {
  completed: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
  planned: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
  failed: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
};

export default function StatusBadge({ status, children }: { status: CourseStatus; children: ReactNode }) {
  return <Badge className={`border-transparent ${COLORS[status]}`}>{children}</Badge>;
}
