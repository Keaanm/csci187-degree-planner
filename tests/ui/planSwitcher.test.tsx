// Keaan Mirchandani
// Tests switching between several plans, and making, copying, renaming and deleting them.
// @vitest-environment jsdom
import { act, Suspense } from 'react';
import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlansProvider from '@/state/PlansProvider';
import PlanSwitcher from '@/components/plans/PlanSwitcher';
import SaveStatus from '@/components/plan/SaveStatus';
import { usePlan } from '@/state/PlanContext';
import { createQueryClient } from '@/api/queries';
import { ACCOUNT, fakeBackend } from '../helpers/fakeBackend';
import { currentPlan, openPlan, planAction, planButton, planMenuItem, planNames } from '../helpers/menus';

const DELAY = 100;
const CSCI_10 = { code: 'CSCI 10', quarter: 0, status: 'completed' };
const MATH_11 = { code: 'MATH 11', quarter: 0, status: 'planned' };

// The open plan's courses, and a button that edits it.
function PlanProbe() {
  const { plan, changePlan } = usePlan();
  return (
    <>
      <button onClick={() => changePlan(plan.addCourse(1, 'CSCI 60'))}>Add CSCI 60</button>
      <output>{plan.toRows().map((r) => r.code).join(', ') || 'no courses'}</output>
    </>
  );
}

// Counts how many times the page fell back to "Loading…".
let loadingShown = 0;
function Loading() {
  loadingShown++;
  return <p>Loading…</p>;
}

function renderSwitcher() {
  const client = createQueryClient({ retry: 0 });  // the app's, so a 404 reloads the plan list
  render(
    <QueryClientProvider client={client}>
      <Suspense fallback={<Loading />}>
        <PlansProvider student={ACCOUNT} autosaveDelay={DELAY}>
          <PlanSwitcher />
          <SaveStatus />
          <PlanProbe />
        </PlansProvider>
      </Suspense>
    </QueryClientProvider>,
  );
}

const courses = (text: string, options?: { timeout: number }) => screen.findByText(text, { selector: 'output' }, options);
const dialog = () => screen.findByRole('dialog');
const click = (name: string, within_?: HTMLElement) =>
  fireEvent.click((within_ ? within(within_) : screen).getByRole('button', { name }));

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('switching plans', () => {
  it('opens the oldest plan first and lists every plan', async () => {
    fakeBackend({ saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [CSCI_10] }, extraPlans: [{ name: 'Abroad' }] });
    renderSwitcher();
    expect(await planNames()).toEqual(['Main plan', 'Abroad']);
    expect((await currentPlan())).toBe('Main plan');
    expect(await courses('CSCI 10')).toBeTruthy();
  });

  it('says "Opening…" while the other plan loads, keeping this one on screen', async () => {
    fakeBackend({
      saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [CSCI_10] },
      extraPlans: [{ name: 'Abroad', courses: [MATH_11] }],
      loadDelayMs: 300,
    });
    renderSwitcher();
    await courses('CSCI 10', { timeout: 3000 });
    await openPlan('Abroad');
    expect(await screen.findByText('Opening…')).toBeTruthy();
    expect(screen.getByText('CSCI 10', { selector: 'output' })).toBeTruthy();
    expect(((await planButton()) as HTMLButtonElement).disabled).toBe(true);
    expect(await courses('MATH 11', { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByText('Opening…')).toBeNull();
  });

  it("opens another plan's courses", async () => {
    fakeBackend({ saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [CSCI_10] }, extraPlans: [{ name: 'Abroad', courses: [MATH_11] }] });
    renderSwitcher();
    await courses('CSCI 10');
    await openPlan('Abroad');
    expect(await courses('MATH 11')).toBeTruthy();
  });

  it('saves edits to the plan they were made in', async () => {
    const backend = fakeBackend({ extraPlans: [{ name: 'Abroad' }] });
    renderSwitcher();
    await courses('no courses');
    await openPlan('Abroad');
    await waitFor(async () => expect((await currentPlan())).toBe('Abroad'));
    click('Add CSCI 60');
    await screen.findByText(/^Saved /, {}, { timeout: 2000 });
    expect(backend.requests).toContain('PUT /api/me/plans/2');
    expect(backend.plans()[0].courses).toEqual([]);
    expect(backend.plans()[1].courses).toEqual([{ code: 'CSCI 60', quarter: 1, status: 'planned' }]);
  });

  it('waits for unsaved changes to save before opening another plan', async () => {
    const backend = fakeBackend({ extraPlans: [{ name: 'Abroad', courses: [MATH_11] }] });
    renderSwitcher();
    await courses('no courses');
    click('Add CSCI 60');
    await openPlan('Abroad');
    expect(await screen.findByText('Your changes are still saving')).toBeTruthy();
    expect(await courses('MATH 11')).toBeTruthy();
    expect(backend.plans()[0].courses).toEqual([{ code: 'CSCI 60', quarter: 1, status: 'planned' }]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it("can stay on a plan whose changes couldn't be saved", async () => {
    fakeBackend({ saveError: 'The server is down', extraPlans: [{ name: 'Abroad', courses: [MATH_11] }] });
    renderSwitcher();
    await courses('no courses');
    click('Add CSCI 60');
    await screen.findByText(/Couldn't save/, {}, { timeout: 2000 });
    await openPlan('Abroad');
    click('Stay on this plan', await dialog());
    expect(await courses('CSCI 60')).toBeTruthy();
    expect((await currentPlan())).toBe('Main plan');
  });

  it('remembers the open plan for next time', async () => {
    fakeBackend({ extraPlans: [{ name: 'Abroad', courses: [MATH_11] }] });
    renderSwitcher();
    await openPlan('Abroad');
    await courses('MATH 11');
    cleanup();
    renderSwitcher();
    expect(await courses('MATH 11')).toBeTruthy();
  });
});

describe('making plans', () => {
  it('makes an empty plan and opens it', async () => {
    const backend = fakeBackend({ saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [CSCI_10] } });
    renderSwitcher();
    await courses('CSCI 10');
    await planAction('New plan…');
    fireEvent.change(within(await dialog()).getByLabelText('Name'), { target: { value: '  What if I study abroad ' } });
    click('Make plan', await dialog());
    expect(await courses('no courses')).toBeTruthy();
    expect(await planNames()).toEqual(['Main plan', 'What if I study abroad']);
    expect((await currentPlan())).toBe('What if I study abroad');
    expect(backend.posts.at(-1)).toEqual({ url: '/api/me/plans', body: { name: 'What if I study abroad', programId: 2 } });
  });

  it('copies the open plan', async () => {
    const backend = fakeBackend({ saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [CSCI_10] } });
    renderSwitcher();
    await courses('CSCI 10');
    await planAction('New plan…');
    const form = await dialog();
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Copy' } });
    fireEvent.click(within(form).getByLabelText('A copy of “Main plan”'));
    click('Make plan', form);
    await waitFor(async () => expect((await currentPlan())).toBe('Copy'));
    expect(await courses('CSCI 10')).toBeTruthy();
    expect(backend.posts.at(-1)).toEqual({ url: '/api/me/plans', body: { name: 'Copy', programId: 2, copyFrom: 1 } });
  });

  it('waits for unsaved changes to save, then copies the plan with them', async () => {
    const backend = fakeBackend({ saveDelayMs: 200 });
    renderSwitcher();
    await courses('no courses');
    click('Add CSCI 60');
    await planAction('New plan…');
    const form = await dialog();
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Copy' } });
    fireEvent.click(within(form).getByLabelText('A copy of “Main plan”'));
    click('Make plan', form);
    expect(await screen.findByText('Saving your changes first…')).toBeTruthy();
    await waitFor(async () => expect((await currentPlan())).toBe('Copy'), { timeout: 3000 });
    expect(await courses('CSCI 60')).toBeTruthy();
    expect(backend.plans()[1].courses).toEqual([{ code: 'CSCI 60', quarter: 1, status: 'planned' }]);
  });

  it("copies the last saved version when the changes couldn't be saved, and says so", async () => {
    const backend = fakeBackend({ saveError: 'The server is down', saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [CSCI_10] } });
    renderSwitcher();
    await courses('CSCI 10');
    click('Add CSCI 60');
    await screen.findByText(/Couldn't save/, {}, { timeout: 2000 });
    await planAction('New plan…');
    const form = await dialog();
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Copy' } });
    fireEvent.click(within(form).getByLabelText('A copy of “Main plan”'));
    expect(within(form).getByText(/the copy will have the last saved version/)).toBeTruthy();
    click('Make plan', form);
    await waitFor(() => expect(backend.plans()).toHaveLength(2));
    expect(backend.plans()[1].courses).toEqual([CSCI_10]);
  });

  it("says why a plan couldn't be made, and keeps the dialog open", async () => {
    const backend = fakeBackend({ createError: 'The server returned 500' });
    renderSwitcher();
    await planButton();
    await planAction('New plan…');
    fireEvent.change(within(await dialog()).getByLabelText('Name'), { target: { value: 'Abroad' } });
    click('Make plan', await dialog());
    expect(await within(await dialog()).findByText("Couldn't make the plan: The server returned 500")).toBeTruthy();
    expect(backend.plans()).toHaveLength(1);
  });

  it('says when the student already has 20 plans', async () => {
    const extraPlans = Array.from({ length: 19 }, (_, i) => ({ name: `Plan ${i + 2}` }));
    const backend = fakeBackend({ extraPlans });
    renderSwitcher();
    await planButton();
    await planAction('New plan…');
    fireEvent.change(within(await dialog()).getByLabelText('Name'), { target: { value: 'One too many' } });
    click('Make plan', await dialog());
    expect(await within(await dialog()).findByText("Couldn't make the plan: You can have at most 20 plans")).toBeTruthy();
    expect(backend.plans()).toHaveLength(20);
  });

  it('needs a name', async () => {
    const backend = fakeBackend();
    renderSwitcher();
    await planButton();
    await planAction('New plan…');
    // Clicking a button focuses it, as in a browser.
    within(await dialog()).getByRole('button', { name: 'Make plan' }).focus();
    click('Make plan', await dialog());
    expect(await screen.findByText('Give the plan a name')).toBeTruthy();
    expect(backend.posts).toEqual([]);
    await waitFor(async () => expect(document.activeElement).toBe(within(await dialog()).getByLabelText('Name')));
  });
});

describe('a new plan made after deleting one (#22)', () => {
  // The server never reuses a deleted plan's id, so a new plan can't pick up its cached courses.
  const makeAndOpen = async (name: string, copy = false) => {
    await planAction('New plan…');
    const form = await dialog();
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: name } });
    if (copy) fireEvent.click(within(form).getByLabelText('A copy of “Main plan”'));
    click('Make plan', form);
    await waitFor(async () => expect((await currentPlan())).toBe(name));
  };
  const deleteOpenPlan = async () => {
    await planAction('Delete…');
    click('Delete plan', await dialog());
    await waitFor(async () => expect((await currentPlan())).toBe('Main plan'));
  };

  it("starts empty instead of showing the deleted plan's courses", async () => {
    const backend = fakeBackend({ saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [CSCI_10] } });
    renderSwitcher();
    await courses('CSCI 10');
    await makeAndOpen('Abroad');
    click('Add CSCI 60');
    await screen.findByText(/^Saved /, {}, { timeout: 2000 });
    await deleteOpenPlan();
    await makeAndOpen('Fresh');
    expect(backend.plans()[1].planId).toBe(3);  // not the deleted plan's id
    expect(await courses('no courses')).toBeTruthy();
  });

  it("copies the open plan, not the deleted plan, and doesn't save the deleted plan's courses over it", async () => {
    const backend = fakeBackend({ saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [CSCI_10] } });
    renderSwitcher();
    await courses('CSCI 10');
    await makeAndOpen('Abroad');
    click('Add CSCI 60');
    await screen.findByText(/^Saved /, {}, { timeout: 2000 });
    await deleteOpenPlan();
    await makeAndOpen('Copy', true);
    expect(await courses('CSCI 10')).toBeTruthy();
    click('Add CSCI 60');
    await screen.findByText(/^Saved /, {}, { timeout: 2000 });
    expect(backend.plans()[1].courses).toEqual([CSCI_10, { code: 'CSCI 60', quarter: 1, status: 'planned' }]);
  });
});

describe('plans changed in another tab', () => {
  it('shows plans made and deleted in another tab when the window comes back into focus', async () => {
    const backend = fakeBackend({ extraPlans: [{ name: 'Abroad' }] });
    renderSwitcher();
    expect(await planNames()).toEqual(['Main plan', 'Abroad']);
    backend.plans().splice(1, 1, { planId: 9, name: 'Made elsewhere', programId: null, lastSaved: null, courses: [], credits: [] });
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(async () => expect(await planNames()).toEqual(['Main plan', 'Made elsewhere']));
    focusManager.setFocused(undefined);
  });

  it('opens the oldest plan when the open one was deleted in another tab, instead of failing every save', async () => {
    const backend = fakeBackend({ saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [CSCI_10] }, extraPlans: [{ name: 'Abroad', courses: [MATH_11] }] });
    renderSwitcher();
    await openPlan('Abroad');
    await courses('MATH 11');
    backend.plans().splice(1, 1);  // deleted in another tab
    click('Add CSCI 60');
    expect(await courses('CSCI 10')).toBeTruthy();
    expect(await planNames()).toEqual(['Main plan']);
    expect(backend.plans()[0].courses).toEqual([CSCI_10]);
  });
});

describe('plan names', () => {
  it('counts an emoji as one character, like the server', async () => {
    const backend = fakeBackend();
    renderSwitcher();
    await planButton();
    await planAction('Rename…');
    const name = within(await dialog()).getByLabelText('Name');
    fireEvent.change(name, { target: { value: '🎓'.repeat(61) } });
    click('Rename', await dialog());
    expect(await screen.findByText('Use at most 60 characters')).toBeTruthy();
    fireEvent.change(name, { target: { value: 'Study\tabroad' } });
    click('Rename', await dialog());
    expect(await screen.findByText('Remove the tab or line break from the name')).toBeTruthy();
    fireEvent.change(name, { target: { value: '🎓'.repeat(60) } });
    click('Rename', await dialog());
    await waitFor(() => expect(backend.plans()[0].name).toBe('🎓'.repeat(60)));
  });
});

describe('renaming and deleting plans', () => {
  it('renames the open plan', async () => {
    const backend = fakeBackend();
    renderSwitcher();
    await planButton();
    await planAction('Rename…');
    fireEvent.change(within(await dialog()).getByLabelText('Name'), { target: { value: 'Plan A' } });
    click('Rename', await dialog());
    await waitFor(async () => expect(await planNames()).toEqual(['Plan A']));
    expect(backend.plans()[0].name).toBe('Plan A');
  });

  it('checks the new name before renaming', async () => {
    const backend = fakeBackend();
    renderSwitcher();
    await planButton();
    await planAction('Rename…');
    const name = within(await dialog()).getByLabelText('Name');
    fireEvent.change(name, { target: { value: '   ' } });
    click('Rename', await dialog());
    expect(await within(await dialog()).findByText('Give the plan a name')).toBeTruthy();
    fireEvent.change(name, { target: { value: 'x'.repeat(61) } });
    expect(within(await dialog()).getByText('Use at most 60 characters')).toBeTruthy();
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(backend.requests.filter((r) => r.startsWith('PATCH'))).toEqual([]);
  });

  it("says why a plan couldn't be renamed, and keeps the dialog open", async () => {
    const backend = fakeBackend({ updateError: 'The server returned 500' });
    renderSwitcher();
    await planButton();
    await planAction('Rename…');
    fireEvent.change(within(await dialog()).getByLabelText('Name'), { target: { value: 'Plan A' } });
    click('Rename', await dialog());
    expect(await within(await dialog()).findByText("Couldn't rename the plan: The server returned 500")).toBeTruthy();
    expect(backend.plans()[0].name).toBe('Main plan');
  });

  it("says why a plan couldn't be deleted, and keeps it", async () => {
    const backend = fakeBackend({ extraPlans: [{ name: 'Abroad' }], deleteError: 'The server returned 500' });
    renderSwitcher();
    await planButton();
    await planAction('Delete…');
    click('Delete plan', await dialog());
    expect(await within(await dialog()).findByText("Couldn't delete the plan: The server returned 500")).toBeTruthy();
    expect(backend.plans()).toHaveLength(2);
  });

  it("can't delete the only plan", async () => {
    fakeBackend();
    renderSwitcher();
    const remove = await planMenuItem('Delete…');
    expect(remove.getAttribute('aria-disabled')).toBe('true');
    expect(remove.textContent).toContain('Your only plan');
  });

  it('asks before deleting, then opens the oldest plan left', async () => {
    const backend = fakeBackend({ saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [CSCI_10] }, extraPlans: [{ name: 'Abroad', courses: [MATH_11] }] });
    localStorage.setItem(`degreePlanner.openPlan.${ACCOUNT.email}`, '2');  // Main plan is never loaded
    renderSwitcher();
    await courses('MATH 11');
    await planAction('Delete…');
    const confirm = await dialog();
    expect(within(confirm).getByText('Delete “Abroad”?')).toBeTruthy();
    click('Keep it', confirm);
    expect(backend.plans()).toHaveLength(2);
    await planAction('Delete…');
    loadingShown = 0;
    click('Delete plan', await dialog());
    expect(await courses('CSCI 10')).toBeTruthy();
    expect(loadingShown).toBe(0);  // straight from one plan to the other
    expect(await planNames()).toEqual(['Main plan']);
    expect(backend.plans().map((p) => p.name)).toEqual(['Main plan']);
  });
});
