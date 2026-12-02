import { useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export interface SearchOption {
  value: string;
  label: string;
}

export interface SearchGroup {
  heading: string;
  options: SearchOption[];
}

// A choice from a long list that can be searched, like the "Add course" picker, instead of
// scrolled. `groups(search)` gives the options matching what's typed, in groups under
// headings, so each list searches its own way; `none` is the empty choice, listed first.
// Field passes `id` and the aria props, which go on the button that opens it.
export default function SearchSelect({ value, onChange, none, groups, placeholder, id, ...aria }: {
  value: string;
  onChange: (value: string) => void;
  none: string;
  groups: (search: string) => SearchGroup[];
  placeholder: string;
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const chosen = groups('').flatMap((g) => g.options).find((o) => o.value === value);
  const term = search.trim();
  const found = groups(term).filter((g) => g.options.length > 0);

  function changeOpen(next: boolean) {
    setOpen(next);
    setSearch('');
  }

  function choose(next: string) {
    onChange(next);
    changeOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={changeOpen} modal>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal"
          {...aria}
        >
          <span className="truncate">{chosen?.label ?? none}</span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="flex max-h-(--radix-popover-content-available-height) w-(--radix-popover-trigger-width) flex-col p-0"
        align="start"
        collisionPadding={8}
      >
        <Command shouldFilter={false} className="min-h-0">
          <CommandInput placeholder={placeholder} value={search} onValueChange={setSearch} />
          <CommandList className="min-h-0 flex-1">
            <CommandEmpty>Nothing matches.</CommandEmpty>
            {term === '' && (
              <CommandGroup>
                <Option label={none} selected={value === ''} onSelect={() => choose('')} />
              </CommandGroup>
            )}
            {found.map((g) => (
              <CommandGroup key={g.heading} heading={g.heading}>
                {g.options.map((o) => (
                  <Option key={o.value} label={o.label} selected={o.value === value} onSelect={() => choose(o.value)} />
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function Option({ label, selected, onSelect }: { label: string; selected: boolean; onSelect: () => void }) {
  return (
    <CommandItem value={label} onSelect={onSelect}>
      <Check className={selected ? 'opacity-100' : 'opacity-0'} />
      <span className="truncate">{label}</span>
    </CommandItem>
  );
}
