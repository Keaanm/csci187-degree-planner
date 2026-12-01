import { MAX_PLAN_NAME_LENGTH } from '@/api/client';
import { hasControlCharacter } from '@/domain/DegreePlan';

// What's wrong with a plan name as the server checks it, or null: trimmed, 1 to 60
// characters (code points, so an emoji counts as one). The inputs have no maxLength,
// which would count UTF-16 units instead.
export function planNameProblem(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Give the plan a name';
  if ([...trimmed].length > MAX_PLAN_NAME_LENGTH) return `Use at most ${MAX_PLAN_NAME_LENGTH} characters`;
  if (hasControlCharacter(trimmed)) return 'Remove the tab or line break from the name';
  return null;
}
