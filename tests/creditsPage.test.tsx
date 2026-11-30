// Keaan Mirchandani
// Tests other credit on the plan page: the University Core requirements, adding and removing
// credit, and that it's saved with the plan.
// @vitest-environment jsdom
import { Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PlansProvider from '../src/components/PlansProvider';
import PlanPage from '../src/pages/PlanPage';
import { createQueryClient } from '../src/queries';
import { ACCOUNT, fakeBackend } from './fakeBackend';
import type { SavedPlan } from './fakeBackend';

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
const core = () => screen.getByRole('region', { name: /^University Core/ });
const dialog = () => within(screen.getByRole('dialog'));
const type = (label: string, value: string) => fireEvent.change(dialog().getByLabelText(label), { target: { value } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('other credit', () => {
  it('checks the University Core, which only other credit meets', async () => {
    renderPage();
    expect(await screen.findByText('0 of 20 completed')).toBeTruthy();
    const ethics = within(requirement('Core: Ethics'));
    expect(ethics.getByText('Needs a Core, AP or transfer credit')).toBeTruthy();
    expect(ethics.getByRole('button', { name: 'Add credit for Core: Ethics' })).toBeTruthy();
    expect(within(requirement('Core: Pathway (four courses, at least 16 units)')).getByText('Needs 4 Core, AP or transfer credits, and 16 more units')).toBeTruthy();
    expect(screen.getByText('No other credit yet.')).toBeTruthy();
  });

  it('adds a credit for a Core area, counts it, saves it, and removes it', async () => {
    const backend = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add credit for Core: Ethics' }));
    expect((dialog().getByLabelText('Counts toward') as HTMLSelectElement).selectedOptions[0].text).toBe('Core: Ethics');
    expect((dialog().getByLabelText('Kind') as HTMLSelectElement).value).toBe('core');
    type('Description', '  PHIL 6  ');
    fireEvent.click(dialog().getByRole('button', { name: 'Add credit' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(requirement('Core: Ethics')).getByText('Completed')).toBeTruthy();
    expect(within(requirement('Core: Ethics')).getByText('With PHIL 6')).toBeTruthy();
    expect(within(core()).getByText('1 of 20 completed')).toBeTruthy();
    expect(screen.getByText('1 of 27 requirements completed')).toBeTruthy();
    expect(screen.getByText('Counts toward Core: Ethics')).toBeTruthy();
    expect(screen.getByText('4 units of other credit')).toBeTruthy();

    expect(await screen.findByText(/^Saved /, {}, { timeout: 2000 })).toBeTruthy();
    expect(backend.at(-1)).toEqual({
      courses: [],
      credits: [{ kind: 'core', description: 'PHIL 6', units: 4, requirementId: 27 }],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove PHIL 6' }));
    expect(within(requirement('Core: Ethics')).queryByText('Completed')).toBeNull();
    expect(screen.getByText('No other credit yet.')).toBeTruthy();
  });

  it("adds AP credit that counts toward nothing, and explains what's wrong with a bad one", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add credit' }));
    expect((dialog().getByLabelText('Kind') as HTMLSelectElement).value).toBe('ap');
    fireEvent.click(dialog().getByRole('button', { name: 'Add credit' }));
    expect(dialog().getByRole('alert').textContent).toBe('Describe the credit, like "AP Calculus BC"');
    type('Description', 'AP Calculus BC');
    type('Units', '0');
    fireEvent.click(dialog().getByRole('button', { name: 'Add credit' }));
    expect(dialog().getByRole('alert').textContent).toBe('Units must be a whole number from 1 to 60');
    type('Units', '8');
    fireEvent.click(dialog().getByRole('button', { name: 'Add credit' }));
    expect(screen.getByText("Doesn't count toward a requirement")).toBeTruthy();
    expect(screen.getByText(/8 units in all/)).toBeTruthy();
  });

  it('counts AP credit toward a course requirement', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add credit for Natural science (one course)' }));
    type('Description', 'AP Chemistry');
    fireEvent.click(dialog().getByRole('button', { name: 'Add credit' }));
    expect(within(requirement('Natural science (one course)')).getByText('Completed')).toBeTruthy();
  });

  it('loads saved credits with the plan', async () => {
    renderPage({
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: [],
      credits: [{ kind: 'transfer', description: 'De Anza ENGL 1A', units: 5, requirementId: 14 }],
    });
    expect(await screen.findByText('De Anza ENGL 1A')).toBeTruthy();
    expect(screen.getByText(/Transfer · 5u/)).toBeTruthy();
    expect(within(requirement('Core: Critical Thinking & Writing 1')).getByText('Completed')).toBeTruthy();
  });
});
