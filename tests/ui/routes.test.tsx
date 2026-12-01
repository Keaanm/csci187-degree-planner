// Keaan Mirchandani
// Tests addresses the app doesn't have, and loading failures on the first visit.
// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { createQueryClient } from '@/api/queries';
import { fakeBackend } from '../helpers/fakeBackend';

function renderAt(path: string) {
  window.history.pushState({}, '', path);
  render(
    <QueryClientProvider client={createQueryClient({ retry: 0 })}>
      <App />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('unknown addresses', () => {
  it('says the page was not found, with a link back to My Plan', async () => {
    fakeBackend();
    renderAt('/nope');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeTruthy();
    // The header stays, so the student can still get around.
    expect(screen.getByRole('link', { name: 'Courses' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Go to My Plan' }));
    expect(await screen.findByRole('heading', { name: 'My Plan' })).toBeTruthy();
    expect(window.location.pathname).toBe('/');
  });

  it('sends a logged-out visitor at an unknown address to the login page', async () => {
    fakeBackend({ loggedIn: false });
    renderAt('/nope');
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
  });

  it.each(['/shared/', '/shared/a/b'])('says %s is not a shared plan instead of a blank page', async (path) => {
    fakeBackend({ loggedIn: false });
    renderAt(path);
    expect(await screen.findByRole('heading', { name: "This plan isn't shared" })).toBeTruthy();
  });
});

describe('loading fails', () => {
  it("says the page couldn't load, in words for students, and loads it on Try again", async () => {
    fakeBackend({ coursesFailures: 1 });
    renderAt('/');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain("Couldn't load this page");
    expect(alert.textContent).toContain("The server can't be reached (502)");
    expect(alert.textContent).not.toMatch(/backend/i);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'My Plan' })).toBeTruthy();
  });
});
