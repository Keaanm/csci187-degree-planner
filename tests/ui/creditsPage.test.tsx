// Keaan Mirchandani
// Tests AP and transfer credit on the plan page: the University Core requirements, adding and
// removing credit, and that it's saved with the plan.
// William Tran-Nguyen: Core areas that list SCU classes.
// @vitest-environment jsdom
import { Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlansProvider from '@/state/PlansProvider';
import PlanPage from '@/pages/PlanPage';
import { createQueryClient } from '@/api/queries';
import { ACCOUNT, fakeBackend } from '../helpers/fakeBackend';
import type { SavedPlan } from '../helpers/fakeBackend';
import { openMenu } from '../helpers/menus';

function renderPage(saved?: SavedPlan) {
  const backend = fakeBackend({ saved });
  render(
    <QueryClientProvider client={createQueryClient({ retry: 0 })}>
      <MemoryRouter>
        <Suspense fallback={<p>Loading…</p>}>
          <PlansProvider student={ACCOUNT} autosaveDelay={10}>
            <PlanPage />
          </PlansProvider>
        </Suspense>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return backend;
}

const requirement = (name: string) => screen.getByText(name).closest('li') as HTMLElement;
// The University Core's group starts folded.
const openCore = async () => fireEvent.click(await screen.findByRole('button', { name: /^University Core/ }));
const coreCount = () => screen.getByRole('button', { name: /^University Core/ }).textContent;
const dialog = () => within(screen.getByRole('dialog'));
const type = (label: string, value: string) => fireEvent.change(dialog().getByLabelText(label), { target: { value } });
// Opens a searchable list in the dialog, and returns the names of its choices.
const openList = (label: string) => {
  fireEvent.click(dialog().getByLabelText(label));
  return screen.getAllByRole('option').map((o) => o.textContent);
};
const choose = (label: string, option: RegExp) => {
  openList(label);
  fireEvent.click(screen.getByRole('option', { name: option }));
};

beforeEach(() => {
  // The searchable lists use browser APIs that jsdom doesn't have.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => {};
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('AP and transfer credit', () => {
  it('checks the University Core, which classes or transfer credit meet', async () => {
    renderPage();
    await openCore();
    expect(coreCount()).toContain('0 of 20 completed');
    // Inside the group, names drop the "Core:" the group already says.
    const ethics = within(requirement('Ethics'));
    expect(ethics.getByRole('button', { name: 'Add a course or credit for Core: Ethics' })).toBeTruthy();
    expect(within(requirement('Pathway (four courses, at least 16 units)')).getByText('4 more courses, 16 more units')).toBeTruthy();
    expect(screen.getByText('No AP or transfer credit yet.')).toBeTruthy();
  });

  it('lists the SCU classes that meet a Core area, and still offers credit for it', async () => {
    renderPage();
    await openCore();
    const ethics = within(requirement('Ethics'));
    expect(ethics.getByText('Add this course:')).toBeTruthy();
    expect(ethics.getByRole('link', { name: 'ENGR 19' })).toBeTruthy();
    expect(ethics.getByRole('button', { name: 'Add a course or credit for Core: Ethics' })).toBeTruthy();
    // The Pathway lists no classes, so it still counts credits and units.
    expect(within(requirement('Pathway (four courses, at least 16 units)')).queryByText(/Add /)).toBeNull();
  });

  it('meets a Core area with one of its classes', async () => {
    renderPage({ lastSaved: '2026-11-01T18:00:00.000Z', courses: [{ code: 'ENGL 1A', quarter: 0, status: 'completed' }] });
    await openCore();
    expect(coreCount()).toContain('1 of 20 completed');
    expect(requirement('Critical Thinking & Writing 1').textContent).not.toContain('ENGL 1A');
    // A Core class counts in the quarter like any course.
    expect(screen.getByText(/4 units completed/)).toBeTruthy();
  });

  it('adds a credit for a Core area, counts it, saves it, and removes it', async () => {
    const backend = renderPage();
    await openCore();
    const menu = await openMenu(await screen.findByRole('button', { name: 'Add a course or credit for Core: Ethics' }));
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Add AP or transfer credit…' }));
    expect(dialog().getByLabelText('Counts toward a Core requirement').textContent).toBe('Core: Ethics');
    expect((dialog().getByLabelText('Kind') as HTMLSelectElement).value).toBe('transfer');
    type('Description', '  PHIL 6  ');
    fireEvent.click(dialog().getByRole('button', { name: 'Add credit' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(requirement('Ethics')).getByText('Completed')).toBeTruthy();
    expect(within(requirement('Ethics')).getByText('With PHIL 6')).toBeTruthy();
    expect(coreCount()).toContain('1 of 20 completed');
    expect(screen.getByText('1 of 27 requirements completed')).toBeTruthy();
    expect(screen.getByText('Counts toward Core: Ethics')).toBeTruthy();
    // Other credit counts as completed units in the summary.
    expect(screen.getByText(/4 units completed/)).toBeTruthy();

    expect(await screen.findByText(/^Saved /, {}, { timeout: 2000 })).toBeTruthy();
    expect(backend.at(-1)).toEqual({
      courses: [],
      credits: [{ kind: 'transfer', description: 'PHIL 6', units: 4, requirementId: 27, courseCode: null }],
    });

    // Removing asks first, since what was typed would be lost. Keeping it changes nothing.
    fireEvent.click(screen.getByRole('button', { name: 'Remove PHIL 6' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Remove “PHIL 6”?' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Keep it' }));
    expect(screen.getByText('PHIL 6')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Remove PHIL 6' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove credit' }));
    expect(within(requirement('Ethics')).queryByText('Completed')).toBeNull();
    expect(screen.getByText('No AP or transfer credit yet.')).toBeTruthy();
  });

  it("adds AP credit that counts toward nothing, and explains what's wrong with a bad one", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add credit' }));
    expect((dialog().getByLabelText('Kind') as HTMLSelectElement).value).toBe('ap');
    fireEvent.click(dialog().getByRole('button', { name: 'Add credit' }));
    expect(dialog().getByText('Describe the credit, like "AP Calculus BC"')).toBeTruthy();
    type('Description', 'AP Calculus BC');
    type('Units', '0');
    fireEvent.click(dialog().getByRole('button', { name: 'Add credit' }));
    expect(dialog().queryByText(/Describe the credit/)).toBeNull();
    expect(dialog().getByText('Units must be a whole number from 1 to 60')).toBeTruthy();
    type('Units', '8');
    fireEvent.click(dialog().getByRole('button', { name: 'Add credit' }));
    expect(screen.getByText("Doesn't count toward a requirement")).toBeTruthy();
    expect(screen.getByText(/8 units in all/)).toBeTruthy();
  });

  it('shows each problem under its own field, and marks only that field invalid', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add credit' }));
    // Nothing is pointed out before the student tries to add it.
    expect(dialog().getByLabelText('Description').getAttribute('aria-invalid')).toBeNull();
    type('Description', 'AP Calculus BC');
    type('Units', '61');
    fireEvent.click(dialog().getByRole('button', { name: 'Add credit' }));
    const units = dialog().getByLabelText('Units');
    expect(units.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(units.getAttribute('aria-describedby')!)?.textContent).toBe(
      'Units must be a whole number from 1 to 60',
    );
    expect(dialog().getByLabelText('Description').getAttribute('aria-invalid')).toBeNull();
    expect(screen.getByRole('dialog')).toBeTruthy();
    // Focus lands on the field with the problem, so the student can fix it right away.
    await waitFor(() => expect(document.activeElement).toBe(units));
  });

  it('shows the first 4 credits, and the rest on "Show all", so the plan stays near the top', async () => {
    const credits = ['A', 'B', 'C', 'D', 'E', 'F'].map((name) => ({
      kind: 'elective' as const,
      description: `Elective ${name}`,
      units: 4,
      requirementId: null,
      courseCode: null,
    }));
    renderPage({ lastSaved: '2026-11-01T18:00:00.000Z', courses: [], credits });
    expect(await screen.findByText('Elective D')).toBeTruthy();
    expect(screen.queryByText('Elective E')).toBeNull();
    expect(screen.getByText(/24 units in all/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all 6 credits (2 more)' }));
    expect(screen.getByText('Elective F')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }));
    expect(screen.queryByText('Elective E')).toBeNull();
  });

  it('only offers University Core requirements to count toward', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add credit' }));
    const names = openList('Counts toward a Core requirement');
    expect(names[0]).toBe('None');
    expect(names).toHaveLength(21);
    expect(names.slice(1).every((n) => n?.startsWith('Core: '))).toBe(true);
    expect(names).not.toContain('Natural science (one course)');
    // It can be searched instead of scrolled.
    fireEvent.change(screen.getByPlaceholderText('Search Core requirements…'), { target: { value: 'ethic' } });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Core: Ethics']);
    fireEvent.click(screen.getByRole('option', { name: 'Core: Ethics' }));
    expect(dialog().getByLabelText('Counts toward a Core requirement').textContent).toBe('Core: Ethics');
    // Courses search like "Add course", so a code typed without its space is found.
    openList('Counts as course');
    fireEvent.change(screen.getByPlaceholderText('Search courses…'), { target: { value: 'csci161' } });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['CSCI 161: Theory of Automata and Languages']);
  });

  it('counts AP credit as the course it replaces, toward requirements and prerequisites, and saves which course', async () => {
    const backend = renderPage({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: [{ code: 'MATH 12', quarter: 0, status: 'planned' }],
    });
    const fall = within(await screen.findByRole('region', { name: 'Year 1' }));
    expect(await fall.findByText(/Take MATH 11 in an earlier quarter first/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Add credit' }));
    type('Description', 'AP Calculus AB');
    type('Units', '8');
    choose('Counts as course', /^MATH 11: /);
    fireEvent.click(dialog().getByRole('button', { name: 'Add credit' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Counts as MATH 11')).toBeTruthy();
    expect(fall.queryByText(/Take MATH 11 in an earlier quarter first/)).toBeNull();
    expect(within(requirement('Mathematics')).getByText('With AP Calculus AB')).toBeTruthy();
    // MATH 11 is met, so the requirement only asks for MATH 13 now.
    expect(within(requirement('Mathematics')).queryByRole('link', { name: 'MATH 11' })).toBeNull();

    expect(await screen.findByText(/^Saved /, {}, { timeout: 2000 })).toBeTruthy();
    expect(backend.at(-1)).toEqual({
      courses: [{ code: 'MATH 12', quarter: 0, status: 'planned' }],
      credits: [{ kind: 'ap', description: 'AP Calculus AB', units: 8, requirementId: null, courseCode: 'MATH 11' }],
    });
  });

  it("won't name a course that's already in the plan, and says why under the course", async () => {
    renderPage({ lastSaved: '2026-11-01T18:00:00.000Z', courses: [{ code: 'MATH 11', quarter: 0, status: 'completed' }] });
    fireEvent.click(await screen.findByRole('button', { name: 'Add credit' }));
    type('Description', 'AP Calculus AB');
    choose('Counts as course', /^MATH 11: /);
    fireEvent.click(dialog().getByRole('button', { name: 'Add credit' }));
    expect(dialog().getByLabelText('Counts as course').getAttribute('aria-invalid')).toBe('true');
    expect(dialog().getByText('MATH 11 is already in your plan. Remove it from the plan first.')).toBeTruthy();
  });

  it("says how many more Pathway courses and units it needs, in the singular for one", async () => {
    const pathway = (units: number[]) => ({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: [],
      credits: units.map((u, i) => ({ kind: 'transfer', description: `Pathway course ${i + 1}`, units: u, requirementId: 33 })),
    });
    const pathwayLine = async (text: string) => {
      await openCore();
      return within(requirement('Pathway (four courses, at least 16 units)')).findByText(text);
    };
    renderPage(pathway([4, 4, 4]));
    expect(await screen.findByText('Pathway course 1')).toBeTruthy();
    expect(await pathwayLine('1 more course, 4 more units')).toBeTruthy();
    cleanup();
    renderPage(pathway([4, 4, 4, 3]));
    expect(await screen.findByText('Pathway course 1')).toBeTruthy();
    expect(await pathwayLine('1 more unit')).toBeTruthy();
    cleanup();
    renderPage(pathway([4, 4]));
    expect(await screen.findByText('Pathway course 1')).toBeTruthy();
    expect(await pathwayLine('2 more courses, 8 more units')).toBeTruthy();
  });

  it('loads saved credits with the plan', async () => {
    renderPage({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: [],
      credits: [{ kind: 'transfer', description: 'De Anza ENGL 1A', units: 5, requirementId: 14 }],
    });
    expect(await screen.findByText('De Anza ENGL 1A')).toBeTruthy();
    expect(screen.getByText(/Transfer · 5u/)).toBeTruthy();
    await openCore();
    expect(within(requirement('Critical Thinking & Writing 1')).getByText('Completed')).toBeTruthy();
  });
});
