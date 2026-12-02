import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { Course } from '@/domain/Course';
import { quarterLabel } from '@/domain/DegreePlan';
import { coreOnlyCourses } from '@/domain/DegreeRequirement';
import { usePlan } from '@/state/PlanContext';
import { useCatalog, usePlanRequirements } from '@/api/queries';

// Searches the offered courses, in two groups: the major's (and
// anything else), then the University Core classes we list. Below the list, always in view,
// `onAddUnlisted` adds a course that isn't listed, named with what was searched for.
export default function CoursePicker({ label, onPick, onAddUnlisted }: {
  label: string;
  onPick: (code: string) => void;
  onAddUnlisted: (name: string) => void;
}) {
  const catalog = useCatalog();
  const requirements = usePlanRequirements();
  const { plan } = usePlan();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  function changeOpen(next: boolean) {
    setOpen(next);
    setSearch('');
  }

  function pick(code: string) {
    onPick(code);
    changeOpen(false);
  }

  function addUnlisted() {
    onAddUnlisted(search.trim());
    changeOpen(false);
  }

  const coreOnly = coreOnlyCourses(requirements);
  const isCore = (c: Course) => coreOnly.has(c.code);
  // Filter with catalog.search so this matches the course lookup page. A course already in
  // the plan still shows, greyed out with where it is, so a search for it doesn't come up
  // empty and look like it needs adding as an unlisted course.
  const found = catalog.search(search);
  const whereInPlan = (code: string) => {
    if (plan.creditFor(code)) return 'Have credit';
    const attempt = plan.attempts(code).find((a) => a.status !== 'failed');
    return attempt ? `In ${quarterLabel(attempt.quarter)}` : null;
  };
  const groups = [
    { heading: 'Major and other courses', courses: found.filter((c) => !isCore(c)) },
    { heading: 'University Core (a few of the classes)', courses: found.filter(isCore) },
  ];

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start border border-dashed text-muted-foreground"
          aria-label={label}
        >
          <Plus /> Add course
        </Button>
      </PopoverTrigger>
      {/* No taller than the room on screen, so the list scrolls and the link below it stays in view. */}
      <PopoverContent
        className="flex max-h-(--radix-popover-content-available-height) w-[min(24rem,calc(100vw-2rem))] flex-col p-0"
        align="start"
        collisionPadding={8}
      >
        <Command shouldFilter={false} className="min-h-0">
          <CommandInput placeholder="Search courses…" value={search} onValueChange={setSearch} />
          <CommandList className="min-h-0 flex-1">
            <CommandEmpty>No matching courses in our list.</CommandEmpty>
            {groups.map(({ heading, courses }) =>
              courses.length === 0 ? null : (
                <CommandGroup key={heading} heading={heading}>
                  {courses.map((c) => {
                    const where = whereInPlan(c.code);
                    return (
                      <CommandItem key={c.code} value={c.code} disabled={where !== null} onSelect={() => pick(c.code)}>
                        <span className="w-20 shrink-0 font-medium">{c.code}</span>
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">{c.title}</span>
                        <span className="shrink-0 text-right text-xs text-muted-foreground">{where ?? `${c.units} units`}</span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              ),
            )}
          </CommandList>
          {/* Outside the scrolling list, so it's in view without searching or scrolling. */}
          <div className="shrink-0 border-t p-1">
            <Button variant="ghost" size="sm" className="w-full justify-start font-normal" onClick={addUnlisted}>
              <Plus />
              <span className="truncate">
                {search.trim() ? `Add “${search.trim()}” as a course that isn’t listed` : 'Course not in the list? Add it yourself'}
              </span>
            </Button>
          </div>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
