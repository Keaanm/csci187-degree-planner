// Keaan Mirchandani
// Tests signing up, logging in and out, and what happens when the session ends.
// @vitest-environment jsdom
import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { createQueryClient } from '@/api/queries';
import { ACCOUNT, PASSWORD, fakeBackend } from '../helpers/fakeBackend';
import { logOut, openMenu } from '../helpers/menus';

beforeAll(() => {
  // cmdk (the course picker) and Radix need these, which jsdom doesn't have.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = () => {};
});

function renderAppAt(path: string) {
  window.history.pushState({}, '', path);
  render(
    <QueryClientProvider client={createQueryClient({ retry: 0 })}>
      <App />
    </QueryClientProvider>,
  );
}

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
// Adds MATH 11 to Year 1 Fall from the requirements panel. It autosaves a second later.
async function editPlan() {
  fireEvent.click(await screen.findByRole('button', { name: 'Add MATH 11 to the plan' }));
  fireEvent.click(screen.getByRole('button', { name: /^Year 1 Fall/ }));
}

const submit = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('accounts', () => {
  it('sends a logged-out student to the login page', async () => {
    fakeBackend({ loggedIn: false });
    renderAppAt('/');
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
    expect(window.location.pathname).toBe('/login');
    expect(screen.queryByText('My Plan')).toBeNull();
  });

  it('keeps the confirmed quarters locked after logging in again', async () => {
    // Log-in's answer has no confirmedThrough; the app loads the student again for it.
    fakeBackend({
      loggedIn: false,
      confirmedThrough: 0,
      saved: {
        lastSaved: '2026-11-01T18:00:00.000Z',
        courses: [
          { code: 'CSCI 10', quarter: 0, status: 'completed' },
          { code: 'CSCI 60', quarter: 1, status: 'planned' },
        ],
      },
    });
    renderAppAt('/login');
    await screen.findByRole('heading', { name: 'Log in' });
    type('Email', ACCOUNT.email);
    type('Password', PASSWORD);
    submit('Log in');
    // Year 1 Fall stays confirmed: only the quarters after it are asked about.
    expect(await screen.findByText(/^Year 1 Winter to /)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a course to Year 1 Fall' })).toBeNull();
  });

  it('logs in and shows the plan, with an account menu that has the email and Log out', async () => {
    fakeBackend({ loggedIn: false });
    renderAppAt('/login');
    await screen.findByRole('heading', { name: 'Log in' });
    type('Email', ACCOUNT.email);
    type('Password', PASSWORD);
    submit('Log in');
    expect(await screen.findByRole('heading', { name: 'My Plan' })).toBeTruthy();
    const account = screen.getByRole('button', { name: `Account: ${ACCOUNT.email}` });
    expect(account.textContent).toBe(ACCOUNT.email.charAt(0).toUpperCase());
    const menu = await openMenu(account);
    expect(within(menu).getByText(ACCOUNT.email)).toBeTruthy();
    expect(within(menu).getByText('Started Fall 2025')).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'Log out' })).toBeTruthy();
    expect(window.location.pathname).toBe('/');
  });

  it('goes back to the page the student asked for after logging in', async () => {
    fakeBackend({ loggedIn: false });
    renderAppAt('/courses?q=data');
    await screen.findByRole('heading', { name: 'Log in' });
    type('Email', ACCOUNT.email);
    type('Password', PASSWORD);
    submit('Log in');
    await waitFor(() => expect(window.location.pathname).toBe('/courses'));
    expect(window.location.search).toBe('?q=data');
  });

  it("shows the server's message for a wrong password and stays on the login page", async () => {
    fakeBackend({ loggedIn: false });
    renderAppAt('/login');
    await screen.findByRole('heading', { name: 'Log in' });
    type('Email', ACCOUNT.email);
    type('Password', 'wrong password');
    submit('Log in');
    expect(await screen.findByText('Wrong email or password')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeTruthy();
  });

  it('signs up with the email, password and the fall the student started', async () => {
    const backend = fakeBackend({ loggedIn: false });
    renderAppAt('/signup');
    await screen.findByRole('heading', { name: 'Create an account' });
    type('Email', 'ben@scu.edu');
    type('Password', 'a long password');
    type('First quarter at SCU', '2025');
    submit('Create account');
    expect(await screen.findByRole('heading', { name: 'My Plan' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Account: ben@scu.edu' })).toBeTruthy();
    expect(backend.posts).toEqual([
      { url: '/api/signup', body: { email: 'ben@scu.edu', password: 'a long password', startYear: 2025 } },
    ]);
  });

  it('points out empty log-in fields without asking the server', async () => {
    const backend = fakeBackend({ loggedIn: false });
    renderAppAt('/login');
    await screen.findByRole('heading', { name: 'Log in' });
    submit('Log in');
    expect(await screen.findByText('Enter your email')).toBeTruthy();
    expect(screen.getByText('Enter your password')).toBeTruthy();
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');
    expect(backend.posts).toEqual([]);
    type('Email', ACCOUNT.email);
    expect(screen.queryByText('Enter your email')).toBeNull();
  });

  it('points out every sign-up problem at once, before asking the server', async () => {
    const backend = fakeBackend({ loggedIn: false });
    renderAppAt('/signup');
    await screen.findByRole('heading', { name: 'Create an account' });
    submit('Create account');
    expect(await screen.findByText('Enter your email')).toBeTruthy();
    expect(screen.getByText('Use at least 8 characters')).toBeTruthy();
    expect(screen.getByText('Choose the quarter you started at SCU')).toBeTruthy();
    type('Email', 'ben');
    expect(screen.getByText('Enter an email like name@scu.edu')).toBeTruthy();
    expect(backend.posts).toEqual([]);
  });

  it('moves focus to the first field with a problem', async () => {
    fakeBackend({ loggedIn: false });
    renderAppAt('/signup');
    await screen.findByRole('heading', { name: 'Create an account' });
    type('Email', 'ben@scu.edu');
    submit('Create account');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Password')));
    type('Password', 'a long password');
    submit('Create account');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('First quarter at SCU')));
  });

  it.each([
    ['before fall starts', new Date(2026, 2, 1), 2026],
    ['once fall has started', new Date(2026, 9, 1), 2027],
  ])('offers the coming fall and the 8 before it, %s', async (_, today, comingFall) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(today);
      fakeBackend({ loggedIn: false });
      renderAppAt('/signup');
      await screen.findByRole('heading', { name: 'Create an account' });
      const choices = within(screen.getByLabelText('First quarter at SCU'))
        .getAllByRole('option')
        .map((o) => o.textContent)
        .filter((t) => t !== 'Choose…');
      expect(choices).toEqual(Array.from({ length: 9 }, (_, i) => `Fall ${comingFall - i}`));
    } finally {
      vi.useRealTimers();
    }
  });

  it('moves focus to the first empty log-in field', async () => {
    fakeBackend({ loggedIn: false });
    renderAppAt('/login');
    await screen.findByRole('heading', { name: 'Log in' });
    submit('Log in');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Email')));
  });

  it('asks for the start quarter before sending a sign-up', async () => {
    const backend = fakeBackend({ loggedIn: false });
    renderAppAt('/signup');
    await screen.findByRole('heading', { name: 'Create an account' });
    type('Email', 'ben@scu.edu');
    type('Password', 'a long password');
    submit('Create account');
    expect(await screen.findByText('Choose the quarter you started at SCU')).toBeTruthy();
    expect(backend.posts).toEqual([]);
  });

  it("shows the server's message when the email already has an account", async () => {
    fakeBackend({ loggedIn: false });
    renderAppAt('/signup');
    await screen.findByRole('heading', { name: 'Create an account' });
    type('Email', ACCOUNT.email);
    type('Password', 'a long password');
    type('First quarter at SCU', '2025');
    submit('Create account');
    expect(await screen.findByText('An account with that email already exists')).toBeTruthy();
  });

  it('links between the login and sign-up pages', async () => {
    fakeBackend({ loggedIn: false });
    renderAppAt('/login');
    fireEvent.click(await screen.findByRole('link', { name: 'Create an account' }));
    expect(await screen.findByRole('heading', { name: 'Create an account' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Log in' }));
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
  });

  it('sends a logged-in student away from the login page', async () => {
    fakeBackend();
    renderAppAt('/login');
    expect(await screen.findByRole('heading', { name: 'My Plan' })).toBeTruthy();
    expect(window.location.pathname).toBe('/');
  });

  it("says why it couldn't log out, below the header, until dismissed", async () => {
    fakeBackend({ logOutError: 'The server returned 500' });
    renderAppAt('/');
    await logOut();
    const alert = (await screen.findByText("Couldn't log out")).closest('[role=alert]') as HTMLElement;
    expect(alert.textContent).toContain("The server returned 500. You're still logged in.");
    // It floats below the header instead of squeezing the navigation on a phone.
    expect(alert.closest('nav')).toBeNull();
    expect(screen.getByRole('heading', { name: 'My Plan' })).toBeTruthy();
    fireEvent.click(within(alert).getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(screen.queryByText(/Couldn't log out/)).toBeNull());
  });

  it('logs out straight away when everything is saved', async () => {
    const backend = fakeBackend();
    renderAppAt('/');
    await logOut();
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
    expect(backend.posts).toEqual([{ url: '/api/logout', body: undefined }]);
  });

  it('asks before logging out while changes are saving, then logs out once they save', async () => {
    const backend = fakeBackend();
    renderAppAt('/');
    await editPlan();
    await logOut();
    expect(await screen.findByRole('heading', { name: 'Your changes are still saving' })).toBeTruthy();
    // The autosave finishes, and only then does it log out.
    expect(await screen.findByRole('heading', { name: 'Log in' }, { timeout: 3000 })).toBeTruthy();
    expect(backend).toHaveLength(1);
    expect(backend.posts).toEqual([{ url: '/api/logout', body: undefined }]);
  });

  it('can log out right away and lose the unsaved changes', async () => {
    const backend = fakeBackend();
    renderAppAt('/');
    await editPlan();
    await logOut();
    fireEvent.click(await screen.findByRole('button', { name: 'Log out now' }));
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
    expect(backend).toHaveLength(0);
  });

  it('stays logged in when the student chooses to', async () => {
    const backend = fakeBackend();
    renderAppAt('/');
    await editPlan();
    await logOut();
    fireEvent.click(await screen.findByRole('button', { name: 'Stay logged in' }));
    await screen.findByText(/^Saved /, {}, { timeout: 3000 });
    expect(screen.getByRole('heading', { name: 'My Plan' })).toBeTruthy();
    expect(backend.posts).toEqual([]);
  });

  it('warns that the changes will be lost when they failed to save', async () => {
    fakeBackend({ saveError: 'The server returned 500' });
    renderAppAt('/');
    await editPlan();
    await screen.findByText(/Couldn't save/, {}, { timeout: 3000 });
    await logOut();
    expect(await screen.findByRole('heading', { name: 'Log out without saving?' })).toBeTruthy();
  });

  it("doesn't send the next student to the last student's page after a logout", async () => {
    fakeBackend();
    renderAppAt('/courses');
    await logOut();
    await screen.findByRole('heading', { name: 'Log in' });
    type('Email', ACCOUNT.email);
    type('Password', PASSWORD);
    submit('Log in');
    await screen.findByRole('heading', { name: 'My Plan' });
    expect(window.location.pathname).toBe('/');
  });

  it('goes back to the page the student asked for after signing up instead', async () => {
    fakeBackend({ loggedIn: false });
    renderAppAt('/courses');
    fireEvent.click(await screen.findByRole('link', { name: 'Create an account' }));
    await screen.findByRole('heading', { name: 'Create an account' });
    type('Email', 'ben@scu.edu');
    type('Password', 'a long password');
    type('First quarter at SCU', '2025');
    submit('Create account');
    await waitFor(() => expect(window.location.pathname).toBe('/courses'));
  });

  it('explains why the student is back at the login page when the session ends', async () => {
    const backend = fakeBackend();
    renderAppAt('/');
    await screen.findByRole('heading', { name: 'My Plan' });
    backend.endSession();
    await editPlan();
    // The autosave gets a 401.
    expect(await screen.findByRole('heading', { name: 'Log in' }, { timeout: 3000 })).toBeTruthy();
    expect(screen.getByText(/You were logged out because your session ended/)).toBeTruthy();
  });

  it('goes to the login page when the plan fails to load with a 401', async () => {
    const backend = fakeBackend();
    backend.endSession();
    // /api/me still says logged in (cached as the session ended between the two requests).
    backend.meStillLoggedIn = true;
    renderAppAt('/');
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
    expect(screen.getByText(/You were logged out because your session ended/)).toBeTruthy();
  });

  it("doesn't show the last student's plan to the next one", async () => {
    fakeBackend({ saved: { lastSaved: '2026-11-01T18:00:00.000Z', courses: [{ code: 'CSCI 10', quarter: 0, status: 'planned' }] } });
    renderAppAt('/');
    expect(within(await screen.findByRole('region', { name: 'Year 1' })).getByText('CSCI 10')).toBeTruthy();
    await logOut();
    await screen.findByRole('link', { name: 'Create an account' });

    // A different student, on the same browser, with no saved plan of their own.
    fireEvent.click(screen.getByRole('link', { name: 'Create an account' }));
    await screen.findByRole('heading', { name: 'Create an account' });
    type('Email', 'ben@scu.edu');
    type('Password', 'a long password');
    type('First quarter at SCU', '2025');
    submit('Create account');
    expect(await screen.findByText(/Start by adding the courses you've already taken/)).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Year 1' })).queryByText('CSCI 10')).toBeNull();
    expect(screen.queryByText(/You were logged out/)).toBeNull();
  });
});

describe('another tab changing the session', () => {
  // As when the student comes back to this tab from another one.
  const comeBack = () =>
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
  const saved = { lastSaved: '2026-11-01T18:00:00.000Z', courses: [{ code: 'CSCI 10', quarter: 0, status: 'completed' }] };

  afterEach(() => focusManager.setFocused(undefined));

  it("goes to the login page instead of showing another student's plans under this name", async () => {
    const backend = fakeBackend({ saved });
    renderAppAt('/');
    await within(await screen.findByRole('region', { name: 'Year 1' })).findByText('CSCI 10');
    backend.logInAs('ben@scu.edu');
    const before = backend.requests.length;
    comeBack();
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
    expect(screen.getByText(/You were logged out because your session ended/)).toBeTruthy();
    // The student is checked first, so the plans aren't loaded for the wrong one.
    expect(backend.requests.slice(before)).toEqual(['GET /api/me']);
  });

  it('goes to the login page when the student logged out in another tab', async () => {
    const backend = fakeBackend({ saved });
    renderAppAt('/');
    await screen.findByRole('heading', { name: 'My Plan' });
    backend.endSession();
    comeBack();
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
    expect(screen.getByText(/You were logged out because your session ended/)).toBeTruthy();
  });

  it('locks quarters confirmed in another tab', async () => {
    const backend = fakeBackend({ saved });
    renderAppAt('/');
    const fall = within(await screen.findByRole('region', { name: 'Year 1' }));
    expect(await fall.findByRole('button', { name: 'Remove CSCI 10 from Year 1 Fall' })).toBeTruthy();
    backend.setConfirmedThrough(0);
    comeBack();
    await waitFor(() => expect(fall.queryByRole('button', { name: 'Remove CSCI 10 from Year 1 Fall' })).toBeNull());
    expect(screen.getByRole('heading', { name: 'My Plan' })).toBeTruthy();
  });

  it("takes back Undo once another tab confirms the quarter, since it can't change now", async () => {
    const backend = fakeBackend({ saved });
    renderAppAt('/');
    const year1 = within(await screen.findByRole('region', { name: 'Year 1' }));
    fireEvent.click(await year1.findByRole('button', { name: 'Remove CSCI 10 from Year 1 Fall' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove course' }));
    expect(await year1.findByRole('button', { name: 'Undo' })).toBeTruthy();
    // Saved first, so the confirmed past the server sends back is this plan's, unchanged.
    expect(await screen.findByText(/^Saved /, {}, { timeout: 3000 })).toBeTruthy();
    backend.setConfirmedThrough(0);
    comeBack();
    await waitFor(() => expect(year1.queryByRole('button', { name: 'Undo' })).toBeNull());
  });

  it('takes the confirmed past from the server when another tab confirms during an unsaved edit', async () => {
    const backend = fakeBackend({ saved, saveFailures: 1 });
    renderAppAt('/');
    const fall = within(await screen.findByRole('region', { name: 'Year 1' }));
    // An edit to Year 1 Fall that fails to save, say while offline...
    fireEvent.click(await fall.findByRole('button', { name: 'Remove CSCI 10 from Year 1 Fall' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove course' }));
    expect(await screen.findByText(/Couldn't save/, {}, { timeout: 3000 })).toBeTruthy();
    // ...then another tab confirms Year 1 Fall. The server now refuses any change to its
    // courses, so the edit gives way to the server's past instead of failing forever.
    backend.setConfirmedThrough(0);
    comeBack();
    expect(await fall.findByText('CSCI 10')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(/Couldn't save/)).toBeNull());
    // Nothing is left to save: the plan matches the server again.
    expect(screen.queryByText('Unsaved changes')).toBeNull();
  });

  it('stays on the plan and reloads the plan list when the same student is still logged in', async () => {
    const backend = fakeBackend({ saved });
    renderAppAt('/');
    await screen.findByRole('heading', { name: 'My Plan' });
    const before = backend.requests.length;
    comeBack();
    await waitFor(() => expect(backend.requests.slice(before)).toEqual(['GET /api/me', 'GET /api/me/plans']));
    expect(screen.getByRole('heading', { name: 'My Plan' })).toBeTruthy();
  });
});
