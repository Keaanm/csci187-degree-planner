// Keaan Mirchandani
// Tests finished quarters: when a quarter has ended, confirming which courses were passed,
// copying them into every plan, and locking them.
// @vitest-environment jsdom
import { Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FinishedQuarters from '@/components/plan/FinishedQuarters';
import PlansProvider from '@/state/PlansProvider';
import YearRow from '@/components/plan/YearRow';
import { lastEndedQuarter, quarterEnd } from '@/domain/DegreePlan';
import { createQueryClient } from '@/api/queries';
import { ACCOUNT, fakeBackend } from '../helpers/fakeBackend';
import { setStatus } from '../helpers/menus';

// ACCOUNT started in Fall 2025, so on this day Year 1 Fall, Winter and Spring have ended.
const SUMMER_2026 = new Date(2026, 6, 1);

function renderPlan(today: Date | undefined) {
  render(
    <QueryClientProvider client={createQueryClient({ retry: 0 })}>
      <MemoryRouter>
        <Suspense fallback={<p>Loading…</p>}>
          <PlansProvider student={ACCOUNT} autosaveDelay={10}>
            <FinishedQuarters today={today} />
            <YearRow year={0} />
            <YearRow year={1} />
          </PlansProvider>
        </Suspense>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const year = (n: number) => screen.getByRole('region', { name: `Year ${n}` });
const dialog = () => screen.getByRole('dialog');
const choose = (course: string, result: 'Completed' | 'Failed') =>
  fireEvent.click(within(within(dialog()).getByRole('group', { name: course })).getByRole('radio', { name: result }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('when quarters end', () => {
  it('ends Fall on Dec 15, Winter on Mar 25 and Spring on Jun 15, from that day on', () => {
    expect(quarterEnd(2025, 0)).toBe('2025-12-15');
    expect(quarterEnd(2025, 1)).toBe('2026-03-25');
    expect(quarterEnd(2025, 5)).toBe('2027-06-15');
    // Times are California's, like the server's: midnight is 08:00 UTC in winter (PST) and
    // 07:00 UTC from March (PDT), so these hold wherever the tests run.
    expect(lastEndedQuarter(2025, new Date('2025-12-15T07:59:00Z'))).toBeNull();
    expect(lastEndedQuarter(2025, new Date('2025-12-15T08:00:00Z'))).toBe(0);
    expect(lastEndedQuarter(2025, new Date('2026-03-25T06:59:00Z'))).toBe(0);
    expect(lastEndedQuarter(2025, new Date('2026-03-25T07:00:00Z'))).toBe(1);
    expect(lastEndedQuarter(2025, new Date('2040-01-01T12:00:00Z'))).toBe(11);
  });

  it("uses California's date, so a browser in a time zone ahead of it agrees with the server", () => {
    // Just after midnight on Dec 15 in Tokyo is still the morning of Dec 14 in California.
    expect(lastEndedQuarter(2025, new Date('2025-12-15T00:30:00+09:00'))).toBeNull();
    // Late on Dec 14 in Hawaii, behind California, is already Dec 15 there.
    expect(lastEndedQuarter(2025, new Date('2025-12-14T22:30:00-10:00'))).toBe(0);
  });

  it('notices a quarter ending while the page is open, when the window comes back into focus', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(2025, 11, 1, 12));
      fakeBackend({ saved: { lastSaved: '2025-11-01T18:00:00.000Z', courses: [{ code: 'CSCI 10', quarter: 0, status: 'planned' }] } });
      renderPlan(undefined);
      await screen.findByRole('region', { name: 'Year 1' });
      expect(screen.queryByRole('button', { name: 'Confirm results' })).toBeNull();
      vi.setSystemTime(new Date(2025, 11, 20, 12));
      act(() => {
        window.dispatchEvent(new Event('focus'));
      });
      expect(await screen.findByText('Year 1 Fall (Fall 2025) has ended')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("doesn't ask about ended quarters until they have courses", async () => {
    fakeBackend();
    renderPlan(new Date(2026, 3, 1));
    await screen.findByRole('region', { name: 'Year 1' });
    expect(screen.queryByRole('button', { name: 'Confirm results' })).toBeNull();
  });

  it('asks nothing before the first quarter ends', async () => {
    fakeBackend();
    renderPlan(new Date(2025, 11, 14));
    await screen.findByRole('region', { name: 'Year 1' });
    expect(screen.queryByRole('button', { name: 'Confirm results' })).toBeNull();
    expect(screen.queryByText(/Results confirmed/)).toBeNull();
  });
});

describe('confirming results', () => {
  const saved = {
    lastSaved: '2026-11-01T18:00:00.000Z',
    courses: [
      { code: 'CSCI 10', quarter: 0, status: 'planned' },
      { code: 'MATH 11', quarter: 1, status: 'completed' },
      { code: 'CSCI 60', quarter: 3, status: 'planned' },
    ],
  };

  it('asks for every course in the ended quarters, then copies them into every plan and locks them', async () => {
    const backend = fakeBackend({ saved, extraPlans: [{ name: 'Abroad', courses: [{ code: 'CHEM 11', quarter: 0, status: 'planned' }] }] });
    renderPlan(SUMMER_2026);
    expect(await screen.findByText(/Year 1 Fall to Year 1 Spring \(Spring 2026\) have ended/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm results' }));

    // MATH 11 starts as passed, from the plan. CSCI 10 needs a choice first.
    expect(within(dialog()).getByText('No courses')).toBeTruthy();
    expect((within(dialog()).getByRole('group', { name: 'MATH 11 in Year 1 Winter' }).querySelector('input:checked') as HTMLInputElement).parentElement?.textContent).toBe('Completed');
    const confirm = within(dialog()).getByRole('button', { name: 'Confirm' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(within(dialog()).getByText('Choose Completed or Failed for CSCI 10.')).toBeTruthy();
    expect(within(dialog()).queryByText(/CSCI 60/)).toBeNull();

    choose('CSCI 10 in Year 1 Fall', 'Failed');
    fireEvent.click(confirm);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText(/Results confirmed through Year 1 Spring/)).toBeTruthy();

    // Saved first, then confirmed, and copied into "Abroad", which keeps its later quarters.
    const patch = backend.requests.indexOf('PATCH /api/me');
    expect(patch).toBeGreaterThan(backend.requests.lastIndexOf('PUT /api/me/plans/1'));
    expect(backend.at(-1)).toEqual({
      courses: [
        { code: 'CSCI 10', quarter: 0, status: 'failed' },
        { code: 'MATH 11', quarter: 1, status: 'completed' },
        { code: 'CSCI 60', quarter: 3, status: 'planned' },
      ],
      credits: [],
    });
    expect(backend.plans()[1].courses).toEqual([
      { code: 'CSCI 10', quarter: 0, status: 'failed' },
      { code: 'MATH 11', quarter: 1, status: 'completed' },
    ]);

    // Confirmed quarters can't be changed in the plan, but later ones can.
    const fall = within(year(1));
    expect(fall.queryByRole('button', { name: 'Add a course to Year 1 Fall' })).toBeNull();
    expect(fall.queryByRole('button', { name: 'Remove CSCI 10 from Year 1 Fall' })).toBeNull();
    expect((fall.getByRole('button', { name: 'CSCI 10 status: Failed' }) as HTMLButtonElement).disabled).toBe(true);
    // The year and each of its quarters say so. It stays open, since the student just confirmed it.
    expect(fall.getAllByText(/Confirmed ·/)).toHaveLength(4);
    expect(within(year(2)).getByRole('button', { name: 'Add a course to Year 2 Fall' })).toBeTruthy();
    expect(within(year(2)).getByRole('button', { name: 'Remove CSCI 60 from Year 2 Fall' })).toBeTruthy();

    // The failed course is retaken after the confirmed quarters, never in them.
    fireEvent.click(fall.getByRole('button', { name: 'Retake CSCI 10' }));
    expect(screen.queryByRole('button', { name: /^Year 1 Spring/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Year 2 Fall/ })).toBeTruthy();
  });

  it("shows the server's reason and confirms nothing when it fails, putting the results back", async () => {
    const puts = fakeBackend({ saved, confirmError: 'In "Abroad": CSCI 62 is in the plan more than once' });
    renderPlan(SUMMER_2026);
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm results' }));
    choose('CSCI 10 in Year 1 Fall', 'Completed');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    expect(
      await within(dialog()).findByText('Couldn\'t confirm: In "Abroad": CSCI 62 is in the plan more than once'),
    ).toBeTruthy();
    // The results were saved before confirming, so they're put back and saved again: the
    // plan's past stays the same as the other plans'.
    await waitFor(() => expect(puts.at(-1)).toEqual({ courses: saved.courses, credits: [] }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Not now' }));
    expect(screen.getByRole('button', { name: 'Confirm results' })).toBeTruthy();
    expect(within(year(1)).getByRole('button', { name: 'Add a course to Year 1 Fall' })).toBeTruthy();
    expect(within(year(1)).getByRole('button', { name: 'CSCI 10 status: Planned' })).toBeTruthy();
  });

  it('tries saving the results again after it fails, from the dialog', async () => {
    const backend = fakeBackend({ saved, saveFailures: 1 });
    renderPlan(SUMMER_2026);
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm results' }));
    choose('CSCI 10 in Year 1 Fall', 'Completed');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    expect(
      await within(dialog()).findByText("Your results couldn't be saved: The server returned 500"),
    ).toBeTruthy();
    expect(backend.requests).not.toContain('PATCH /api/me');

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText(/Results confirmed through Year 1 Spring/)).toBeTruthy();
  });

  it('also tries again from Confirm', async () => {
    fakeBackend({ saved, saveFailures: 1 });
    renderPlan(SUMMER_2026);
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm results' }));
    choose('CSCI 10 in Year 1 Fall', 'Completed');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    await within(dialog()).findByText(/Your results couldn't be saved/);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText(/Results confirmed through Year 1 Spring/)).toBeTruthy();
  });

  it("doesn't show an earlier save error before the student confirms", async () => {
    fakeBackend({ saved, saveError: 'The server returned 500' });
    renderPlan(SUMMER_2026);
    // An edit to a later quarter fails to save.
    await setStatus('CSCI 60', 'Completed', await screen.findByRole('region', { name: 'Year 2' }));
    await waitFor(() => expect(screen.queryByText('Saving…')).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 50));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm results' }));
    expect(within(dialog()).queryByText(/couldn't be saved/)).toBeNull();
  });

  it("keeps a retaken attempt failed in the dialog", async () => {
    fakeBackend({
      saved: {
        lastSaved: '2026-11-01T18:00:00.000Z',
        courses: [
          { code: 'CSCI 10', quarter: 0, status: 'failed' },
          { code: 'CSCI 10', quarter: 1, status: 'planned' },
        ],
      },
    });
    renderPlan(SUMMER_2026);
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm results' }));
    const first = within(within(dialog()).getByRole('group', { name: 'CSCI 10 in Year 1 Fall' }));
    expect((first.getByRole('radio', { name: 'Failed' }) as HTMLInputElement).checked).toBe(true);
    expect((first.getByRole('radio', { name: 'Completed' }) as HTMLInputElement).disabled).toBe(true);
    expect(within(dialog()).getByText('Choose Completed or Failed for CSCI 10.')).toBeTruthy();
  });

  it('only asks about new quarters, and "Change results" fixes a confirmed one', async () => {
    const backend = fakeBackend({
      confirmedThrough: 0,
      saved: {
        lastSaved: '2026-11-01T18:00:00.000Z',
        courses: [
          { code: 'CSCI 10', quarter: 0, status: 'completed' },
          { code: 'CSCI 60', quarter: 1, status: 'completed' },
        ],
      },
    });
    renderPlan(new Date(2026, 3, 1));
    // Year 1 Winter has ended too.
    expect(await screen.findByText(/Year 1 Winter \(Winter 2026\) has ended/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm results' }));
    expect(within(dialog()).queryByRole('region', { name: 'Year 1 Fall' })).toBeNull();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText(/Results confirmed through Year 1 Winter/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Change results' }));
    expect(within(dialog()).getByRole('region', { name: 'Year 1 Fall' })).toBeTruthy();
    choose('CSCI 10 in Year 1 Fall', 'Failed');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(backend.plans()[0].courses).toEqual([
      { code: 'CSCI 10', quarter: 0, status: 'failed' },
      { code: 'CSCI 60', quarter: 1, status: 'completed' },
    ]);
    expect(backend.requests.filter((r) => r === 'PATCH /api/me')).toHaveLength(2);
  });

  it('never confirms fewer quarters than before, even if the computer\'s clock is behind', async () => {
    fakeBackend({
      confirmedThrough: 2,
      saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [{ code: 'CSCI 10', quarter: 0, status: 'completed' }] },
    });
    // By this clock only Year 1 Winter has ended, but Year 1 Spring was already confirmed.
    renderPlan(new Date(2026, 3, 1));
    expect(await screen.findByText(/Results confirmed through Year 1 Spring/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Change results' }));
    expect(within(dialog()).getByRole('region', { name: 'Year 1 Spring' })).toBeTruthy();
    choose('CSCI 10 in Year 1 Fall', 'Failed');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText(/Results confirmed through Year 1 Spring/)).toBeTruthy();
  });

  it('unlocks past quarters after asking, so a missed course can be added, then confirmed again', async () => {
    const backend = fakeBackend({
      confirmedThrough: 2,
      saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [{ code: 'CSCI 10', quarter: 0, status: 'completed' }] },
    });
    renderPlan(SUMMER_2026);
    expect(await screen.findByText(/Results confirmed through Year 1 Spring/)).toBeTruthy();
    // Year 1 Fall is locked: nothing can be added to it.
    fireEvent.click(within(year(1)).getByRole('button', { name: /^Year 1/ }));
    expect(within(year(1)).queryByRole('button', { name: 'Add a course to Year 1 Fall' })).toBeNull();

    // Keeping them locked changes nothing.
    fireEvent.click(screen.getByRole('button', { name: 'Unlock past quarters' }));
    const ask = within(await screen.findByRole('alertdialog', { name: 'Unlock past quarters?' }));
    fireEvent.click(ask.getByRole('button', { name: 'Keep them locked' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(backend.requests.filter((r) => r === 'PATCH /api/me')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Unlock past quarters' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Unlock' }));
    // The quarters ask to be confirmed again, and Year 1 Fall takes courses again.
    expect(await screen.findByText(/Year 1 Fall to Year 1 Spring \(Spring 2026\) have ended/)).toBeTruthy();
    expect(screen.queryByText(/Results confirmed through/)).toBeNull();
    expect(await within(year(1)).findByRole('button', { name: 'Add a course to Year 1 Fall' })).toBeTruthy();
  });

  it('folds a confirmed year into one line that opens on click', async () => {
    fakeBackend({
      confirmedThrough: 2,
      saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [{ code: 'CSCI 10', quarter: 0, status: 'completed' }] },
    });
    renderPlan(SUMMER_2026);
    // The fold is a button inside the year's heading, so the heading is still a heading.
    const toggle = within(await screen.findByRole('heading', { level: 2, name: /^Year 1/ })).getByRole('button', {
      name: 'Year 1 2025–26 Confirmed · 5 units',
    });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(within(year(1)).getByText('Confirmed · 5 units')).toBeTruthy();
    expect(within(year(1)).queryByText('CSCI 10')).toBeNull();
    fireEvent.click(toggle);
    expect(within(year(1)).getByRole('button', { name: 'CSCI 10 status: Completed' })).toBeTruthy();
    // A year that isn't confirmed has no fold.
    expect(screen.queryByRole('button', { name: /^Year 2/ })).toBeNull();
  });
});
