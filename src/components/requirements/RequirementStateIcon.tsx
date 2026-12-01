import { Circle, CircleCheck, CircleDashed } from 'lucide-react';
import { cn } from 'cn';
import type { RequirementProgress } from '@/domain/DegreePlan';

// A requirement's state as an icon: green completed, blue covered by the plan, plain not
// covered. The plan page and a shared plan both use it. `className` sets its size and
// place, and `label` names it for screen readers when it stands alone.
const ICONS = { completed: CircleCheck, planned: CircleDashed, missing: Circle };
const COLORS: Record<RequirementProgress['state'], string> = {
  completed: 'text-green-600',
  planned: 'text-blue-600 dark:text-blue-400',
  missing: 'text-muted-foreground',
};

export default function RequirementStateIcon({ state, className, label }: {
  state: RequirementProgress['state'];
  className: string;
  label?: string;
}) {
  const Icon = ICONS[state];
  // Lucide hides an icon from screen readers unless it has an aria- prop at all, so the
  // label is only passed when there is one.
  return <Icon className={cn(className, COLORS[state])} {...(label && { 'aria-label': label })} />;
}
