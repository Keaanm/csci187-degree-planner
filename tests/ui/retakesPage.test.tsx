// Keaan Mirchandani
// Tests failing and retaking a course on the plan page, and that both attempts are saved.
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
  const backend = fakeBackend({ saved });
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
  return backend;
}

const SAVED = '2026-11-01T18:00:00.000Z';
const requirement = (name: string) => screen.getByText(name).closest('li') as HTMLElement;
const year = (n: number) => screen.getByRole('region', { name: `Year ${n}` });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('failing and retaking a course', () => {
  it('sets a course planned, completed or failed from its status menu', async () => {
    renderPage({ lastSaved: SAVED, courses: [{ code: 'CHEM 11', quarter: 0, status: 'planned' }] });
    const status = await screen.findByRole('button', { name: 'CHEM 11 status: Planned' });
    await setStatus('CHEM 11', 'Completed');
    expect(status.getAttribute('aria-label')).toBe('CHEM 11 status: Completed');
    await setStatus('CHEM 11', 'Failed');
    expect(status.getAttribute('aria-label')).toBe('CHEM 11 status: Failed');
    expect(within(requirement('Natural science (one course)')).queryByText('Covered by your plan')).toBeNull();
    expect(screen.getByText(/0 units completed/)).toBeTruthy();
    await setStatus('CHEM 11', 'Planned');
    expect(status.getAttribute('aria-label')).toBe('CHEM 11 status: Planned');
    expect(within(requirement('Natural science (one course)')).getByText('Covered by your plan')).toBeTruthy();
  });

  it('retakes a failed course in a later quarter and saves both attempts', async () => {
    const backend = renderPage({ lastSaved: SAVED, courses: [{ code: 'CSCI 10', quarter: 1, status: 'failed' }] });
    fireEvent.click(await screen.findByRole('button', { name: 'Retake CSCI 10' }));
    // Only the quarters after the failed one are offered.
    expect(screen.queryByRole('button', { name: /^Year 1 Winter/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Year 1 Fall/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Year 2 Fall/ }));

    within(year(2)).getByRole('button', { name: 'CSCI 10 status: Planned' });
    const first = within(year(1)).getByRole('button', { name: 'CSCI 10 status: Failed' }) as HTMLButtonElement;
    expect(first.disabled).toBe(true);
    expect(within(year(1)).getByText('Failed, retaken in Year 2 Fall')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Retake CSCI 10' })).toBeNull();

    await setStatus('CSCI 10', 'Completed', year(2));
    expect(await screen.findByText(/^Saved /, {}, { timeout: 2000 })).toBeTruthy();
    expect(backend.at(-1)).toEqual({
      courses: [
        { code: 'CSCI 10', quarter: 1, status: 'failed' },
        { code: 'CSCI 10', quarter: 3, status: 'completed' },
      ],
      credits: [],
    });

    // Removing the retake lets the first attempt change again.
    // It's completed, so removing it asks first.
    fireEvent.click(within(year(2)).getByRole('button', { name: 'Remove CSCI 10 from Year 2 Fall' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove course' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect((within(year(1)).getByRole('button', { name: 'CSCI 10 status: Failed' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect(screen.getByRole('button', { name: 'Retake CSCI 10' })).toBeTruthy();
  });

  it('offers a failed course in the requirements panel, and rejects an earlier quarter', async () => {
    renderPage({ lastSaved: SAVED, courses: [{ code: 'CSCI 10', quarter: 3, status: 'failed' }] });
    fireEvent.click(await screen.findByRole('button', { name: 'Add CSCI 10 to the plan' }));
    fireEvent.click(screen.getByRole('button', { name: /^Year 1 Fall/ }));
    expect(screen.getByText('Retake CSCI 10 after Year 2 Fall, when it was failed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Year 3 Fall/ }));
    expect(within(year(3)).getByRole('button', { name: 'CSCI 10 status: Planned' })).toBeTruthy();
  });

  it('says when a failed course is the last quarter, so it has nowhere to be retaken', async () => {
    renderPage({ lastSaved: SAVED, courses: [{ code: 'CSCI 10', quarter: 11, status: 'failed' }] });
    fireEvent.click(await screen.findByRole('button', { name: 'Retake CSCI 10' }));
    expect(screen.getByText("There's no quarter left to put it in.")).toBeTruthy();
  });
});
