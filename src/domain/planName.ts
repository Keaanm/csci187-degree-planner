import { MAX_PLAN_NAME_LENGTH } from '@/api/client';
import { textProblem } from '@/domain/DegreePlan';

// What's wrong with a plan name as the server checks it, or null: trimmed, 1 to 60
// characters. The inputs have no maxLength, which would count UTF-16 units instead.
export function planNameProblem(name: string): string | null {
  return textProblem(name, MAX_PLAN_NAME_LENGTH, 'name', 'Give the plan a name') ?? null;
}
