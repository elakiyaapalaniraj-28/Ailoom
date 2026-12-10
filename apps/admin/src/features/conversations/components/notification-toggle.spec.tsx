// SPDX-License-Identifier: AGPL-3.0-only
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { strings } from '@/strings';
import { renderWithQuery } from '@/test/render';

import { NotificationToggle } from './notification-toggle';

const OPT_IN_KEY = 'ailoom:needs-human-notifications';

class FakeNotification {
  static permission: NotificationPermission = 'granted';
  static requestPermission = vi.fn<() => Promise<NotificationPermission>>();

  constructor(
    public title: string,
    public options?: NotificationOptions,
  ) {}
}

function toggle(): HTMLInputElement {
  const element = screen.getByRole('checkbox', { name: strings.conversations.notifications });
  return element as HTMLInputElement;
}

beforeEach(() => {
  localStorage.clear();
  FakeNotification.permission = 'granted';
  FakeNotification.requestPermission = vi.fn(() => {
    FakeNotification.permission = 'granted';
    return Promise.resolve<NotificationPermission>('granted');
  });
  vi.stubGlobal('Notification', FakeNotification);
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('NotificationToggle', () => {
  it('starts checked from the saved opt-in and asks for no permission on mount', () => {
    localStorage.setItem(OPT_IN_KEY, '1');

    renderWithQuery(<NotificationToggle />);

    expect(toggle()).toBeChecked();
    expect(FakeNotification.requestPermission).not.toHaveBeenCalled();
  });

  it('starts unchecked without the saved opt-in and asks for no permission on mount', () => {
    renderWithQuery(<NotificationToggle />);

    expect(toggle()).not.toBeChecked();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(FakeNotification.requestPermission).not.toHaveBeenCalled();
  });

  it('stays checked after an enable click when permission is already granted', async () => {
    renderWithQuery(<NotificationToggle />);

    await userEvent.click(toggle());

    await waitFor(() => expect(toggle()).toBeChecked());
    expect(localStorage.getItem(OPT_IN_KEY)).toBe('1');
    expect(FakeNotification.requestPermission).not.toHaveBeenCalled();
  });

  it('asks once on an explicit enable click when the browser has not decided yet', async () => {
    FakeNotification.permission = 'default';
    renderWithQuery(<NotificationToggle />);

    await userEvent.click(toggle());

    await waitFor(() => expect(toggle()).toBeChecked());
    expect(FakeNotification.requestPermission).toHaveBeenCalledOnce();
  });

  it('stays unchecked and shows the blocked hint when permission is denied', async () => {
    FakeNotification.permission = 'default';
    FakeNotification.requestPermission = vi.fn(() =>
      Promise.resolve<NotificationPermission>('denied'),
    );
    renderWithQuery(<NotificationToggle />);

    await userEvent.click(toggle());

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        strings.conversations.notificationsBlocked,
      ),
    );
    expect(toggle()).not.toBeChecked();
    expect(localStorage.getItem(OPT_IN_KEY)).toBeNull();
  });

  it('stays unchecked and shows the blocked hint when the browser has no Notification API', async () => {
    vi.stubGlobal('Notification', undefined);
    renderWithQuery(<NotificationToggle />);

    await userEvent.click(toggle());

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        strings.conversations.notificationsBlocked,
      ),
    );
    expect(toggle()).not.toBeChecked();
  });

  it('clears the opt-in on an off click without asking for permission again', async () => {
    localStorage.setItem(OPT_IN_KEY, '1');
    renderWithQuery(<NotificationToggle />);

    await userEvent.click(toggle());

    expect(toggle()).not.toBeChecked();
    expect(localStorage.getItem(OPT_IN_KEY)).toBeNull();
    expect(FakeNotification.requestPermission).not.toHaveBeenCalled();
  });
});
