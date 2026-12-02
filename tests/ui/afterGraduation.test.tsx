// Keaan Mirchandani
// Tests the quarters after a plan meets everything to graduate: they say "After graduation"
// instead of looking unfinished, on the plan page and the shared page.
// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { createQueryClient } from '@/api/queries';
import { fakeBackend } from '../helpers/fakeBackend';

// One requirement, met by the courses in Year 1 Fall and Winter, plus enough other credit
// for 175 units, so the plan meets everything to graduate in Year 1 Winter.
const requirements = [{ description: 'Intro', program: 'Computer Science (B.S.)', courses: ['CSCI 10', 'CSCI 60'] }];
const elective = (units: number) => ({ kind: 'elective', description: `Elective ${units}`, units, requirementId: null });
const graduates = {
  lastSaved: '2026-11-01T18:00:00.000Z',
  courses: [
    { code: 'CSCI 10', quarter: 0, status: 'planned' },
    { code: 'CSCI 60', quarter: 1, status: 'planned' },
  ],
  credits: [elective(60), elective(60), elective(45)],
};

function renderAt(path: string) {
  window.history.pushState({}, '', path);
  render(
    <QueryClientProvider client={createQueryClient({ retry: 0 })}>
      <App />
    </QueryClientProvider>,
  );
}

const year = (n: number) => screen.getByRole('region', { name: `Year ${n}` });
// A quarter's card, found by its term in that year.
const quarter = (n: number, term: string) =>
  within(within(year(n)).getByText(new RegExp(`^${term} \\d{4}$`)).closest('[data-slot=card]') as HTMLElement);
const yearHeading = (n: number) => within(year(n)).getByRole('heading', { level: 2 }).textContent;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('after graduation', () => {
  it('marks every quarter after the plan finishes, and still lets courses be added', async () => {
    fakeBackend({ saved: graduates, requirements });
    renderAt('/');
    await screen.findByText(/This plan meets everything to graduate/);
    expect(quarter(1, 'Winter').queryByText('After graduation')).toBeNull();
    expect(quarter(1, 'Spring').getByText('After graduation')).toBeTruthy();
    expect(quarter(1, 'Spring').queryByText('0/19 units')).toBeNull();
    expect(quarter(1, 'Spring').getByRole('button', { name: 'Add a course to Year 1 Spring' })).toBeTruthy();
    // A year with every quarter after graduation says so too; Year 1 doesn't.
    expect(yearHeading(2)).toBe('Year 2 2026–27 After graduation');
    expect(yearHeading(1)).toMatch(/^Year 1 2025–26 \d+ units$/);
  });

  it("doesn't mark any quarter before the plan meets everything", async () => {
    fakeBackend({ saved: { ...graduates, credits: [elective(60)] }, requirements });
    renderAt('/');
    await screen.findByText(/units to go/);
    expect(screen.queryByText('After graduation')).toBeNull();
    expect(quarter(1, 'Spring').getByText('0/19 units')).toBeTruthy();
  });

  it('marks them on the shared page too', async () => {
    fakeBackend({ saved: graduates, requirements, shared: true, loggedIn: false });
    renderAt(`/shared/${'token1'.padEnd(64, '0')}`);
    await screen.findByText(/This plan meets everything to graduate/);
    expect(quarter(1, 'Spring').getByText('After graduation')).toBeTruthy();
    expect(quarter(1, 'Winter').queryByText('After graduation')).toBeNull();
    expect(yearHeading(3)).toBe('Year 3 2027–28 After graduation');
  });
});
