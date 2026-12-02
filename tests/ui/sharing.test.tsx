// Keaan Mirchandani
// Tests sharing a read-only link to a plan, and the page someone opens from it.
// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { createQueryClient } from '@/api/queries';
import { fakeBackend } from '../helpers/fakeBackend';
import { planAction, planMenuItem } from '../helpers/menus';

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
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Turn off link' }));
    expect(await dialog().findByText('The link is off.')).toBeTruthy();
    expect(dialog().queryByRole('textbox', { name: 'Share link' })).toBeNull();
    expect(backend.requests).toContain('DELETE /api/me/plans/1/share');
    fireEvent.click(dialog().getByRole('button', { name: 'Done' }));
    expect((await planMenuItem('Share…')).textContent?.trim()).toBe('Share…');
  });

  it('opens from the Share button beside the plan name too, which says when the plan is shared', async () => {
    fakeBackend();
    renderAt('/');
    fireEvent.click(await screen.findByRole('button', { name: 'Share' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Turn on link' }));
    await dialog().findByRole('textbox', { name: 'Share link' });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(await screen.findByRole('button', { name: 'Sharing' })).toBeTruthy();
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

describe('sharing a plan: one request, asking first, and failures', () => {
  const sharePosts = (backend: ReturnType<typeof fakeBackend>) => backend.posts.filter((p) => p.url.endsWith('/share'));
  const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));

  it('turns the link on with one request, without "Getting the link…" in between', async () => {
    const backend = fakeBackend();
    renderAt('/');
    await planAction('Share…');
    fireEvent.click((await screen.findByRole('dialog')) && dialog().getByRole('button', { name: 'Turn on link' }));
    await dialog().findByRole('textbox', { name: 'Share link' });
    await wait(50);
    expect(dialog().queryByText('Getting the link…')).toBeNull();
    expect(sharePosts(backend)).toHaveLength(1);
  });

  it('gets the link of a plan that is already shared once', async () => {
    const backend = fakeBackend({ shared: true });
    renderAt('/');
    await planAction('Sharing…');
    await screen.findByRole('dialog');
    await dialog().findByRole('textbox', { name: 'Share link' });
    await wait(50);
    expect(sharePosts(backend)).toHaveLength(1);
  });

  it('asks before turning the link off, and can keep it on', async () => {
    const backend = fakeBackend({ shared: true });
    renderAt('/');
    await planAction('Sharing…');
    await screen.findByRole('dialog');
    await dialog().findByRole('textbox', { name: 'Share link' });
    fireEvent.click(dialog().getByRole('button', { name: 'Turn off link' }));
    const ask = within(await screen.findByRole('alertdialog'));
    expect(ask.getByRole('heading', { name: 'Turn off the link?' })).toBeTruthy();
    expect(ask.getByText(/can't open it anymore/)).toBeTruthy();
    fireEvent.click(ask.getByRole('button', { name: 'Keep it on' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(backend.requests).not.toContain('DELETE /api/me/plans/1/share');
    expect(dialog().getByRole('textbox', { name: 'Share link' })).toBeTruthy();
  });

  it("says why the link couldn't be turned on", async () => {
    fakeBackend({ shareError: 'The server returned 500' });
    renderAt('/');
    await planAction('Share…');
    fireEvent.click((await screen.findByRole('dialog')) && dialog().getByRole('button', { name: 'Turn on link' }));
    expect(await dialog().findByText("Couldn't turn the link on: The server returned 500")).toBeTruthy();
    expect(dialog().getByText('The link is off.')).toBeTruthy();
  });

  it("says the link couldn't be loaded, not turned on, for a plan that is already shared", async () => {
    fakeBackend({ shared: true, shareError: 'The server returned 500' });
    renderAt('/');
    await planAction('Sharing…');
    await screen.findByRole('dialog');
    expect(await dialog().findByText("Couldn't get the link: The server returned 500")).toBeTruthy();
    expect(dialog().queryByText(/turn the link on/)).toBeNull();
    expect(dialog().getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it("says why the link couldn't be turned off, and keeps it", async () => {
    fakeBackend({ shared: true, stopSharingError: 'The server returned 500' });
    renderAt('/');
    await planAction('Sharing…');
    await screen.findByRole('dialog');
    await dialog().findByRole('textbox', { name: 'Share link' });
    fireEvent.click(dialog().getByRole('button', { name: 'Turn off link' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Turn off link' }));
    expect(await dialog().findByText("Couldn't turn the link off: The server returned 500")).toBeTruthy();
    expect(dialog().getByRole('textbox', { name: 'Share link' })).toBeTruthy();
  });

  it.each([
    ['there is no clipboard (a plain http page)', undefined],
    ['the browser refuses', { writeText: async () => Promise.reject(new Error('Not allowed')) }],
  ])('selects the link to copy by hand when %s', async (_, clipboard) => {
    fakeBackend({ shared: true });
    vi.stubGlobal('navigator', { ...navigator, clipboard });
    renderAt('/');
    await planAction('Sharing…');
    await screen.findByRole('dialog');
    const link = (await dialog().findByRole('textbox', { name: 'Share link' })) as HTMLInputElement;
    fireEvent.click(dialog().getByRole('button', { name: 'Copy link' }));
    expect(await dialog().findByText('Press Ctrl+C (⌘C on a Mac) to copy the link.')).toBeTruthy();
    expect(document.activeElement).toBe(link);
    expect([link.selectionStart, link.selectionEnd]).toEqual([0, link.value.length]);
    expect(dialog().queryByRole('button', { name: 'Copied' })).toBeNull();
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
    // Requirements look the same as on the plan page: blue for covered, green for completed.
    const science = screen.getByText('Natural science (one course)').closest('li') as HTMLElement;
    expect(within(science).getByRole('img', { name: 'Covered by the plan' })).toBeTruthy();
    expect(within(science).getByText('Covered by the plan').className).toMatch(/text-blue/);
    // Nothing on it can change the plan.
    expect(screen.queryByRole('button', { name: /Add|Remove|Rename|Delete|Share|status/ })).toBeNull();
    expect(screen.queryByText('Log in')).toBeNull();
  });

  it('counts choosing an emphasis as a requirement for a plan without one, like the plan page', async () => {
    fakeBackend({ shared: true, programId: null });
    renderAt(`/shared/${TOKEN}`);
    expect(await screen.findByText(/No emphasis chosen/)).toBeTruthy();
    expect(screen.getByText(/^0 of 26 requirements completed/)).toBeTruthy();
  });

  it("names the Core requirement an unlisted course meets", async () => {
    fakeBackend({
      shared: true,
      saved: {
        lastSaved: '2026-11-01T18:00:00.000Z',
        courses: [
          { name: 'PHIL 26: Ethics', units: 4, requirementId: 27, quarter: 0, status: 'planned' },
          { name: 'Dance', units: 2, requirementId: null, quarter: 0, status: 'planned' },
        ],
      },
    });
    renderAt(`/shared/${TOKEN}`);
    const year1 = within(await screen.findByRole('region', { name: 'Year 1' }));
    expect(year1.getByText('Counts toward Core: Ethics')).toBeTruthy();
    expect(year1.getByText('Not in the course list')).toBeTruthy();
  });

  it('says when a quarter is an overload, like the plan page', async () => {
    fakeBackend({
      shared: true,
      saved: {
        lastSaved: '2026-11-01T18:00:00.000Z',
        courses: [
          { code: 'CSCI 10', quarter: 0, status: 'planned' },
          { name: 'Heavy quarter', units: 16, requirementId: null, quarter: 0, status: 'planned' },
        ],
      },
    });
    renderAt(`/shared/${TOKEN}`);
    const year1 = within(await screen.findByRole('region', { name: 'Year 1' }));
    expect(year1.getByText('21 units (overload)')).toBeTruthy();
  });

  it('says so when the link was turned off', async () => {
    fakeBackend({ loggedIn: false });
    renderAt(`/shared/${'f'.repeat(64)}`);
    expect(await screen.findByRole('heading', { name: "This plan isn't shared" })).toBeTruthy();
    expect(screen.getByText(/turned this link off/)).toBeTruthy();
    expect(screen.queryByText(/Couldn't load/)).toBeNull();
  });
});
