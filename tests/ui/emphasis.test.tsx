// Keaan Mirchandani
// Tests choosing a plan's emphasis, and that the plan then checks that emphasis's requirements.
// @vitest-environment jsdom
import { Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlansProvider from '@/state/PlansProvider';
import PlanSummary from '@/components/plan/PlanSummary';
import PlanSwitcher from '@/components/plans/PlanSwitcher';
import RequirementsPanel from '@/components/requirements/RequirementsPanel';
import { ACCOUNT, fakeBackend } from '../helpers/fakeBackend';
import { openPlan } from '../helpers/menus';

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Suspense fallback={<p>Loading…</p>}>
          <PlansProvider student={ACCOUNT}>
            <PlanSwitcher />
            <PlanSummary />
            <RequirementsPanel />
          </PlansProvider>
        </Suspense>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const emphasis = () => screen.findByRole('combobox', { name: 'Emphasis' }) as Promise<HTMLSelectElement>;
const choose = async (name: string) => {
  const select = await emphasis();
  const option = [...select.options].find((o) => o.text === name);
  fireEvent.change(select, { target: { value: option?.value } });
};
const has = (text: string) => screen.queryAllByText(text, { exact: false }).length > 0;

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('choosing an emphasis', () => {
  it("says why the emphasis couldn't change, and keeps the old one", async () => {
    fakeBackend({ updateError: 'The server returned 500' });
    renderPanel();
    await choose('Security');
    expect(await screen.findByText("Couldn't change the emphasis: The server returned 500")).toBeTruthy();
    const select = await emphasis();
    expect(select.options[select.selectedIndex].text).toBe('Software');
  });

  it('lists the four emphases', async () => {
    fakeBackend();
    renderPanel();
    expect([...(await emphasis()).options].map((o) => o.text)).toEqual([
      'Choose an emphasis',
      'Software',
      'Algorithms and Complexity',
      'Data Science',
      'Security',
    ]);
  });

  it("checks the major's and the chosen emphasis's requirements, but not the other emphases'", async () => {
    fakeBackend({ programId: 2 });
    renderPanel();
    expect((await emphasis()).selectedOptions[0].text).toBe('Software');
    expect(has('Software emphasis')).toBe(true);
    expect(has('Lower-division computer science')).toBe(true);
    expect(has('Security emphasis')).toBe(false);
    // The University Core is checked for every plan, in its own group.
    expect(screen.getByRole('button', { name: /^University Core, 0 of 20 completed/ })).toBeTruthy();
    expect(screen.getByText(/0 of 27 requirements completed/)).toBeTruthy();
  });

  it('lists choosing an emphasis as a requirement, in its own group, until one is chosen', async () => {
    fakeBackend({ programId: null });
    renderPanel();
    // The emphasis group holds the picker and one requirement: choosing it.
    const group = await screen.findByRole('button', { name: /^Emphasis, 0 of 1 completed/ });
    expect(group).toBeTruthy();
    const item = screen.getByText('Choose your emphasis').closest('li') as HTMLElement;
    expect(within(item).getByLabelText('Not covered')).toBeTruthy();
    expect(has('Software emphasis')).toBe(false);
    // It counts like any requirement: the major's 5, the Core's 20, and this one.
    expect(screen.getByText(/0 of 26 requirements completed/)).toBeTruthy();

    // Once chosen, the emphasis's own requirements take its place.
    await choose('Software');
    await waitFor(() => expect(has('Software emphasis')).toBe(true));
    expect(screen.queryByText('Choose your emphasis')).toBeNull();
    expect(screen.getByText(/0 of 27 requirements completed/)).toBeTruthy();
  });

  it('saves the choice to the plan and checks the new requirements', async () => {
    const backend = fakeBackend({ programId: 2 });
    renderPanel();
    await choose('Security');
    await waitFor(() => expect(has('Security emphasis')).toBe(true));
    expect(has('Software emphasis')).toBe(false);
    expect(backend.plans()[0].programId).toBe(5);
    expect(backend.requests).toContain('PATCH /api/me/plans/1');
    expect(screen.queryByText(/Choose your emphasis/)).toBeNull();
  });

  it('each plan keeps its own emphasis', async () => {
    fakeBackend({ programId: 2, extraPlans: [{ name: 'Data' }] });
    renderPanel();
    await emphasis();
    await openPlan('Data');
    await waitFor(async () => expect((await emphasis()).selectedOptions[0].text).toBe('Choose an emphasis'));
    await choose('Data Science');
    await waitFor(() => expect(has('Data Science emphasis')).toBe(true));
    await openPlan('Main plan');
    await waitFor(() => expect(has('Software emphasis')).toBe(true));
    await waitFor(async () => expect((await emphasis()).selectedOptions[0].text).toBe('Software'));
    expect(has('Data Science emphasis')).toBe(false);
  });
});
