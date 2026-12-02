import type { ReactNode } from 'react';
import { cn } from 'cn';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TERMS, calendarTerm } from '@/domain/DegreePlan';

// Read-only pieces of the 4-year grid, shared by the plan page and a shared plan, so the
// two look the same.

// A year's name in its heading, labeling its section by `id`, with its school year (like
// 2025–26) once the start year is known.
export function YearTitle({ id, year, startYear }: { id: string; year: number; startYear: number | null }) {
  const fall = startYear === null ? null : startYear + year;
  return (
    <span className="text-lg font-semibold">
      {/* Only "Year 1" names the section, so screen readers hear it as before. */}
      <span id={id}>Year {year + 1}</span>{' '}
      {fall !== null && (
        <span className="ml-2 text-sm font-normal text-muted-foreground">
          {fall}–{String(fall + 1).slice(-2)}
        </span>
      )}
    </span>
  );
}

// The rest of a year's heading, like its units, at the far right.
export function YearDetail({ children }: { children: ReactNode }) {
  return <span className="ml-auto text-sm font-normal text-muted-foreground">{children}</span>;
}

export function QuarterGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{children}</div>;
}

// A quarter's card: its term (like "Fall 2025", once the start year is known) and `detail`
// (like its units) at the top, then `children`. A quarter after the plan meets everything
// to graduate is muted.
export function QuarterFrame({ quarter, startYear, detail, afterGraduation, className, children }: {
  quarter: number;
  startYear: number | null;
  detail: ReactNode;
  afterGraduation: boolean;
  className: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn(className, 'py-3', afterGraduation && 'border-dashed bg-muted/40 shadow-none')}>
      <CardHeader className="flex items-baseline justify-between px-3">
        <CardTitle className="text-sm">
          {startYear === null ? TERMS[quarter % TERMS.length] : calendarTerm(startYear, quarter)}
        </CardTitle>
        <CardDescription className="text-xs">{detail}</CardDescription>
      </CardHeader>
      {children}
    </Card>
  );
}
