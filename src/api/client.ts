import { Course } from '@/domain/Course';
import { DegreePlan } from '@/domain/DegreePlan';
import type { Credit, PlanCourse } from '@/domain/DegreePlan';
import { DegreeRequirement } from '@/domain/DegreeRequirement';
import type { ProgramKind } from '@/domain/DegreeRequirement';

// Routes and JSON shapes are in API.md. The session cookie is sent automatically, so the
// plan routes always mean the logged-in student's plans.

type Fetch = typeof fetch;

// An error response, with its status so callers can tell a 401 (logged out) apart. The
// status is 0 when no response came back at all.
export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export interface Student {
  email: string;
  startYear: number;
  // The last quarter whose results the student confirmed, or null (see PATCH /api/me).
  confirmedThrough?: number | null;
}

export interface SignUp {
  email: string;
  password: string;
  startYear: number;
}

interface CourseJson {
  code: string;
  title: string;
  description: string;
  units: number;
  prerequisites: string[][];
}

interface RequirementJson {
  requirementId: number;
  description: string;
  count: number;
  programId: number;
  // Left out by a backend from before it.
  programKind?: ProgramKind;
  units: number | null;
  courses: string[];
}

export interface Program {
  programId: number;
  name: string;
  kind: ProgramKind;
}

// A backend from before credit could name a course leaves out `courseCode`, and
// `requirementId` may be left out too; both mean null.
type CreditJson = Omit<Credit, 'requirementId' | 'courseCode'> & {
  requirementId?: number | null;
  courseCode?: string | null;
};

function creditFromJson({ requirementId = null, courseCode = null, ...credit }: CreditJson): Credit {
  return { ...credit, requirementId, courseCode };
}

// A course in the API: a listed one by its code, or an unlisted one by its name, with the
// units and University Core requirement the student gave it.
type CourseRowJson =
  | { code: string; quarter: number; status: PlanCourse['status'] }
  | { name: string; units: number; requirementId: number | null; quarter: number; status: PlanCourse['status'] };

function rowFromJson(row: CourseRowJson): PlanCourse {
  if ('code' in row) return row;
  const { name, units, requirementId, quarter, status } = row;
  return { code: name, quarter, status, unlisted: { units, requirementId } };
}

function rowToJson({ code, quarter, status, unlisted }: PlanCourse): CourseRowJson {
  return unlisted ? { name: code, ...unlisted, quarter, status } : { code, quarter, status };
}

interface PlanJson {
  planId: number;
  lastSaved: string | null;
  courses: CourseRowJson[];
  // Left out by a backend from before other credit.
  credits?: CreditJson[];
}

// One of the student's plans, without its courses.
export interface PlanInfo {
  planId: number;
  name: string;
  programId: number | null;
  lastSaved: string | null;
  shared: boolean;
}

export const MAX_PLAN_NAME_LENGTH = 60;

export interface LoadedPlan {
  plan: DegreePlan;
  lastSaved: string | null;
}

export async function fetchCourses(fetchFn: Fetch = fetch): Promise<Course[]> {
  const courses = await getJson<CourseJson[]>(fetchFn, '/api/courses');
  return courses.map((c) => new Course(c));
}

// Every program's requirements. Which ones a plan checks depends on its emphasis
// (usePlanRequirements in queries.ts).
export async function fetchRequirements(fetchFn: Fetch = fetch): Promise<DegreeRequirement[]> {
  const requirements = await getJson<RequirementJson[]>(fetchFn, '/api/requirements');
  return requirements.map((r) => new DegreeRequirement(r));
}

// The major, its emphases and the University Core.
export async function fetchPrograms(fetchFn: Fetch = fetch): Promise<Program[]> {
  return getJson<Program[]>(fetchFn, '/api/programs');
}

// The logged-in student, or null when nobody is logged in.
export async function fetchMe(fetchFn: Fetch = fetch): Promise<Student | null> {
  const response = await request(fetchFn, '/api/me');
  if (response.status === 401) return null;
  return readJson<Student>(response);
}

// Confirms every quarter through `confirmedThrough` using one plan's courses and results.
// The server copies those quarters into the student's other plans.
export async function confirmQuarters(
  confirmedThrough: number,
  planId: number,
  fetchFn: Fetch = fetch,
): Promise<Student> {
  return readJson<Student>(await sendJson(fetchFn, 'PATCH', '/api/me', { confirmedThrough, planId }));
}

// Unlocks every confirmed quarter, so the student can add, remove or move courses in them,
// then confirm again.
export async function unlockQuarters(fetchFn: Fetch = fetch): Promise<Student> {
  return readJson<Student>(await sendJson(fetchFn, 'PATCH', '/api/me', { confirmedThrough: null }));
}

export async function signUp(details: SignUp, fetchFn: Fetch = fetch): Promise<Student> {
  return readJson<Student>(await sendJson(fetchFn, 'POST', '/api/signup', details));
}

export async function logIn(email: string, password: string, fetchFn: Fetch = fetch): Promise<Student> {
  return readJson<Student>(await sendJson(fetchFn, 'POST', '/api/login', { email, password }));
}

export async function logOut(fetchFn: Fetch = fetch): Promise<void> {
  const response = await request(fetchFn, '/api/logout', { method: 'POST' });
  if (!response.ok) await readJson(response);
}

// The logged-in student's plans, oldest first. Never empty: the server makes a "Main plan"
// at sign-up, and for older accounts when it starts.
export async function fetchPlans(fetchFn: Fetch = fetch): Promise<PlanInfo[]> {
  const plans = await getJson<PlanInfo[]>(fetchFn, '/api/me/plans');
  if (plans.length === 0) throw new Error('Your account has no plans. Try reloading the page.');
  return plans;
}

// With `copyFrom`, the new plan starts with that plan's saved courses.
export async function createPlan(
  details: { name: string; programId?: number | null; copyFrom?: number },
  fetchFn: Fetch = fetch,
): Promise<PlanInfo> {
  return readJson<PlanInfo>(await sendJson(fetchFn, 'POST', '/api/me/plans', details));
}

// Renames a plan or changes its emphasis (null for none). Fields left out don't change.
export async function updatePlan(
  planId: number,
  changes: { name?: string; programId?: number | null },
  fetchFn: Fetch = fetch,
): Promise<PlanInfo> {
  return readJson<PlanInfo>(await sendJson(fetchFn, 'PATCH', `/api/me/plans/${planId}`, changes));
}

export async function deletePlan(planId: number, fetchFn: Fetch = fetch): Promise<void> {
  const response = await request(fetchFn, `/api/me/plans/${planId}`, { method: 'DELETE' });
  if (!response.ok) await readJson(response);
}

// One of the student's plans. `offered` is the course list from fetchCourses, and
// `requirements` the list from fetchRequirements, to drop credit links the server would
// no longer accept (see DegreePlan.fromRows).
export async function fetchPlan(
  planId: number,
  offered: readonly Course[],
  fetchFn: Fetch = fetch,
  requirements?: readonly DegreeRequirement[],
): Promise<LoadedPlan> {
  const saved = await getJson<PlanJson>(fetchFn, `/api/me/plans/${planId}`);
  const credits = (saved.credits ?? []).map(creditFromJson);
  return { plan: DegreePlan.fromRows(saved.courses.map(rowFromJson), offered, credits, requirements), lastSaved: saved.lastSaved };
}

// Turns on a plan's read-only link, or returns the one it already has.
export async function sharePlan(planId: number, fetchFn: Fetch = fetch): Promise<string> {
  const response = await request(fetchFn, `/api/me/plans/${planId}/share`, { method: 'POST' });
  return (await readJson<{ shareToken: string }>(response)).shareToken;
}

// Turns a plan's link off, so the old link stops working.
export async function stopSharing(planId: number, fetchFn: Fetch = fetch): Promise<void> {
  const response = await request(fetchFn, `/api/me/plans/${planId}/share`, { method: 'DELETE' });
  if (!response.ok) await readJson(response);
}

// A plan someone shared, read-only. Needs no login.
export interface SharedPlan {
  plan: DegreePlan;
  name: string;
  programId: number | null;
  startYear: number;
  lastSaved: string | null;
}

interface SharedPlanJson {
  name: string;
  programId: number | null;
  startYear: number;
  lastSaved: string | null;
  courses: CourseRowJson[];
  credits?: CreditJson[];
}

export async function fetchSharedPlan(
  shareToken: string,
  offered: readonly Course[],
  fetchFn: Fetch = fetch,
): Promise<SharedPlan> {
  const shared = await getJson<SharedPlanJson>(fetchFn, `/api/shared/${encodeURIComponent(shareToken)}`);
  return {
    plan: DegreePlan.fromRows(shared.courses.map(rowFromJson), offered, (shared.credits ?? []).map(creditFromJson)),
    name: shared.name,
    programId: shared.programId,
    startYear: shared.startYear,
    lastSaved: shared.lastSaved,
  };
}

// Replaces everything saved in one of the student's plans.
export async function savePlan(planId: number, plan: DegreePlan, fetchFn: Fetch = fetch): Promise<string> {
  const response = await sendJson(fetchFn, 'PUT', `/api/me/plans/${planId}`, {
    courses: plan.toRows().map(rowToJson),
    credits: plan.credits,
  });
  const saved = await readJson<{ planId: number; lastSaved: string }>(response);
  return saved.lastSaved;
}

// fetch rejects with the browser's own wording ("Failed to fetch", "Load failed") when the
// server can't be reached, so the student sees one clear message instead.
async function request(fetchFn: Fetch, url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetchFn(url, init);
  } catch {
    throw new ApiError("The server can't be reached. Check your connection and try again.", 0);
  }
}

async function getJson<T>(fetchFn: Fetch, url: string): Promise<T> {
  return readJson<T>(await request(fetchFn, url));
}

function sendJson(fetchFn: Fetch, method: string, url: string, body: unknown): Promise<Response> {
  return request(fetchFn, url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw new ApiError((await errorMessage(response)) ?? fallbackMessage(response.status), response.status);
  }
  // A success that isn't JSON (say, a proxy's HTML page) would otherwise show a SyntaxError.
  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError("The server sent a reply the app couldn't read. Try again.", response.status);
  }
}

// A 5xx with no message usually means the dev proxy couldn't reach the backend.
function fallbackMessage(status: number): string {
  return status >= 500 ? `The server can't be reached (${status})` : `The server returned ${status}`;
}

// The backend sends { "error": "..." } with a readable message.
async function errorMessage(response: Response): Promise<string | undefined> {
  try {
    const body = (await response.json()) as { error?: unknown };
    return typeof body.error === 'string' ? body.error : undefined;
  } catch {
    return undefined;
  }
}
