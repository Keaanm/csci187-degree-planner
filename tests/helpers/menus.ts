// Keaan Mirchandani
// Helpers for the app's menus (shadcn's DropdownMenu), which open from the keyboard in
// jsdom since it has no pointer events.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';

// Opens the menu on `trigger` and returns the open menu.
export async function openMenu(trigger: HTMLElement): Promise<HTMLElement> {
  fireEvent.keyDown(trigger, { key: 'Enter' });
  return screen.findByRole('menu');
}

async function closeMenu(menu: HTMLElement) {
  fireEvent.keyDown(menu, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
}

// The plan menu's button, named "Plan: <open plan>".
export const planButton = () => screen.findByRole('button', { name: /^Plan: / });

export async function currentPlan(): Promise<string> {
  return (await planButton()).getAttribute('aria-label')!.replace(/^Plan: /, '');
}

export async function planNames(): Promise<string[]> {
  const menu = await openMenu(await planButton());
  const names = within(menu)
    .getAllByRole('menuitemradio')
    .map((item) => item.textContent!.replace(/Shared$/, ''));
  await closeMenu(menu);
  return names;
}

export async function openPlan(name: string) {
  const menu = await openMenu(await planButton());
  fireEvent.click(within(menu).getByRole('menuitemradio', { name: new RegExp(`^${escape(name)}(Shared)?$`) }));
}

// Chooses "New plan…", "Rename…", "Share…"/"Sharing…" or "Delete…" from the plan menu.
export async function planAction(name: string) {
  const menu = await openMenu(await planButton());
  fireEvent.click(within(menu).getByRole('menuitem', { name: new RegExp(`^${escape(name)}`) }));
}

// The plan menu's item, to check whether it's turned off.
export async function planMenuItem(name: string): Promise<HTMLElement> {
  return within(await openMenu(await planButton())).getByRole('menuitem', { name: new RegExp(`^${escape(name)}`) });
}

// Sets a course's status with its status menu. `scope` narrows it to one year or quarter.
export async function setStatus(code: string, status: 'Planned' | 'Completed' | 'Failed', scope?: HTMLElement) {
  const trigger = (scope ? within(scope) : screen).getByRole('button', { name: new RegExp(`^${escape(code)} status: `) });
  const menu = await openMenu(trigger);
  fireEvent.click(within(menu).getByRole('menuitemradio', { name: status }));
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Chooses "Log out" from the account menu (the avatar).
export async function logOut() {
  const menu = await openMenu(await screen.findByRole('button', { name: /^Account: / }));
  fireEvent.click(within(menu).getByRole('menuitem', { name: 'Log out' }));
}
