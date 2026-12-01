import { useMemo } from 'react';
import {
  MutationCache,
  QueryCache,
  QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import {
  ApiError,
  confirmQuarters,
  createPlan,
  deletePlan,
  fetchCourses,
  fetchMe,
  fetchPlan,
  fetchPlans,
  fetchPrograms,
  fetchRequirements,
  logIn,
  logOut,
  fetchSharedPlan,
  savePlan,
  sharePlan,
  signUp,
  stopSharing,
  unlockQuarters,
  updatePlan,
} from '@/api/client';
import type { LoadedPlan, PlanInfo, Program, SignUp, Student } from '@/api/client';
import type { DegreeRequirement } from '@/domain/DegreeRequirement';
import { Catalog } from '@/domain/Catalog';
import type { Course } from '@/domain/Course';
import type { DegreePlan } from '@/domain/DegreePlan';
import { usePlans } from '@/state/PlansContext';

// Loading and errors are handled by <Suspense> and <ErrorBoundary> in App.

const meKey = ['me'];
// Why the last session ended: the student logged out, or it expired (a 401). Only the
// login page reads it, to explain why the student is there.
const sessionEndKey = ['sessionEnd'];
export type SessionEnd = 'loggedOut' | 'expired' | null;
const coursesQuery = queryOptions({ queryKey: ['courses'], queryFn: () => fetchCourses() });
const requirementsQuery = queryOptions({ queryKey: ['requirements'], queryFn: () => fetchRequirements() });
const programsQuery = queryOptions({ queryKey: ['programs'], queryFn: () => fetchPrograms() });
// Keyed by student, so logging in as someone else never shows the last student's plans.
// Every key starts with 'plan', so ending a session removes them all.
const planListKey = (student: Student | null) => ['plan', student?.email ?? null, 'list'];
const planKey = (student: Student | null, planId: number) => ['plan', student?.email ?? null, planId];
const planQuery = (
  student: Student | null,
  planId: number,
  courses: readonly Course[],
  requirements: readonly DegreeRequirement[],
) =>
  queryOptions({ queryKey: planKey(student, planId), queryFn: () => fetchPlan(planId, courses, fetch, requirements) });

// A 401 from any route means the session ended (it expired, or the student logged out in
// another tab), so the app goes back to the login page.
export function createQueryClient(options: { retry?: number } = {}) {
  const client: QueryClient = new QueryClient({
    defaultOptions: {
      // Data only changes when this app saves it, so it never goes stale.
      queries: { staleTime: Infinity, retry: (failures, error) => !isLoggedOut(error) && failures < (options.retry ?? 1) },
    },
    queryCache: new QueryCache({ onError: (error) => onApiError(client, error) }),
    mutationCache: new MutationCache({ onError: (error) => onApiError(client, error) }),
  });
  return client;
}

function onApiError(client: QueryClient, error: unknown) {
  endSessionIf401(client, error);
  // A 404 means a plan was deleted in another tab. Reloading the list drops it, and the
  // oldest plan opens instead of every save failing.
  if (error instanceof ApiError && error.status === 404) {
    void client.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'plan' && q.queryKey[2] === 'list' });
  }
}

function isLoggedOut(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

function endSessionIf401(client: QueryClient, error: unknown) {
  // Only a session that was open can expire; a 401 from logging in is a wrong password.
  if (isLoggedOut(error) && client.getQueryData(meKey)) endSession(client, 'expired');
}

function endSession(client: QueryClient, reason: SessionEnd) {
  client.setQueryData<SessionEnd>(sessionEndKey, reason);
  client.setQueryData<Student | null>(meKey, null);
  client.removeQueries({ queryKey: ['plan'] });
}

// The logged-in student, or null. Another tab can log out, log in as someone else or
// confirm quarters, and this tab can't tell, so the student is checked again whenever the
// window comes back into focus.
export function useMe() {
  const queryClient = useQueryClient();
  return useSuspenseQuery({ queryKey: meKey, queryFn: () => checkMe(queryClient), refetchOnWindowFocus: 'always' })
    .data;
}

async function checkMe(client: QueryClient): Promise<Student | null> {
  const before = client.getQueryData<Student | null>(meKey);
  const now = await fetchMe();
  if (!before) return now;
  if (!now || now.email !== before.email) {
    // Logged out or logged in as someone else in another tab. Showing the new student's
    // plans under this one's name would be wrong, so this session ends like an expired one.
    endSession(client, 'expired');
    return null;
  }
  // The plans load only after the student is checked, never alongside, so they can't be
  // another student's. Confirming copies quarters into every plan, so then all of them reload.
  if ((now.confirmedThrough ?? null) !== (before.confirmedThrough ?? null)) {
    void client.invalidateQueries({ queryKey: ['plan', now.email] });
  } else {
    void client.invalidateQueries({ queryKey: planListKey(now), exact: true });
  }
  return now;
}

export function useSessionEnd(): SessionEnd {
  return useQuery({ queryKey: sessionEndKey, queryFn: () => null, initialData: null, staleTime: Infinity }).data;
}

function useStartSession() {
  const queryClient = useQueryClient();
  return (student: Student) => {
    queryClient.removeQueries({ queryKey: ['plan'] });
    queryClient.setQueryData<SessionEnd>(sessionEndKey, null);
    queryClient.setQueryData<Student | null>(meKey, student);
  };
}

export function useLogIn() {
  const startSession = useStartSession();
  return useMutation({
    // Log-in answers with the email and start year only, so the student is loaded again for
    // the rest (which quarters they've confirmed).
    mutationFn: async ({ email, password }: { email: string; password: string }) => {
      const student = await logIn(email, password);
      return (await fetchMe()) ?? student;
    },
    onSuccess: startSession,
  });
}

export function useSignUp() {
  const startSession = useStartSession();
  return useMutation({ mutationFn: (details: SignUp) => signUp(details), onSuccess: startSession });
}

export function useLogOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => logOut(),
    onSuccess: () => endSession(queryClient, 'loggedOut'),
  });
}

export function useCourses() {
  return useSuspenseQuery(coursesQuery).data;
}

export function usePrograms() {
  return useSuspenseQuery(programsQuery).data;
}

// Every program's requirements, whichever the open plan checks.
export function useRequirements() {
  return useSuspenseQuery(requirementsQuery).data;
}

// The requirements the open plan checks: the major's and the University Core's, and its
// emphasis's once one is chosen.
export function usePlanRequirements() {
  const all = useRequirements();
  const programs = usePrograms();
  const emphasis = usePlans().openPlan.programId;
  return useMemo(() => requirementsFor(all, programs, emphasis), [all, programs, emphasis]);
}

// The requirements a plan with that emphasis checks: the major's, the Core's and the emphasis's.
export function requirementsFor(
  all: readonly DegreeRequirement[],
  programs: readonly Program[],
  emphasis: number | null,
): DegreeRequirement[] {
  const checked = new Set(programs.filter((p) => p.kind !== 'emphasis').map((p) => p.programId));
  if (emphasis !== null) checked.add(emphasis);
  return all.filter((r) => r.programId !== null && checked.has(r.programId));
}

export function useCatalog() {
  const courses = useCourses();
  const requirements = usePlanRequirements();
  return useMemo(() => new Catalog(courses, requirements), [courses, requirements]);
}

// The student's plans, oldest first. Never empty.
export function usePlanList() {
  const student = useMe();
  // Reloaded by checkMe when the window comes back into focus, so plans made, renamed or
  // deleted in another tab show up here.
  return useSuspenseQuery({ queryKey: planListKey(student), queryFn: () => fetchPlans() }).data;
}

// Changes one plan in the list, or removes it when `change` returns null.
function useUpdatePlanList() {
  const queryClient = useQueryClient();
  const student = useMe();
  return (planId: number, change: (plan: PlanInfo) => PlanInfo | null) =>
    queryClient.setQueryData<PlanInfo[]>(planListKey(student), (plans) =>
      plans?.flatMap((p) => {
        if (p.planId !== planId) return [p];
        const changed = change(p);
        return changed ? [changed] : [];
      }),
    );
}

// The plan only accepts courses the server offers, so it loads after the courses.
export function useSavedPlan(planId: number) {
  const courses = useCourses();
  const requirements = useRequirements();
  const student = useMe();
  return useSuspenseQuery(planQuery(student, planId, courses, requirements)).data;
}

export function useSavePlan(planId: number) {
  const queryClient = useQueryClient();
  const student = useMe();
  const updatePlanList = useUpdatePlanList();
  return useMutation({
    mutationFn: (plan: DegreePlan) => savePlan(planId, plan),
    onSuccess: (lastSaved, plan) => {
      queryClient.setQueryData<LoadedPlan>(planKey(student, planId), { plan, lastSaved });
      updatePlanList(planId, (p) => ({ ...p, lastSaved }));
    },
  });
}

export function useCreatePlan() {
  const queryClient = useQueryClient();
  const student = useMe();
  return useMutation({
    mutationFn: (details: { name: string; programId?: number | null; copyFrom?: number }) => createPlan(details),
    onSuccess: (created) => {
      queryClient.setQueryData<PlanInfo[]>(planListKey(student), (plans) => [...(plans ?? []), created]);
    },
  });
}

// Renames a plan or changes its emphasis.
export function useUpdatePlan() {
  const updatePlanList = useUpdatePlanList();
  return useMutation({
    mutationFn: ({ planId, ...changes }: { planId: number; name?: string; programId?: number | null }) =>
      updatePlan(planId, changes),
    onSuccess: (updated) => updatePlanList(updated.planId, () => updated),
  });
}

// Deletes a plan and opens `next` instead. `next` is loaded before the plan is deleted, so
// the page goes straight from one plan to the other instead of showing "Loading…".
// The deleted plan's courses stay cached: removing them while the plan is still on screen
// would refetch it and get a 404. A new plan never gets its id, since the server never
// reuses one (API.md), so they can't show up in another plan.
export function useDeletePlan() {
  const queryClient = useQueryClient();
  const student = useMe();
  const courses = useCourses();
  const requirements = useRequirements();
  const updatePlanList = useUpdatePlanList();
  return useMutation({
    mutationFn: async ({ planId, next }: { planId: number; next: number }) => {
      await queryClient.ensureQueryData(planQuery(student, next, courses, requirements));
      await deletePlan(planId);
    },
    onSuccess: (_, { planId }) => updatePlanList(planId, () => null),
  });
}

// The last quarter the student confirmed, or -1 if none. Quarters up to it are locked.
export function useConfirmedThrough(): number {
  return useMe()?.confirmedThrough ?? -1;
}

// Confirms quarters through `confirmedThrough` using one plan. The server copies them into
// the student's other plans, so every plan is loaded again.
export function useConfirmQuarters() {
  const queryClient = useQueryClient();
  const student = useMe();
  return useMutation({
    mutationFn: ({ confirmedThrough, planId }: { confirmedThrough: number; planId: number }) =>
      confirmQuarters(confirmedThrough, planId),
    onSuccess: (me) => {
      queryClient.setQueryData<Student | null>(meKey, me);
      void queryClient.invalidateQueries({ queryKey: ['plan', student?.email ?? null] });
    },
  });
}

// Unlocks every confirmed quarter (see api.ts). Nothing is copied, so the plans stay as they are.
export function useUnlockQuarters() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => unlockQuarters(),
    onSuccess: (me) => queryClient.setQueryData<Student | null>(meKey, me),
  });
}

// Turns on the plan's read-only link (or gets the one it has) and returns its token.
export function useSharePlan() {
  const updatePlanList = useUpdatePlanList();
  return useMutation({
    mutationFn: (planId: number) => sharePlan(planId),
    onSuccess: (_, planId) => updatePlanList(planId, (p) => ({ ...p, shared: true })),
  });
}

export function useStopSharing() {
  const updatePlanList = useUpdatePlanList();
  return useMutation({
    mutationFn: (planId: number) => stopSharing(planId),
    onSuccess: (_, planId) => updatePlanList(planId, (p) => ({ ...p, shared: false })),
  });
}

// A plan someone shared, or null for a link that was turned off or never existed. Not
// under 'plan', so it isn't tied to who is logged in.
export function useSharedPlan(shareToken: string) {
  const courses = useCourses();
  return useSuspenseQuery({
    queryKey: ['shared', shareToken],
    queryFn: () =>
      fetchSharedPlan(shareToken, courses).catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }),
  }).data;
}
