// Keaan Mirchandani
// Tests the API client with a fake fetch, so no backend is needed.
import { describe, expect, it } from 'vitest';
import {
  ApiError,
  confirmQuarters,
  createPlan,
  deletePlan,
  fetchCourses,
  fetchMe,
  fetchPlan,
  fetchPlans,
  fetchRequirements,
  fetchSharedPlan,
  logIn,
  logOut,
  updatePlan,
  savePlan,
  sharePlan,
  signUp,
  unlockQuarters,
  stopSharing,
} from '@/api/client';
import { Course } from '@/domain/Course';
import { DegreePlan } from '@/domain/DegreePlan';
import { DegreeRequirement } from '@/domain/DegreeRequirement';
import { catalog } from '../helpers/catalog';

interface Call {
  url: string;
  init?: RequestInit;
}

function fakeFetch(status: number, body: unknown = null) {
  const calls: Call[] = [];
  const fetchFn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    // A 204 can't have a body.
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  }) as typeof fetch;
  return { fetchFn, calls };
}

describe('API client', () => {
  it('loads courses with their prerequisite groups', async () => {
    const { fetchFn, calls } = fakeFetch(200, [
      { code: 'CSCI 61', title: 'Data Structures', description: 'Lists and trees.', units: 4, prerequisites: [['CSCI 60']] },
    ]);
    const [course] = await fetchCourses(fetchFn);
    expect(calls[0].url).toBe('/api/courses');
    expect(course.code).toBe('CSCI 61');
    expect(course.units).toBe(4);
    expect(course.prerequisites).toEqual([['CSCI 60']]);
  });

  it('loads requirements with their count', async () => {
    const { fetchFn } = fakeFetch(200, [
      { requirementId: 7, description: 'Electives', count: 2, programId: 2, units: null, courses: ['CSCI 168', 'CSCI 180', 'CSCI 183'] },
    ]);
    const [requirement] = await fetchRequirements(fetchFn);
    expect(requirement.description).toBe('Electives');
    expect(requirement.count).toBe(2);
    expect(requirement.stillNeeded(['CSCI 168', 'CSCI 180'])).toBe(0);
  });

  it("keeps each requirement's program, so a plan can check its own emphasis", async () => {
    const { fetchFn } = fakeFetch(200, [
      { requirementId: 1, description: 'Major', count: 1, programId: 1, programKind: 'major', units: null, courses: ['CSCI 10'] },
      { requirementId: 8, description: 'Security', count: 1, programId: 5, programKind: 'emphasis', units: null, courses: ['CSCI 181'] },
      { requirementId: 14, description: 'Core: Ethics', count: 1, programId: 6, programKind: 'core', units: null, courses: [] },
    ]);
    const requirements = await fetchRequirements(fetchFn);
    expect(requirements.map((r) => [r.description, r.programId])).toEqual([
      ['Major', 1],
      ['Security', 5],
      ['Core: Ethics', 6],
    ]);
  });

  it('loads a saved plan with its completed courses and last-saved time', async () => {
    const { fetchFn, calls } = fakeFetch(200, {
      planId: 1,
      lastSaved: '2026-10-30T20:00:00.000Z',
      courses: [
        { code: 'CSCI 10', quarter: 0, status: 'completed' },
        { code: 'CSCI 60', quarter: 1, status: 'planned' },
      ],
    });
    const { plan, lastSaved } = await fetchPlan(3, catalog, fetchFn);
    expect(calls[0].url).toBe('/api/me/plans/3');
    expect(plan.coursesIn(1).map((c) => c.code)).toEqual(['CSCI 60']);
    expect(plan.isCompleted('CSCI 10')).toBe(true);
    expect(plan.isCompleted('CSCI 60')).toBe(false);
    expect(lastSaved).toBe('2026-10-30T20:00:00.000Z');
  });

  it('loads an empty plan that has never been saved', async () => {
    const { fetchFn } = fakeFetch(200, { planId: 3, lastSaved: null, courses: [] });
    const { plan, lastSaved } = await fetchPlan(3, catalog, fetchFn);
    expect(plan.totalUnits()).toBe(0);
    expect(lastSaved).toBeNull();
  });

  it('skips saved courses that the server no longer offers', async () => {
    const offered = [new Course({ code: 'CSCI 10', title: 'Introduction to Computer Science', description: '', units: 5 })];
    const { fetchFn } = fakeFetch(200, {
      planId: 1,
      lastSaved: '2026-10-30T20:00:00.000Z',
      courses: [
        { code: 'CSCI 10', quarter: 0, status: 'planned' },
        { code: 'CSCI 60', quarter: 1, status: 'planned' },
      ],
    });
    const { plan } = await fetchPlan(1, offered, fetchFn);
    expect(plan.hasCourse('CSCI 10')).toBe(true);
    expect(plan.hasCourse('CSCI 60')).toBe(false);
  });

  it('only lets the loaded plan add courses the server offers', async () => {
    const offered = [new Course({ code: 'CSCI 10', title: 'Introduction to Computer Science', description: '', units: 5 })];
    const { plan } = await fetchPlan(1, offered, fakeFetch(200, { planId: 1, lastSaved: null, courses: [] }).fetchFn);
    expect(plan.addCourse(0, 'CSCI 10').hasCourse('CSCI 10')).toBe(true);
    expect(() => plan.addCourse(0, 'CSCI 60')).toThrow('CSCI 60 is not an offered course');
  });

  it('loads and saves a course that is not in the course list by its name', async () => {
    const row = { name: 'PHIL 26: Ethics', units: 4, requirementId: 27, quarter: 4, status: 'planned' };
    const { plan } = await fetchPlan(1, catalog, fakeFetch(200, { planId: 1, lastSaved: null, courses: [row] }).fetchFn);
    expect(plan.unitsIn(4)).toBe(4);
    const { fetchFn, calls } = fakeFetch(200, { planId: 1, lastSaved: '2026-10-30T21:00:00.000Z' });
    await savePlan(1, plan.addCourse(4, 'CSCI 10'), fetchFn);
    expect(JSON.parse(calls[0].init?.body as string).courses).toEqual([
      row,
      { code: 'CSCI 10', quarter: 4, status: 'planned' },
    ]);
  });

  it('saves the whole plan, as rows and its other credit, with a PUT and returns the new last-saved time', async () => {
    const { fetchFn, calls } = fakeFetch(200, { planId: 1, lastSaved: '2026-10-30T21:00:00.000Z' });
    const plan = DegreePlan.empty(catalog).addCourse(0, 'CSCI 10').setStatus(0, 'CSCI 10', 'completed');
    const lastSaved = await savePlan(3, plan, fetchFn);
    expect(calls[0].url).toBe('/api/me/plans/3');
    expect(calls[0].init?.method).toBe('PUT');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      courses: [{ code: 'CSCI 10', quarter: 0, status: 'completed' }],
      credits: [],
    });
    expect(lastSaved).toBe('2026-10-30T21:00:00.000Z');
  });

  it('saves and loads the course a credit counts as', async () => {
    const apCalc = { kind: 'ap' as const, description: 'AP Calculus AB', units: 8, requirementId: null, courseCode: 'MATH 11' };
    const { fetchFn, calls } = fakeFetch(200, { planId: 1, lastSaved: '2026-10-30T21:00:00.000Z' });
    await savePlan(1, DegreePlan.empty(catalog).addCredit(apCalc), fetchFn);
    expect(JSON.parse(String(calls[0].init?.body)).credits).toEqual([apCalc]);
    const loaded = await fetchPlan(1, catalog, fakeFetch(200, { planId: 1, lastSaved: null, courses: [], credits: [apCalc] }).fetchFn);
    expect(loaded.plan.credits).toEqual([apCalc]);
  });

  it('loads a credit without a course or requirement, as an older server sends it, as null for both', async () => {
    const { fetchFn } = fakeFetch(200, {
      planId: 1,
      lastSaved: null,
      courses: [],
      credits: [{ kind: 'transfer', description: 'De Anza ENGL 1A', units: 5 }],
    });
    const { plan } = await fetchPlan(1, catalog, fetchFn);
    expect(plan.credits).toEqual([
      { kind: 'transfer', description: 'De Anza ENGL 1A', units: 5, requirementId: null, courseCode: null },
    ]);
  });

  it("drops a saved credit's link to a requirement that lists courses, given the requirements", async () => {
    const math = new DegreeRequirement({ description: 'Mathematics', courses: ['MATH 11'], count: 1, programId: 1, requirementId: 2 });
    const ethics = new DegreeRequirement({
      description: 'Core: Ethics',
      courses: [],
      count: 1,
      programId: 6,
      programKind: 'core',
      requirementId: 27,
    });
    const credit = (requirementId: number) => ({ kind: 'ap', description: 'Old', units: 4, requirementId });
    const { fetchFn } = fakeFetch(200, { planId: 1, lastSaved: null, courses: [], credits: [credit(2), credit(27)] });
    const { plan } = await fetchPlan(1, catalog, fetchFn, [math, ethics]);
    expect(plan.credits.map((c) => c.requirementId)).toEqual([null, 27]);
  });

  it("keeps a saved credit's link to a University Core requirement that lists classes", async () => {
    // William Tran-Nguyen: a Core area lists SCU classes now, and still takes transfer credit.
    const math = new DegreeRequirement({ description: 'Mathematics', courses: ['MATH 11'], count: 1, programId: 1, programKind: 'major', requirementId: 2 });
    const ethics = new DegreeRequirement({ description: 'Core: Ethics', courses: ['ENGR 19'], count: 1, programId: 6, programKind: 'core', requirementId: 27 });
    const credit = (requirementId: number) => ({ kind: 'transfer', description: 'Old', units: 4, requirementId });
    const { fetchFn } = fakeFetch(200, { planId: 1, lastSaved: null, courses: [], credits: [credit(2), credit(27)] });
    const { plan } = await fetchPlan(1, catalog, fetchFn, [math, ethics]);
    expect(plan.credits.map((c) => c.requirementId)).toEqual([null, 27]);
  });

  it("shows the server's error message when it sends one", async () => {
    const { fetchFn } = fakeFetch(400, { error: 'CSCI 999 is not an offered course' });
    await expect(savePlan(1, DegreePlan.empty(catalog), fetchFn)).rejects.toThrow('CSCI 999 is not an offered course');
  });

  it('throws when the server returns an error', async () => {
    await expect(fetchCourses(fakeFetch(500).fetchFn)).rejects.toThrow("The server can't be reached (500)");
    await expect(fetchPlan(1, catalog, fakeFetch(500).fetchFn)).rejects.toThrow("The server can't be reached (500)");
    await expect(savePlan(1, DegreePlan.empty(catalog), fakeFetch(400).fetchFn)).rejects.toThrow('The server returned 400');
  });

  it('gives errors their status, so a 401 can be told apart', async () => {
    const error = await savePlan(1, DegreePlan.empty(catalog), fakeFetch(401, { error: 'You need to log in' }).fetchFn).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(401);
    expect(error.message).toBe('You need to log in');
  });
});

describe('API client plans', () => {
  const main = { planId: 3, name: 'Main plan', programId: null, lastSaved: null, shared: false };

  it("lists the student's plans", async () => {
    const { fetchFn, calls } = fakeFetch(200, [main]);
    expect(await fetchPlans(fetchFn)).toEqual([main]);
    expect(calls.map((c) => c.url)).toEqual(['/api/me/plans']);
  });

  it('never shows an empty plan list, since the server always makes a "Main plan"', async () => {
    await expect(fetchPlans(fakeFetch(200, []).fetchFn)).rejects.toThrow('Your account has no plans');
  });

  it('makes a plan, optionally as a copy of another', async () => {
    const { fetchFn, calls } = fakeFetch(201, { ...main, planId: 4, name: 'Abroad' });
    expect((await createPlan({ name: 'Abroad', copyFrom: 3 }, fetchFn)).planId).toBe(4);
    expect(calls[0].init?.method).toBe('POST');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ name: 'Abroad', copyFrom: 3 });
  });

  it('renames a plan or changes its emphasis with a PATCH', async () => {
    const { fetchFn, calls } = fakeFetch(200, { ...main, name: 'Plan A' });
    expect((await updatePlan(3, { name: 'Plan A' }, fetchFn)).name).toBe('Plan A');
    expect(calls[0].url).toBe('/api/me/plans/3');
    expect(calls[0].init?.method).toBe('PATCH');
    expect(new Headers(calls[0].init?.headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ name: 'Plan A' });
    const emphasis = fakeFetch(200, { ...main, programId: 4 });
    expect((await updatePlan(3, { programId: 4 }, emphasis.fetchFn)).programId).toBe(4);
    expect(JSON.parse(String(emphasis.calls[0].init?.body))).toEqual({ programId: 4 });
  });

  it("deletes a plan, and shows the server's reason when it can't", async () => {
    const { fetchFn, calls } = fakeFetch(204);
    await deletePlan(3, fetchFn);
    expect(calls[0]).toMatchObject({ url: '/api/me/plans/3', init: { method: 'DELETE' } });
    await expect(deletePlan(3, fakeFetch(400, { error: 'You need at least one plan' }).fetchFn)).rejects.toThrow(
      'You need at least one plan',
    );
  });
});

describe('API client accounts', () => {
  it('loads the logged-in student', async () => {
    const { fetchFn, calls } = fakeFetch(200, { email: 'ana@scu.edu', startYear: 2025 });
    expect(await fetchMe(fetchFn)).toEqual({ email: 'ana@scu.edu', startYear: 2025 });
    expect(calls[0].url).toBe('/api/me');
  });

  it('returns null for /api/me when nobody is logged in', async () => {
    expect(await fetchMe(fakeFetch(401, { error: 'You need to log in' }).fetchFn)).toBeNull();
  });

  it('still throws for other /api/me errors', async () => {
    await expect(fetchMe(fakeFetch(500).fetchFn)).rejects.toThrow("The server can't be reached (500)");
  });

  it('signs up with a JSON POST of the email, password and start year', async () => {
    const { fetchFn, calls } = fakeFetch(201, { email: 'ana@scu.edu', startYear: 2025 });
    const student = await signUp({ email: 'ana@scu.edu', password: 'correct horse', startYear: 2025 }, fetchFn);
    expect(student).toEqual({ email: 'ana@scu.edu', startYear: 2025 });
    expect(calls[0].url).toBe('/api/signup');
    expect(calls[0].init?.method).toBe('POST');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ email: 'ana@scu.edu', password: 'correct horse', startYear: 2025 });
  });

  it("shows the server's message when signing up fails", async () => {
    const { fetchFn } = fakeFetch(409, { error: 'An account with that email already exists' });
    await expect(signUp({ email: 'ana@scu.edu', password: 'correct horse', startYear: 2025 }, fetchFn)).rejects.toThrow(
      'An account with that email already exists',
    );
  });

  it('logs in with a JSON POST and rejects a wrong password', async () => {
    const ok = fakeFetch(200, { email: 'ana@scu.edu', startYear: 2025 });
    expect(await logIn('ana@scu.edu', 'correct horse', ok.fetchFn)).toEqual({ email: 'ana@scu.edu', startYear: 2025 });
    expect(ok.calls[0].url).toBe('/api/login');
    expect(JSON.parse(String(ok.calls[0].init?.body))).toEqual({ email: 'ana@scu.edu', password: 'correct horse' });

    const wrong = fakeFetch(401, { error: 'Wrong email or password' });
    await expect(logIn('ana@scu.edu', 'nope', wrong.fetchFn)).rejects.toThrow('Wrong email or password');
  });

  it('logs out with a POST that has no body', async () => {
    const { fetchFn, calls } = fakeFetch(204);
    await logOut(fetchFn);
    expect(calls[0].url).toBe('/api/logout');
    expect(calls[0].init?.method).toBe('POST');
  });
});

// fetch rejects, instead of answering, when there's no connection or the server is down.
const offline = (async () => {
  throw new TypeError('Failed to fetch');
}) as typeof fetch;

describe("API client when the server can't be reached or sends something unreadable", () => {
  it("says the server can't be reached instead of the browser's message", async () => {
    const unreachable = "The server can't be reached. Check your connection and try again.";
    await expect(fetchCourses(offline)).rejects.toThrow(unreachable);
    await expect(fetchMe(offline)).rejects.toThrow(unreachable);
    await expect(savePlan(1, DegreePlan.empty(catalog), offline)).rejects.toThrow(unreachable);
    await expect(deletePlan(1, offline)).rejects.toThrow(unreachable);
    await expect(logOut(offline)).rejects.toThrow(unreachable);
    await expect(sharePlan(1, offline)).rejects.toThrow(unreachable);
    await expect(stopSharing(1, offline)).rejects.toThrow(unreachable);
    const error = await fetchCourses(offline).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    // No response came back, so there's no status, and it's never mistaken for a 401.
    expect(error.status).toBe(0);
  });

  it('says the reply was unreadable when a success has a body that isn\'t JSON', async () => {
    const html = (async () => new Response('<html>Proxy page</html>', { status: 200 })) as typeof fetch;
    const unreadable = "The server sent a reply the app couldn't read. Try again.";
    await expect(fetchCourses(html)).rejects.toThrow(unreadable);
    await expect(savePlan(1, DegreePlan.empty(catalog), html)).rejects.toThrow(unreadable);
    await expect(fetchMe(html)).rejects.toThrow(unreadable);
  });
});

describe('API client confirming quarters and sharing', () => {
  it('confirms quarters with a JSON PATCH to /api/me and returns the student', async () => {
    const { fetchFn, calls } = fakeFetch(200, { email: 'ana@scu.edu', startYear: 2025, confirmedThrough: 2 });
    expect((await confirmQuarters(2, 3, fetchFn)).confirmedThrough).toBe(2);
    expect(calls[0]).toMatchObject({ url: '/api/me', init: { method: 'PATCH' } });
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ confirmedThrough: 2, planId: 3 });
  });

  it("shows the server's reason when confirming fails", async () => {
    const rejected = fakeFetch(400, { error: 'A confirmed quarter has a planned course' });
    await expect(confirmQuarters(2, 3, rejected.fetchFn)).rejects.toThrow('A confirmed quarter has a planned course');
    const gone = await confirmQuarters(2, 3, fakeFetch(404, { error: 'Plan not found' }).fetchFn).catch((e) => e);
    expect(gone).toBeInstanceOf(ApiError);
    expect(gone.status).toBe(404);
  });

  it('unlocks every confirmed quarter with confirmedThrough null', async () => {
    const { fetchFn, calls } = fakeFetch(200, { email: 'ana@scu.edu', startYear: 2025, confirmedThrough: null });
    expect((await unlockQuarters(fetchFn)).confirmedThrough).toBeNull();
    expect(calls[0]).toMatchObject({ url: '/api/me', init: { method: 'PATCH' } });
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ confirmedThrough: null });
  });

  it("turns a plan's link on and returns its token, or shows why it can't", async () => {
    const { fetchFn, calls } = fakeFetch(200, { shareToken: 'abc' });
    expect(await sharePlan(3, fetchFn)).toBe('abc');
    expect(calls[0]).toMatchObject({ url: '/api/me/plans/3/share', init: { method: 'POST' } });
    await expect(sharePlan(3, fakeFetch(404, { error: 'Plan not found' }).fetchFn)).rejects.toThrow('Plan not found');
    await expect(sharePlan(3, fakeFetch(500).fetchFn)).rejects.toThrow("The server can't be reached (500)");
  });

  it("turns a plan's link off, or shows why it can't", async () => {
    const { fetchFn, calls } = fakeFetch(204);
    await stopSharing(3, fetchFn);
    expect(calls[0]).toMatchObject({ url: '/api/me/plans/3/share', init: { method: 'DELETE' } });
    await expect(stopSharing(3, fakeFetch(404, { error: 'Plan not found' }).fetchFn)).rejects.toThrow('Plan not found');
    const loggedOut = await stopSharing(3, fakeFetch(401, { error: 'You need to log in' }).fetchFn).catch((e) => e);
    expect(loggedOut.status).toBe(401);
  });

  it('loads a shared plan by its token, escaped in the URL', async () => {
    const { fetchFn, calls } = fakeFetch(200, {
      name: 'Main plan',
      programId: 2,
      startYear: 2025,
      lastSaved: null,
      courses: [{ code: 'CSCI 10', quarter: 0, status: 'completed' }],
    });
    const shared = await fetchSharedPlan('a/b', catalog, fetchFn);
    expect(calls[0].url).toBe('/api/shared/a%2Fb');
    expect(shared.plan.isCompleted('CSCI 10')).toBe(true);
    // A backend from before other credit leaves `credits` out.
    expect(shared.plan.credits).toEqual([]);
  });

  it('keeps the status of a shared link that was turned off, so the page can say so', async () => {
    const gone = await fetchSharedPlan('abc', catalog, fakeFetch(404, { error: 'This link was turned off' }).fetchFn).catch(
      (e) => e,
    );
    expect(gone).toBeInstanceOf(ApiError);
    expect(gone.status).toBe(404);
    expect(gone.message).toBe('This link was turned off');
    await expect(fetchSharedPlan('abc', catalog, offline)).rejects.toThrow("The server can't be reached");
  });
});
