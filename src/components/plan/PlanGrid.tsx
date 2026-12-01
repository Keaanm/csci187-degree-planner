import type { ReactNode } from 'react';
import { cn } from 'cn';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TERMS } from '@/domain/DegreePlan';

// Read-only pieces of the 4-year grid, shared by the plan page and a shared plan, so the
// two look the same.

// A year's name in its heading, labeling its section by `id`.
export function YearTitle({ id, year }: { id: string; year: number }) {
  return (
    <span id={id} className="text-lg font-semibold">
      Year {year + 1}
    </span>
  );
}

// The rest of a year's heading, like its units, at the far right.
export function YearDetail({ children }: { children: ReactNode }) {
  return <span className="ml-auto text-sm font-normal text-muted-foreground">{children}</span>;
}

// A year's quarters, side by side on wider screens.
export function QuarterGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{children}</div>;
}

// A quarter's card: its term and `detail` (like its units) at the top, then `children`.
// A quarter after the plan meets everything to graduate is muted.
export function QuarterFrame({ quarter, detail, afterGraduation, className, children }: {
  quarter: number;
  detail: ReactNode;
  afterGraduation: boolean;
  className: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn(className, 'py-3', afterGraduation && 'border-dashed bg-muted/40 shadow-none')}>
      <CardHeader className="flex items-baseline justify-between px-3">
        <CardTitle className="text-sm">{TERMS[quarter % TERMS.length]}</CardTitle>
        <CardDescription className="text-xs">{detail}</CardDescription>
      </CardHeader>
      {children}
    </Card>
  );
}
