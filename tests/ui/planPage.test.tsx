// Keaan Mirchandani
// Tests the plan page: the summary, the requirements panel, and marking and adding courses.
// @vitest-environment jsdom
import { Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PlansProvider from '@/state/PlansProvider';
import PlanPage from '@/pages/PlanPage';
import { ACCOUNT, fakeBackend } from '../helpers/fakeBackend';
import { setStatus } from '../helpers/menus';
import type { SavedPlan } from '../helpers/fakeBackend';

function renderPage(saved?: SavedPlan) {
  fakeBackend({ saved });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Suspense fallback={<p>Loading…</p>}>
          <PlansProvider student={ACCOUNT}>
            <PlanPage />
          </PlansProvider>
        </Suspense>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const requirement = (name: string) => screen.getByText(name).closest('li') as HTMLElement;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('plan page', () => {
  it('tells a new student where to start', async () => {
    renderPage();
    expect(await screen.findByText(/Start by adding the courses you've already taken/)).toBeTruthy();
    // Three steps, naming the buttons to use.
    expect(screen.getAllByRole('listitem').map((li) => li.textContent).filter((t) => /^(Pick|Add each|Set each)/.test(t ?? ''))).toHaveLength(3);
    expect(screen.getByText('0 of 27 requirements completed')).toBeTruthy();
  });

  it('marks a course completed and counts it in the summary and requirements', async () => {
    renderPage({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: [{ code: 'CHEM 11', quarter: 0, status: 'planned' }],
    });
    await screen.findByRole('button', { name: 'CHEM 11 status: Planned' });
    expect(within(requirement('Natural science (one course)')).getByText('Covered by your plan')).toBeTruthy();

    await setStatus('CHEM 11', 'Completed');
    expect(screen.getByRole('button', { name: 'CHEM 11 status: Completed' })).toBeTruthy();
    // CHEM 11 meets both the major's natural science and Core: Natural Science.
    expect(screen.getByText('2 of 27 requirements completed')).toBeTruthy();
    expect(screen.getByText(/5 units completed/)).toBeTruthy();
    expect(within(requirement('Natural science (one course)')).getByText('Completed')).toBeTruthy();
  });

  it('adds a missing course from the requirements panel to the chosen quarter', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add MATH 11 to the plan' }));
    fireEvent.click(screen.getByRole('button', { name: /^Year 2 Winter/ }));

    const year2 = screen.getByRole('region', { name: 'Year 2' });
    expect(within(year2).getByText('MATH 11')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add MATH 11 to the plan' })).toBeNull();
  });

  it('shows why a course could not be added and keeps the menu open', async () => {
    renderPage({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: ['CSCI 10', 'CSCI 60', 'MATH 11', 'MATH 12', 'CSCI 161'].map((code) => ({ code, quarter: 0, status: 'planned' })),
    });
    // Over SCU's usual 19 units is an overload: allowed, and the quarter says so.
    expect(await screen.findByText('23/19 units (overload)')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Add MATH 13 to the plan' }));
    fireEvent.click(screen.getByRole('button', { name: /^Year 1 Fall/ }));
    expect(screen.getByText("Year 1 Fall can't have more than 25 units")).toBeTruthy();
    expect(screen.getByText('Add MATH 13 to…')).toBeTruthy();
  });

  it('clears a quarter error once the plan changes', async () => {
    // The course search menu uses browser APIs that jsdom doesn't have.
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    Element.prototype.scrollIntoView = () => {};
    renderPage({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: ['CSCI 10', 'CSCI 60', 'MATH 11', 'MATH 12', 'CSCI 161'].map((code) => ({ code, quarter: 0, status: 'planned' })),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Add a course to Year 1 Fall' }));
    fireEvent.click(screen.getByRole('option', { name: /^MATH 13/ }));
    const error = "Year 1 Fall can't have more than 25 units";
    expect(screen.getByText(error)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Remove MATH 12 from Year 1 Fall' }));
    expect(screen.queryByText(error)).toBeNull();
  });

  it('removes a planned course straight away', async () => {
    renderPage({ lastSaved: '2026-11-01T18:00:00.000Z', courses: [{ code: 'CSCI 10', quarter: 0, status: 'planned' }] });
    fireEvent.click(await screen.findByRole('button', { name: 'Remove CSCI 10 from Year 1 Fall' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByRole('button', { name: /^CSCI 10 status/ })).toBeNull();
    // Focus moves to the quarter's "Add course" instead of the top of the page.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add a course to Year 1 Fall' })),
    );
  });

  it('undoes a removal until the plan changes again', async () => {
    renderPage({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: [
        { code: 'CSCI 10', quarter: 0, status: 'completed' },
        { code: 'MATH 11', quarter: 0, status: 'planned' },
      ],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Remove MATH 11 from Year 1 Fall' }));
    const fall = within(screen.getByRole('button', { name: 'Add a course to Year 1 Fall' }).closest('[data-slot=card]') as HTMLElement);
    expect(fall.getByRole('status').textContent).toBe('Removed MATH 11.');
    fireEvent.click(fall.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'MATH 11 status: Planned' })).toBeTruthy();
    // The Undo button goes, so focus moves to the quarter's "Add course".
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add a course to Year 1 Fall' })),
    );
    expect(fall.queryByRole('button', { name: 'Undo' })).toBeNull();

    // A completed course asks first, and can be undone too, result and all.
    fireEvent.click(screen.getByRole('button', { name: 'Remove CSCI 10 from Year 1 Fall' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove course' }));
    fireEvent.click(await fall.findByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'CSCI 10 status: Completed' })).toBeTruthy();

    // Once something else changes, the undo goes away.
    fireEvent.click(screen.getByRole('button', { name: 'Remove MATH 11 from Year 1 Fall' }));
    // Removing moves focus to the quarter's "Add course" just after, which would close a menu
    // opened before it, so wait for it first.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add a course to Year 1 Fall' })),
    );
    await setStatus('CSCI 10', 'Failed');
    expect(fall.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('moves a course to another quarter, keeping its status', async () => {
    renderPage({ lastSaved: '2026-11-01T18:00:00.000Z', courses: [{ code: 'CSCI 10', quarter: 0, status: 'completed' }] });
    fireEvent.click(await screen.findByRole('button', { name: 'Move CSCI 10 from Year 1 Fall' }));
    // Its own quarter isn't offered.
    expect(screen.queryByRole('button', { name: /^Year 1 Fall/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Year 2 Winter/ }));
    const winter = within(screen.getByRole('button', { name: 'Add a course to Year 2 Winter' }).closest('[data-slot=card]') as HTMLElement);
    expect(winter.getByRole('button', { name: 'CSCI 10 status: Completed' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove CSCI 10 from Year 1 Fall' })).toBeNull();
  });

  it.each(['completed', 'failed'])('asks before removing a %s course, since its result goes too', async (status) => {
    renderPage({ lastSaved: '2026-11-01T18:00:00.000Z', courses: [{ code: 'CSCI 10', quarter: 0, status }] });
    const remove = await screen.findByRole('button', { name: 'Remove CSCI 10 from Year 1 Fall' });
    fireEvent.click(remove);
    const ask = within(await screen.findByRole('alertdialog'));
    expect(ask.getByRole('heading', { name: 'Remove CSCI 10 from Year 1 Fall?' })).toBeTruthy();
    expect(ask.getByText(`It's marked ${status}. Removing it clears that too.`)).toBeTruthy();
    fireEvent.click(ask.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByRole('button', { name: /^CSCI 10 status/ })).toBeTruthy();

    fireEvent.click(remove);
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove course' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^CSCI 10 status/ })).toBeNull());
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add a course to Year 1 Fall' })),
    );
  });

  it('says when no course matches the search', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    Element.prototype.scrollIntoView = () => {};
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add a course to Year 1 Fall' }));
    fireEvent.change(screen.getByPlaceholderText('Search courses…'), { target: { value: 'zzz' } });
    expect(screen.getByText('No matching courses in our list.')).toBeTruthy();
    expect(within(screen.getByRole('listbox')).queryByRole('option')).toBeNull();
  });

  it('shows courses already in the plan greyed out, with where they are', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    Element.prototype.scrollIntoView = () => {};
    renderPage({ lastSaved: '2026-11-01T18:00:00.000Z', courses: [{ code: 'CSCI 10', quarter: 0, status: 'planned' }] });
    fireEvent.click(await screen.findByRole('button', { name: 'Add a course to Year 1 Winter' }));
    const inPlan = screen.getByRole('option', { name: /^CSCI 10/ });
    expect(inPlan.getAttribute('aria-disabled')).toBe('true');
    expect(within(inPlan).getByText('In Year 1 Fall')).toBeTruthy();
    expect(screen.getByRole('option', { name: /^CSCI 60/ }).getAttribute('aria-disabled')).toBe('false');
  });

  it('warns on a course placed before its prerequisites', async () => {
    renderPage({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: [
        { code: 'CSCI 60', quarter: 0, status: 'planned' },
        { code: 'CSCI 10', quarter: 0, status: 'planned' },
      ],
    });
    const course = (await screen.findByRole('button', { name: 'CSCI 60 status: Planned' })).closest('li') as HTMLElement;
    expect(within(course).getByText('Take CSCI 10 in an earlier quarter first')).toBeTruthy();
    // Not an alert: every warning would be read out as soon as the page loads.
    expect(within(course).queryByRole('alert')).toBeNull();
  });

  it('sums units completed, planned and still to go, out of the 175 to graduate', async () => {
    renderPage({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: [
        { code: 'CSCI 10', quarter: 0, status: 'completed' },
        { code: 'MATH 11', quarter: 0, status: 'planned' },
      ],
    });
    expect(await screen.findByText(/5 units completed/)).toBeTruthy();
    expect(screen.getByText(/4 planned/)).toBeTruthy();
    expect(screen.getByText('166 to go, of 175')).toBeTruthy();
  });

  it('links from the summary to the requirements, which are far down the page on a phone', async () => {
    renderPage();
    const link = await screen.findByRole('link', { name: 'Go to requirements' });
    const target = document.getElementById(link.getAttribute('href')!.slice(1));
    expect(target?.textContent).toMatch(/^Requirements/);
  });

  it('stretches the units bar to show every unit when a plan has more than 175', async () => {
    const transfer = (description: string) => ({ kind: 'transfer' as const, description, units: 60, requirementId: null });
    renderPage({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: [{ code: 'CSCI 10', quarter: 0, status: 'planned' }],
      credits: [transfer('Transfer A'), transfer('Transfer B'), transfer('Transfer C')],
    });
    const bar = await screen.findByRole('img', { name: '180 units completed and 5 planned, 10 more than the 175 needed' });
    // Both parts fit in the bar, so the planned units aren't cut off at the end.
    const [completed, planned] = Array.from(bar.children) as HTMLElement[];
    expect(parseFloat(completed.style.width) + parseFloat(planned.style.width)).toBeCloseTo(100);
    expect(screen.getByText('0 to go, of 175')).toBeTruthy();
    expect(screen.getByText('10 over 175')).toBeTruthy();
  });

  it('says when the plan finishes and what it still needs to graduate', async () => {
    renderPage();
    expect(await screen.findByText('No courses yet · 27 requirements and 175 units to go')).toBeTruthy();
    cleanup();
    renderPage({ lastSaved: '2026-11-01T18:00:00.000Z', courses: [{ code: 'CSCI 10', quarter: 5, status: 'planned' }] });
    // ACCOUNT started in Fall 2025. CSCI 10 also meets Core: Science, Technology & Society.
    expect(
      await screen.findByText('Finishes Spring 2027 (Year 2 Spring) · 26 requirements and 170 units to go'),
    ).toBeTruthy();
  });

  it('shows the save status on the plan page', async () => {
    renderPage();
    // Each quarter has a status region of its own too, for "Removed …".
    expect((await screen.findByRole('status', { name: 'Save status' })).textContent).toBe('');
  });
});
