import { Circle, CircleCheck, CircleX } from 'lucide-react';
import { cn } from 'cn';
import type { CourseStatus } from '@/domain/DegreePlan';

// A course's status as an icon, in the same colors as everywhere else: green completed,
// red failed, plain planned. `className` sets its size.
const ICONS = { completed: CircleCheck, failed: CircleX, planned: Circle };
const COLORS: Record<CourseStatus, string> = {
  completed: 'text-green-600',
  failed: 'text-destructive',
  planned: 'text-muted-foreground',
};

export default function CourseStatusIcon({ status, className }: { status: CourseStatus; className: string }) {
  const Icon = ICONS[status];
  return <Icon className={cn(className, COLORS[status])} />;
}
