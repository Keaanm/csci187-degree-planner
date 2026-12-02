// Keaan Mirchandani
// Tests the course lookup page and the course detail page.
// @vitest-environment jsdom
import { Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PlansProvider from '@/state/PlansProvider';
import CoursePage from '@/pages/CoursePage';
import CoursesPage from '@/pages/CoursesPage';
import { ACCOUNT, fakeBackend } from '../helpers/fakeBackend';

function renderAt(path: string, header?: React.ReactNode) {
  fakeBackend({
    saved: {
      lastSaved: '2026-11-01T18:00:00.000Z',
      courses: [
        { code: 'CSCI 10', quarter: 0, status: 'completed' },
        { code: 'CSCI 60', quarter: 1, status: 'planned' },
      ],
      credits: [{ kind: 'ap', description: 'AP Calculus AB', units: 4, requirementId: null, courseCode: 'MATH 11' }],
    },
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        {header}
        <Suspense fallback={<p>Loading…</p>}>
          <PlansProvider student={ACCOUNT}>
            <Routes>
              <Route path="/courses" element={<CoursesPage />} />
              <Route path="/courses/:code" element={<CoursePage />} />
            </Routes>
          </PlansProvider>
        </Suspense>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const search = () => screen.getByRole('searchbox', { name: 'Search courses' }) as HTMLInputElement;
// A card's name runs the code into its badge and title, e.g. "CSCI 10CompletedIntroduction…".
const cardName = (code: string) => new RegExp(`^${code}(?!\\d)`);
const card = (code: string) => screen.getByRole('link', { name: cardName(code) });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('course lookup page', () => {
  it('lists every offered course and filters as the student types', async () => {
    renderAt('/courses');
    expect(await screen.findByText('70 of 70 courses')).toBeTruthy();
    fireEvent.change(search(), { target: { value: 'data structures' } });
    expect(screen.getByText('3 of 70 courses')).toBeTruthy();
    expect(card('CSCI 61')).toBeTruthy();
  });

  it('lists courses by department, then number', async () => {
    renderAt('/courses');
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search courses' }), { target: { value: 'CSCI 16' } });
    expect(screen.getAllByRole('link').map((a) => a.textContent?.slice(0, 'CSCI 16x'.length))).toEqual([
      'CSCI 161',
      'CSCI 162',
      'CSCI 163',
      'CSCI 164',
      'CSCI 165',
      'CSCI 166',
      'CSCI 168',
      'CSCI 169',
    ]);
  });

  it('says so when no course matches, instead of an empty list', async () => {
    renderAt('/courses');
    await screen.findByText('70 of 70 courses');
    fireEvent.change(search(), { target: { value: 'underwater basket weaving' } });
    expect(screen.getByText('No courses match “underwater basket weaving”. Try a course code like CSCI 61, or fewer words.')).toBeTruthy();
    expect(screen.queryByText(/^0 of/)).toBeNull();
  });

  it('shows which courses are completed or in the plan', async () => {
    renderAt('/courses');
    expect(within(await screen.findByRole('link', { name: cardName('CSCI 10') })).getByText('Completed')).toBeTruthy();
    expect(within(card('CSCI 60')).getByText('Planned')).toBeTruthy();
    expect(within(card('CSCI 61')).queryByText(/Completed|Planned/)).toBeNull();
  });

  it('clears the search when a link opens the course list again', async () => {
    renderAt('/courses?q=data%20structures', <Link to="/courses">Courses</Link>);
    expect(await screen.findByText('3 of 70 courses')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Courses' }));
    expect(search().value).toBe('');
    expect(screen.getByText('70 of 70 courses')).toBeTruthy();
  });

  it('keeps the search when going to a course and back', async () => {
    renderAt('/courses');
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search courses' }), {
      target: { value: 'data structures' },
    });
    fireEvent.click(card('CSCI 61'));
    fireEvent.click(await screen.findByRole('link', { name: 'All courses' }));
    expect(search().value).toBe('data structures');
    expect(await screen.findByText('3 of 70 courses')).toBeTruthy();
  });
});

describe('course page', () => {
  it('shows the details, either/or prerequisites, requirements and what it is a prerequisite for', async () => {
    renderAt('/courses/CSCI%2062');
    expect(await screen.findByRole('heading', { name: 'CSCI 62: Advanced Programming' })).toBeTruthy();
    expect(screen.getByText('4 units')).toBeTruthy();
    const prerequisites = screen.getByText('Prerequisites').closest('[data-slot=card]') as HTMLElement;
    expect(within(prerequisites).getByText(/CSCI 61/).closest('li')?.textContent).toBe('CSCI 61 or CSEN 79');
    expect(within(prerequisites).getByRole('link', { name: 'CSEN 79' }).getAttribute('href')).toBe('/courses/CSEN%2079');
    expect(screen.getByText('Lower-division computer science')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'CSCI 187' }).getAttribute('href')).toBe('/courses/CSCI%20187');
  });

  it('shows whether the course is completed or planned', async () => {
    renderAt('/courses/CSCI%2010');
    expect(await screen.findByText('Completed in Year 1 Fall')).toBeTruthy();
  });

  it('shows a course covered by AP or transfer credit as completed with that credit', async () => {
    renderAt('/courses/MATH%2011');
    expect(await screen.findByText('Completed with credit: AP Calculus AB')).toBeTruthy();
  });

  it('says so for a code that is not offered', async () => {
    renderAt('/courses/FAKE%201');
    expect(await screen.findByRole('heading', { name: 'Course not found' })).toBeTruthy();
    expect(screen.getByText(/No offered course has the code FAKE 1\./)).toBeTruthy();
  });

  it("shows the whole prerequisite chain as a graph, colored by the plan", async () => {
    renderAt('/courses/CSCI%2061');
    const graph = await screen.findByRole('group', { name: 'Prerequisite chain for CSCI 61' });
    expect(within(graph).getByRole('link', { name: 'CSCI 10, completed' }).getAttribute('href')).toBe('/courses/CSCI%2010');
    expect(within(graph).getByRole('link', { name: 'CSCI 60, in your plan' })).toBeTruthy();
    expect(within(graph).getByRole('img', { name: 'CSCI 61, not in your plan, this course' })).toBeTruthy();
  });

  it("has a legend for every status in the graph, and for the page's own course", async () => {
    renderAt('/courses/CSCI%2061');
    const legend = await screen.findByRole('list', { name: 'Legend' });
    expect(within(legend).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'completed',
      'in your plan',
      'failed',
      'not in your plan',
      'CSCI 61, this course',
    ]);
  });

  it('says to scroll sideways when the graph is too wide for the screen', async () => {
    // jsdom has no layout, so the graph is made wider than the space it shows in.
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(500);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    vi.stubGlobal('ResizeObserver', class {
      callback: () => void;
      constructor(callback: () => void) {
        this.callback = callback;
      }
      observe() {
        this.callback();
      }
      disconnect() {}
    });
    renderAt('/courses/CSCI%20183');
    expect(await screen.findByText('Scroll sideways to see the whole chain.')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Prerequisite chain, scrolls sideways' }).tabIndex).toBe(0);
  });

  it('has no graph for a course without prerequisites', async () => {
    renderAt('/courses/CSCI%2010');
    await screen.findByRole('heading', { name: /CSCI 10/ });
    expect(screen.queryByText('Prerequisite chain')).toBeNull();
  });

  it('adds a course to the plan from its page, and only offers it when it is not in the plan', async () => {
    renderAt('/courses/CSCI 61');
    fireEvent.click(await screen.findByRole('button', { name: 'Add to plan' }));
    fireEvent.click(screen.getByRole('button', { name: /^Year 2 Fall/ }));
    expect(await screen.findByText('Planned in Year 2 Fall')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add to plan' })).toBeNull();
  });

  it('links to the course list from a code that is not a course', async () => {
    renderAt('/courses/CSCI 999');
    expect((await screen.findByRole('link', { name: 'Search all courses' })).getAttribute('href')).toBe('/courses');
  });

  it("offers a failed course's retake only in the quarters after it", async () => {
    fakeBackend({ saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [{ code: 'CSCI 61', quarter: 3, status: 'failed' }] } });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/courses/CSCI 61']}>
          <Suspense fallback={<p>Loading…</p>}>
            <PlansProvider student={ACCOUNT}>
              <Routes>
                <Route path="/courses/:code" element={<CoursePage />} />
              </Routes>
            </PlansProvider>
          </Suspense>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Add to plan' }));
    expect(screen.queryByRole('button', { name: /^Year 2 Fall/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Year 2 Winter/ })).toBeTruthy();
  });
});

