// Keaan Mirchandani
// A fake backend for the app tests, so they run without the C++ server.
import { vi } from 'vitest';
import courseData from '@/data/courses.json';
import programData from '@/data/programs.json';
import requirementData from '@/data/requirements.json';

export interface SavedPlan {
  lastSaved: string;
  // A listed course by its code, or an unlisted one by its name (see API.md).
  courses: (({ code: string } | { name: string; units: number; requirementId: number | null }) & {
    quarter: number;
    status: string;
  })[];
  credits?: unknown[];
}

// The one account that exists, and its password.
export const ACCOUNT = { email: 'ana@scu.edu', startYear: 2025 };
export const PASSWORD = 'correct horse';

export interface FakePlan {
  planId: number;
  name: string;
  programId: number | null;
  lastSaved: string | null;
  courses: SavedPlan['courses'];
  credits: unknown[];
  shareToken?: string;
}

const SAVED_AT = '2026-11-02T20:00:00.000Z';
const CREATED_AT = '2026-11-12T18:00:00.000Z';
const MAX_PLANS = 20;

// A fake backend. `saved` is the plan it starts with, `saveError` makes PUT fail, and
// `saveDelayMs` makes each PUT take that long. It starts logged in as ACCOUNT unless
// `loggedIn` is false.
//
// Like the server, every student starts with a "Main plan". ACCOUNT's is plan 1, holding
// `saved` (empty and never saved without it), with `programId` as its emphasis (Software
// unless given; null is none). `extraPlans` adds more plans after it. Any other student's
// "Main plan" is empty, with no emphasis.
//
// It returns the PUT bodies, with extras: `mostAtOnce` is the most PUTs in flight at the
// same time, `posts` records each POST as { url, body }, `requests` records every request
// as "METHOD url", `plans()` is the logged-in student's plans now, and `endSession()` ends
// the session on the server, as if it expired. `logInAs(email)` and `setConfirmedThrough(n)`
// change the session as another tab would. `confirmedThrough` is the student's last
// confirmed quarter, and `confirmError` makes PATCH /api/me fail. Setting `meStillLoggedIn` makes /api/me keep
// answering as ACCOUNT after that, as when a session ends between two requests.
//
// Failures, each answered with a 400 and its message: `createError` (POST a plan),
// `updateError` (PATCH a plan: rename or emphasis), `deleteError` (DELETE a plan),
// `shareError` (turning a link on, or getting one that's on), `stopSharingError` (turning
// it off) and `logOutError`. `coursesFailures` makes that many GET /api/courses fail as if
// the server can't be reached. `saveFailures` makes that many PUTs fail (with
// `saveError`, or "The server returned 500"), then lets them through. `loadDelayMs` makes loading a plan's courses take that long.
// `requirements` replaces the degree's requirements, so a test can meet them all.
// `shared` starts "Main plan" with its link on. Like the server, a student can have at
// most 20 plans (copies included).
export function fakeBackend({
  saved,
  saveError,
  saveDelayMs = 0,
  saveFailures = 0,
  loadDelayMs = 0,
  requirements = requirementData,
  loggedIn = true,
  extraPlans = [],
  programId = 2,
  confirmedThrough = null,
  confirmError,
  createError,
  updateError,
  deleteError,
  shareError,
  stopSharingError,
  logOutError,
  coursesFailures = 0,
  shared: mainShared = false,
}: {
  createError?: string;
  updateError?: string;
  deleteError?: string;
  shareError?: string;
  stopSharingError?: string;
  logOutError?: string;
  coursesFailures?: number;
  shared?: boolean;
  programId?: number | null;
  confirmedThrough?: number | null;
  confirmError?: string;
  saved?: SavedPlan;
  saveError?: string;
  saveDelayMs?: number;
  saveFailures?: number;
  loadDelayMs?: number;
  requirements?: { description: string; program: string; courses: string[] }[];
  loggedIn?: boolean;
  extraPlans?: { name: string; courses?: SavedPlan['courses'] }[];
} = {}) {
  let me: typeof ACCOUNT | null = loggedIn ? ACCOUNT : null;
  let confirmed = confirmedThrough;
  let inFlight = 0;
  let nextPlanId = 1;
  const newPlan = (
    name: string,
    courses: SavedPlan['courses'] = [],
    lastSaved: string | null = CREATED_AT,
    emphasis: number | null = null,
  ): FakePlan => ({
    planId: nextPlanId++,
    name,
    programId: emphasis,
    lastSaved,
    courses,
    credits: [],
  });
  const plansByEmail = new Map<string, FakePlan[]>([
    [
      ACCOUNT.email,
      [
        {
          ...newPlan('Main plan', saved?.courses, saved?.lastSaved ?? null, programId),
          credits: saved?.credits ?? [],
          ...(mainShared ? { shareToken: 'token1'.padEnd(64, '0') } : {}),
        },
        ...extraPlans.map((p) => newPlan(p.name, p.courses, SAVED_AT)),
      ],
    ],
  ]);
  const myPlans = () => {
    if (!me) return [];
    if (!plansByEmail.has(me.email)) plansByEmail.set(me.email, [newPlan('Main plan')]);
    return plansByEmail.get(me.email) as FakePlan[];
  };
  const info = ({ courses: _courses, credits: _credits, shareToken, ...p }: FakePlan) => ({ ...p, shared: !!shareToken });
  const puts = Object.assign([] as unknown[], {
    mostAtOnce: 0,
    posts: [] as { url: string; body: unknown }[],
    requests: [] as string[],
    plans: () => myPlans(),
    endSession: () => {
      me = null;
    },
    // As if another tab logged in as someone else, or confirmed quarters.
    logInAs: (email: string) => {
      me = { email, startYear: ACCOUNT.startYear };
    },
    setConfirmedThrough: (quarter: number | null) => {
      confirmed = quarter;
    },
    meStillLoggedIn: false,
  });
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const loggedOut = () => json(401, { error: 'You need to log in' });
  let coursesFailed = 0;
  let savesFailed = 0;

  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (init?.method === 'POST') puts.posts.push({ url, body });
    puts.requests.push(`${init?.method ?? 'GET'} ${url}`);

    if (url === '/api/courses') {
      // A 502 with no message, like the dev proxy when the backend is down.
      if (coursesFailed < coursesFailures) {
        coursesFailed++;
        return new Response(null, { status: 502 });
      }
      return json(200, courseData);
    }
    if (url === '/api/requirements') {
      return json(
        200,
        requirements.map(({ program, ...r }, i) => ({
          requirementId: i + 1,
          count: r.courses.length,
          units: null,
          programId: programData.findIndex((p) => p.name === program) + 1,
          programKind: programData.find((p) => p.name === program)?.kind,
          ...r,
        })),
      );
    }
    if (url === '/api/programs') {
      return json(200, programData.map((p, i) => ({ programId: i + 1, ...p })));
    }
    if (url === '/api/me') {
      if (puts.meStillLoggedIn) return json(200, { ...ACCOUNT, confirmedThrough: confirmed });
      if (!me) return loggedOut();
      if (init?.method === 'PATCH') {
        // Like the server: copies the confirmed quarters into the other plans. The server
        // also checks dates and the retake rule; these tests don't need that.
        if (confirmError) return json(400, { error: confirmError });
        // null unlocks every confirmed quarter and copies nothing.
        if (body.confirmedThrough === null) {
          confirmed = null;
          return json(200, { ...ACCOUNT, confirmedThrough: null });
        }
        const from = myPlans().find((p) => p.planId === body.planId);
        if (!from) return json(404, { error: 'Plan not found' });
        if (from.courses.some((c) => c.quarter <= body.confirmedThrough && c.status === 'planned')) {
          return json(400, { error: 'A confirmed quarter has a planned course' });
        }
        for (const other of myPlans()) {
          if (other === from) continue;
          other.courses = [
            ...from.courses.filter((c) => c.quarter <= body.confirmedThrough),
            ...other.courses.filter((c) => c.quarter > body.confirmedThrough),
          ];
        }
        confirmed = body.confirmedThrough;
      }
      return json(200, { ...me, confirmedThrough: confirmed });
    }
    if (url === '/api/login') {
      if (body.email !== ACCOUNT.email || body.password !== PASSWORD) return json(401, { error: 'Wrong email or password' });
      me = ACCOUNT;
      return json(200, me);
    }
    if (url === '/api/signup') {
      if (body.email === ACCOUNT.email) return json(409, { error: 'An account with that email already exists' });
      if (body.password.length < 8) return json(400, { error: 'Password must be at least 8 characters' });
      me = { email: body.email, startYear: body.startYear };
      return json(201, me);
    }
    if (url === '/api/logout') {
      if (logOutError) return json(400, { error: logOutError });
      me = null;
      return new Response(null, { status: 204 });
    }
    if (url.startsWith('/api/shared/')) {
      // Needs no login. Only ACCOUNT's plans can be shared in these tests.
      const token = decodeURIComponent(url.slice('/api/shared/'.length));
      const plan = (plansByEmail.get(ACCOUNT.email) ?? []).find((p) => p.shareToken && p.shareToken === token);
      if (!plan) return json(404, { error: 'This link was turned off or never existed' });
      const { name, programId, lastSaved, courses, credits } = plan;
      return json(200, { name, programId, lastSaved, courses, credits, startYear: ACCOUNT.startYear });
    }
    if (!url.startsWith('/api/me/plans')) return json(404, { error: 'Not found' });
    if (!me) return loggedOut();
    const plans = myPlans();
    const badName = (name: unknown) =>
      typeof name !== 'string' || !name.trim() || [...name.trim()].length > 60 ? 'Plan names are 1 to 60 characters' : null;
    const isEmphasis = (id: unknown) => id === null || programData[Number(id) - 1]?.kind === 'emphasis';

    if (url === '/api/me/plans') {
      if (init?.method !== 'POST') return json(200, plans.map(info));
      if (createError) return json(400, { error: createError });
      const problem = badName(body.name);
      if (problem) return json(400, { error: problem });
      if (body.programId !== undefined && !isEmphasis(body.programId)) return json(400, { error: 'Not an emphasis' });
      const from = body.copyFrom === undefined ? undefined : plans.find((p) => p.planId === body.copyFrom);
      if (body.copyFrom !== undefined && !from) return json(404, { error: 'Plan not found' });
      if (plans.length >= MAX_PLANS) return json(400, { error: `You can have at most ${MAX_PLANS} plans` });
      const created = newPlan(body.name.trim(), from ? [...from.courses] : [], CREATED_AT, body.programId ?? null);
      if (from) created.credits = [...from.credits];
      plans.push(created);
      return json(201, info(created));
    }

    const shared = plans.find((p) => url === `/api/me/plans/${p.planId}/share`);
    if (shared && init?.method === 'POST') {
      if (shareError) return json(400, { error: shareError });
      shared.shareToken ??= `token${shared.planId}`.padEnd(64, '0');
      return json(200, { shareToken: shared.shareToken });
    }
    if (shared && init?.method === 'DELETE') {
      if (stopSharingError) return json(400, { error: stopSharingError });
      delete shared.shareToken;
      return new Response(null, { status: 204 });
    }
    const plan = plans.find((p) => url === `/api/me/plans/${p.planId}`);
    if (!plan) return json(404, { error: 'Plan not found' });
    if (init?.method === 'PATCH') {
      if (updateError) return json(400, { error: updateError });
      if (body.name !== undefined) {
        const problem = badName(body.name);
        if (problem) return json(400, { error: problem });
        plan.name = body.name.trim();
      }
      if (body.programId !== undefined) {
        if (!isEmphasis(body.programId)) return json(400, { error: 'Not an emphasis' });
        plan.programId = body.programId;
      }
      return json(200, info(plan));
    }
    if (init?.method === 'DELETE') {
      if (deleteError) return json(400, { error: deleteError });
      if (plans.length === 1) return json(400, { error: 'You need at least one plan' });
      // Like the server's AUTOINCREMENT, a deleted plan's id is never given out again.
      plans.splice(plans.indexOf(plan), 1);
      return new Response(null, { status: 204 });
    }
    if (init?.method === 'PUT') {
      puts.push(body);
      puts.mostAtOnce = Math.max(puts.mostAtOnce, ++inFlight);
      await new Promise((resolve) => setTimeout(resolve, saveDelayMs));
      inFlight--;
      if (saveError && savesFailed >= saveFailures) return json(400, { error: saveError });
      if (savesFailed < saveFailures) {
        savesFailed++;
        return json(400, { error: saveError ?? 'The server returned 500' });
      }
      plan.courses = body.courses;
      // Like the server, a PUT without credits keeps them.
      if (body.credits !== undefined) plan.credits = body.credits;
      plan.lastSaved = SAVED_AT;
      return json(200, { planId: plan.planId, lastSaved: SAVED_AT });
    }
    await new Promise((resolve) => setTimeout(resolve, loadDelayMs));
    return json(200, { planId: plan.planId, lastSaved: plan.lastSaved, courses: plan.courses, credits: plan.credits });
  });
  return puts;
}
