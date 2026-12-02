// Keaan Mirchandani
// Tests adding a course that isn't in the course list from its quarter or from a University
// Core requirement, editing it, and editing AP or transfer credit.
// @vitest-environment jsdom
import { Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

const dialog = () => within(screen.getByRole('dialog'));
const type = (label: string, value: string) => fireEvent.change(dialog().getByLabelText(label), { target: { value } });
const select = (label: string) => dialog().getByLabelText(label) as HTMLSelectElement;
const quarter = (name: string) => screen.getByRole('button', { name: `Add a course to ${name}` }).closest('[data-slot="card"]') as HTMLElement;
const requirement = (name: string) => screen.getByText(name).closest('li') as HTMLElement;
const openCore = async () => fireEvent.click(await screen.findByRole('button', { name: /^University Core/ }));

beforeEach(() => {
  // cmdk, the course search, needs these, which jsdom doesn't have.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => {};
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('courses that are not in the course list', () => {
  it('offers to add one from the course search before anything is typed, and with what was typed', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add a course to Year 2 Winter' }));
    expect(screen.getByRole('button', { name: 'Course not in the list? Add it yourself' })).toBeTruthy();
    // The Core classes we list have their own group, after the major's.
    expect(screen.getByText('University Core (a few of the classes)')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Search courses…'), { target: { value: ' PHIL 26 ' } });
    expect(screen.getByText('No matching courses in our list.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add “PHIL 26” as a course that isn’t listed' }));
    expect((dialog().getByLabelText('Course') as HTMLInputElement).value).toBe('PHIL 26');
    // It's added to the quarter it was opened from, so there's no quarter to pick.
    expect(dialog().queryByLabelText('Quarter')).toBeNull();
  });

  it('adds one to its quarter, counts it toward the Core requirement, and saves it', async () => {
    const backend = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add a course to Year 2 Winter' }));
    fireEvent.click(screen.getByRole('button', { name: 'Course not in the list? Add it yourself' }));
    expect((dialog().getByLabelText('Units') as HTMLInputElement).value).toBe('4');
    type('Course', 'PHIL 26: Ethics');
    fireEvent.change(select('Meets a University Core requirement'), { target: { value: '27' } });
    fireEvent.click(dialog().getByRole('button', { name: 'Add course' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    const winter = within(quarter('Year 2 Winter'));
    expect(winter.getByText('PHIL 26: Ethics')).toBeTruthy();
    expect(winter.getByText('Counts toward Core: Ethics')).toBeTruthy();
    expect(winter.getByText('4/19 units')).toBeTruthy();
    await openCore();
    expect(within(requirement('Ethics')).getByText('With PHIL 26: Ethics')).toBeTruthy();
    expect(within(requirement('Ethics')).getByText('Covered by your plan')).toBeTruthy();

    expect(await screen.findByText(/^Saved /, {}, { timeout: 2000 })).toBeTruthy();
    expect(backend.at(-1)).toEqual({
      courses: [{ name: 'PHIL 26: Ethics', units: 4, requirementId: 27, quarter: 4, status: 'planned' }],
      credits: [],
    });
  });

  it('shows what is wrong under each field and adds nothing until it is fixed', async () => {
    renderPage({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: ['CSCI 61', 'CSCI 60', 'MATH 11'].map((code) => ({ code, quarter: 0, status: 'planned' })),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Add a course to Year 1 Fall' }));
    fireEvent.click(screen.getByRole('button', { name: 'Course not in the list? Add it yourself' }));
    type('Course', 'csci 10');
    type('Units', '13');
    fireEvent.click(dialog().getByRole('button', { name: 'Add course' }));
    expect(dialog().getByText('CSCI 10 is in the course list, so search for it instead')).toBeTruthy();
    expect(dialog().getByText("Year 1 Fall can't have more than 25 units")).toBeTruthy();
    expect(document.activeElement).toBe(dialog().getByLabelText('Course'));
    type('Course', 'Dance');
    type('Units', '2');
    fireEvent.click(dialog().getByRole('button', { name: 'Add course' }));
    expect(within(quarter('Year 1 Fall')).getByText('Not in the course list')).toBeTruthy();
  });

  it('edits one in place, keeping its status', async () => {
    renderPage({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: [{ name: 'PHIL 26', units: 4, requirementId: null, quarter: 4, status: 'completed' }],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit PHIL 26 in Year 2 Winter' }));
    expect(dialog().getByRole('heading', { name: 'Edit PHIL 26' })).toBeTruthy();
    type('Course', 'PHIL 26: Ethics');
    type('Units', '5');
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    const winter = within(quarter('Year 2 Winter'));
    expect(winter.getByText('PHIL 26: Ethics')).toBeTruthy();
    expect(winter.getByText('5/19 units')).toBeTruthy();
    expect(winter.getByRole('button', { name: 'PHIL 26: Ethics status: Completed' })).toBeTruthy();
  });

  it('adds one from a University Core requirement, into the quarter the student picks', async () => {
    renderPage();
    await openCore();
    const menu = await openMenu(within(requirement('Ethics')).getByRole('button', { name: 'Add a course or credit for Core: Ethics' }));
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Add a course that isn’t listed…' }));
    expect(select('Meets a University Core requirement').selectedOptions[0].text).toBe('Core: Ethics');
    expect(select('Quarter').selectedOptions[0].text).toBe('Year 1 Fall (0/19 units)');
    fireEvent.change(select('Quarter'), { target: { value: '7' } });
    type('Course', 'PHIL 26: Ethics');
    fireEvent.click(dialog().getByRole('button', { name: 'Add course' }));
    expect(within(quarter('Year 3 Winter')).getByText('PHIL 26: Ethics')).toBeTruthy();
    expect(within(requirement('Ethics')).getByText('Covered by your plan')).toBeTruthy();
  });
});

describe('editing AP or transfer credit', () => {
  it('opens the credit with its values and saves the change in place', async () => {
    const backend = renderPage({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: [],
      credits: [{ kind: 'ap', description: 'AP Calculus AB', units: 4, requirementId: null, courseCode: 'MATH 11' }],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit AP Calculus AB' }));
    expect((dialog().getByLabelText('Description') as HTMLInputElement).value).toBe('AP Calculus AB');
    expect(dialog().getByLabelText('Counts as course').textContent).toMatch(/^MATH 11: /);
    // New credit is AP, transfer or study abroad; a class taken at SCU goes in its quarter.
    expect([...select('Kind').options].map((o) => o.text)).toEqual(['AP', 'Transfer', 'Study abroad']);
    type('Description', 'AP Calculus BC');
    type('Units', '8');
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    expect(screen.getByText('AP Calculus BC')).toBeTruthy();
    expect(await screen.findByText(/^Saved /, {}, { timeout: 2000 })).toBeTruthy();
    expect(backend.at(-1)).toEqual({
      courses: [],
      credits: [{ kind: 'ap', description: 'AP Calculus BC', units: 8, requirementId: null, courseCode: 'MATH 11' }],
    });
  });

  it('keeps an older Core class credit as one while it is edited', async () => {
    renderPage({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: [],
      credits: [{ kind: 'core', description: 'PHIL 6', units: 4, requirementId: 27, courseCode: null }],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit PHIL 6' }));
    expect(select('Kind').value).toBe('core');
  });
});
