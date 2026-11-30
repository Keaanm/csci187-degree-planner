// Keaan Mirchandani
// Tests sharing a read-only link to a plan, and the page someone opens from it.
// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { createQueryClient } from '../src/queries';
import { fakeBackend } from './fakeBackend';
import { planAction, planMenuItem } from './menus';

function renderAt(path: string) {
  window.history.pushState({}, '', path);
  render(
    <QueryClientProvider client={createQueryClient({ retry: 0 })}>
      <App />
    </QueryClientProvider>,
  );
}

const dialog = () => within(screen.getByRole('dialog'));
const TOKEN = 'token1'.padEnd(64, '0');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('sharing a plan', () => {
  it('turns the link on, shows it to copy, and turns it off', async () => {
    const backend = fakeBackend();
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    renderAt('/');
    await planAction('Share…');
    expect((await screen.findByRole('dialog')) && dialog().getByText('The link is off.')).toBeTruthy();
    fireEvent.click(dialog().getByRole('button', { name: 'Turn on link' }));

    const link = (await dialog().findByRole('textbox', { name: 'Share link' })) as HTMLInputElement;
    expect(link.value).toBe(`${window.location.origin}/shared/${TOKEN}`);
    fireEvent.click(dialog().getByRole('button', { name: 'Copy link' }));
    await dialog().findByRole('button', { name: 'Copied' });
    expect(writeText).toHaveBeenCalledWith(link.value);

    fireEvent.click(dialog().getByRole('button', { name: 'Turn off link' }));
    expect(await dialog().findByText('The link is off.')).toBeTruthy();
    expect(dialog().queryByRole('textbox', { name: 'Share link' })).toBeNull();
    expect(backend.requests).toContain('DELETE /api/me/plans/1/share');
    fireEvent.click(dialog().getByRole('button', { name: 'Done' }));
    expect((await planMenuItem('Share…')).textContent?.trim()).toBe('Share…');
  });

  it('shows the same link again for a plan that is already shared', async () => {
    fakeBackend();
    renderAt('/');
    await planAction('Share…');
    fireEvent.click((await screen.findByRole('dialog')) && dialog().getByRole('button', { name: 'Turn on link' }));
    await dialog().findByRole('textbox', { name: 'Share link' });
    fireEvent.click(dialog().getByRole('button', { name: 'Done' }));
    // The menu says the plan is shared.
    await planAction('Sharing…');
    await screen.findByRole('dialog');
    expect(((await dialog().findByRole('textbox', { name: 'Share link' })) as HTMLInputElement).value).toContain(TOKEN);
  });
});

describe('the shared page', () => {
  const saved = {
    lastSaved: '2026-11-01T18:00:00.000Z',
    courses: [
      { code: 'CSCI 10', quarter: 0, status: 'failed' },
      { code: 'CSCI 10', quarter: 1, status: 'completed' },
      { code: 'CHEM 11', quarter: 3, status: 'planned' },
    ],
    credits: [{ kind: 'ap', description: 'AP Calculus BC', units: 8, requirementId: null }],
  };

  it('shows the plan read-only to someone who is not logged in', async () => {
    // The owner turns the link on and logs out; the visitor only has the link.
    const owner = fakeBackend({ saved });
    renderAt('/');
    await planAction('Share…');
    fireEvent.click((await screen.findByRole('dialog')) && dialog().getByRole('button', { name: 'Turn on link' }));
    await dialog().findByRole('textbox', { name: 'Share link' });
    owner.endSession();
    cleanup();

    renderAt(`/shared/${TOKEN}`);
    expect(await screen.findByRole('heading', { name: 'Main plan' })).toBeTruthy();
    expect(screen.getByText(/Software emphasis · Started Fall 2025/)).toBeTruthy();
    const year1 = within(screen.getByRole('region', { name: 'Year 1' }));
    expect(year1.getByRole('img', { name: 'Failed' })).toBeTruthy();
    expect(year1.getByRole('img', { name: 'Completed' })).toBeTruthy();
    expect(screen.getByText('AP Calculus BC')).toBeTruthy();
    expect(screen.getByText(/Finishes Fall 2026 \(Year 2 Fall\)/)).toBeTruthy();
    // Nothing on it can change the plan.
    expect(screen.queryByRole('button', { name: /Add|Remove|Rename|Delete|Share|status/ })).toBeNull();
    expect(screen.queryByText('Log in')).toBeNull();
  });

  it('says so when the link was turned off', async () => {
    fakeBackend({ loggedIn: false });
    renderAt(`/shared/${'f'.repeat(64)}`);
    expect(await screen.findByRole('heading', { name: "This plan isn't shared" })).toBeTruthy();
    expect(screen.getByText(/turned this link off/)).toBeTruthy();
    expect(screen.queryByText(/Couldn't load/)).toBeNull();
  });
});
