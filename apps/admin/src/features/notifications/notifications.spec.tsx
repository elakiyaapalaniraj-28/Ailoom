// SPDX-License-Identifier: AGPL-3.0-only
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  useNotifications: vi.fn(),
  useMarkNotificationRead: vi.fn(),
  useMarkAllNotificationsRead: vi.fn(),
  useNotificationPreferences: vi.fn(),
  useSaveNotificationPreferences: vi.fn(),
  fetchNextPage: vi.fn(),
  markRead: { mutateAsync: vi.fn() },
  markAll: { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false },
  save: {
    mutateAsync: vi.fn(),
    mutate: vi.fn((_preferences: unknown, options: { onSuccess: () => void }) => {
      options.onSuccess();
    }),
    isPending: false,
    isError: false,
  },
}));

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('./api', () => ({
  useNotifications: mocks.useNotifications,
  useMarkNotificationRead: mocks.useMarkNotificationRead,
  useMarkAllNotificationsRead: mocks.useMarkAllNotificationsRead,
  useNotificationPreferences: mocks.useNotificationPreferences,
  useSaveNotificationPreferences: mocks.useSaveNotificationPreferences,
}));

import { strings } from '@/strings';
import { apiError, mockApi } from '@/test/fetch';
import { renderWithQuery } from '@/test/render';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_TYPES,
  type NotificationDto,
  type NotificationPreferencesDto,
} from '@app/shared';

import { NotificationBell } from './notification-bell';
import { PreferencesForm } from './preferences-form';

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';

function notification(overrides: Partial<NotificationDto> = {}): NotificationDto {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    type: 'conversation_assigned',
    payload: {
      conversationId: '33333333-3333-4333-8333-333333333333',
      title: 'Conversation assigned',
      body: 'A conversation was assigned to you.',
    },
    readAt: null,
    createdAt: new Date(Date.now() - 60_000).toISOString(),
    ...overrides,
  };
}

function page(unreadCount: number, data = [notification()], nextCursor: string | null = null) {
  return { data, nextCursor, unreadCount };
}

function queryResult(pages: ReturnType<typeof page>[], overrides: Record<string, unknown> = {}) {
  return {
    data: { pages, pageParams: pages.map(() => undefined) },
    isPending: false,
    isError: false,
    isFetchNextPageError: false,
    isFetchingNextPage: false,
    hasNextPage: pages.at(-1)?.nextCursor !== null,
    fetchNextPage: mocks.fetchNextPage,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.markRead.mutateAsync.mockResolvedValue(notification({ readAt: new Date().toISOString() }));
  mocks.markAll.mutate = vi.fn();
  mocks.markAll.mutateAsync = vi.fn().mockResolvedValue({ updated: 1 });
  mocks.save.mutate.mockImplementation((_preferences, options) => {
    options.onSuccess();
  });
  mocks.useNotifications.mockReturnValue(queryResult([page(1)]));
  mocks.useMarkNotificationRead.mockReturnValue(mocks.markRead);
  mocks.useMarkAllNotificationsRead.mockReturnValue(mocks.markAll);
  const defaults = DEFAULT_NOTIFICATION_PREFERENCES.agent;
  mocks.useNotificationPreferences.mockReturnValue({
    data: defaults,
    isPending: false,
    isError: false,
  });
  mocks.useSaveNotificationPreferences.mockReturnValue(mocks.save);
});

describe('NotificationBell', () => {
  it('shows the unread count capped at 99+', () => {
    mocks.useNotifications.mockReturnValue(queryResult([page(140)]));
    renderWithQuery(<NotificationBell workspaceId={WORKSPACE_ID} />);

    expect(screen.getByText('99+')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Notifications, 140 unread' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('opens the list, marks an item read, and navigates to its conversation', async () => {
    const user = userEvent.setup();
    renderWithQuery(<NotificationBell workspaceId={WORKSPACE_ID} />);

    const trigger = screen.getByRole('button', { name: 'Notifications, 1 unread' });
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('A conversation was assigned to you.')).toBeInTheDocument();
    expect(screen.getByText(/minute ago/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Conversation assigned/ }));

    await waitFor(() => {
      expect(mocks.markRead.mutateAsync).toHaveBeenCalledWith(notification().id);
    });
    expect(mocks.navigate).toHaveBeenCalledWith({
      to: '/w/$workspaceId/conversations/$conversationId',
      params: {
        workspaceId: WORKSPACE_ID,
        conversationId: '33333333-3333-4333-8333-333333333333',
      },
    });
  });

  it('marks all read and returns focus to the bell after Escape', async () => {
    const user = userEvent.setup();
    renderWithQuery(<NotificationBell workspaceId={WORKSPACE_ID} />);
    const trigger = screen.getByRole('button', { name: 'Notifications, 1 unread' });
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: /Mark all read/ }));
    expect(mocks.markAll.mutateAsync).toHaveBeenCalledOnce();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('announces a failed mark-all-read and recovers on retry', async () => {
    const user = userEvent.setup();
    mocks.markAll.mutateAsync
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce({ updated: 1 });
    renderWithQuery(<NotificationBell workspaceId={WORKSPACE_ID} />);
    await user.click(screen.getByRole('button', { name: 'Notifications, 1 unread' }));
    await user.click(screen.getByRole('button', { name: /Mark all read/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      strings.notifications.markAllReadError,
    );
    // The unread count is not optimistically cleared while the request failed.
    expect(screen.getByRole('button', { name: 'Notifications, 1 unread' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Mark all read/ }));
    expect(mocks.markAll.mutateAsync).toHaveBeenCalledTimes(2);
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  it('retries a failed mark-all-read API request and refreshes the unread list', async () => {
    const user = userEvent.setup();
    const newest = notification({
      id: '22222222-2222-4222-8222-222222222221',
      payload: {
        conversationId: '33333333-3333-4333-8333-333333333333',
        title: 'Newest notification',
        body: 'Newest item.',
      },
    });
    const older = notification({
      id: '22222222-2222-4222-8222-222222222222',
      payload: {
        conversationId: '33333333-3333-4333-8333-333333333333',
        title: 'Older notification',
        body: 'Older item.',
      },
    });
    let listRequests = 0;
    let markAllRequests = 0;
    const calls = mockApi({
      [`GET /api/v1/workspaces/${WORKSPACE_ID}/notifications`]: () => {
        listRequests += 1;
        const items =
          listRequests === 1
            ? [newest, older]
            : [
                { ...newest, readAt: '2026-01-02T00:00:00.000Z' },
                { ...older, readAt: '2026-01-02T00:00:00.000Z' },
              ];
        return [200, page(listRequests === 1 ? 2 : 0, items)];
      },
      [`POST /api/v1/workspaces/${WORKSPACE_ID}/notifications/read-all`]: () => {
        markAllRequests += 1;
        return markAllRequests === 1
          ? [503, apiError('notification_update_failed')]
          : [200, { updated: 2 }];
      },
    });
    const actualApi = await vi.importActual<typeof import('./api')>('./api');
    mocks.useNotifications.mockImplementation(actualApi.useNotifications);
    mocks.useMarkAllNotificationsRead.mockImplementation(actualApi.useMarkAllNotificationsRead);
    renderWithQuery(<NotificationBell workspaceId={WORKSPACE_ID} />);

    const trigger = await screen.findByRole('button', { name: 'Notifications, 2 unread' });
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: strings.notifications.markAllRead }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      strings.notifications.markAllReadError,
    );
    expect(screen.getByRole('button', { name: 'Notifications, 2 unread' })).toBeInTheDocument();
    expect(screen.getByText('Newest notification')).toBeInTheDocument();
    expect(listRequests).toBe(1);

    await user.click(screen.getByRole('button', { name: strings.notifications.markAllRead }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByText('Newest notification')).toBeInTheDocument();
      expect(screen.getByText('Older notification')).toBeInTheDocument();
    });
    expect(listRequests).toBe(2);
    expect(markAllRequests).toBe(2);
    expect(calls.filter((call) => call.method === 'POST').map((call) => call.url)).toEqual([
      `/api/v1/workspaces/${WORKSPACE_ID}/notifications/read-all`,
      `/api/v1/workspaces/${WORKSPACE_ID}/notifications/read-all`,
    ]);
  });

  it('navigates correction notifications to the suggestions queue', async () => {
    const user = userEvent.setup();
    const item = notification({
      type: 'suggestion_created',
      payload: {
        suggestionId: '44444444-4444-4444-8444-444444444444',
        title: 'Correction needs review',
        body: 'An agent submitted a correction.',
      },
    });
    mocks.useNotifications.mockReturnValue(queryResult([page(1, [item])]));
    renderWithQuery(<NotificationBell workspaceId={WORKSPACE_ID} />);
    await user.click(screen.getByRole('button', { name: 'Notifications, 1 unread' }));
    await user.click(screen.getByRole('button', { name: /Correction needs review/ }));

    expect(mocks.navigate).toHaveBeenCalledWith({
      to: '/w/$workspaceId/knowledge/suggestions',
      params: { workspaceId: WORKSPACE_ID },
    });
  });

  it('loads older pages without duplicates, hides the control at end of list, and prevents concurrent loads', async () => {
    const user = userEvent.setup();
    const first = notification({
      id: '22222222-2222-4222-8222-222222222221',
      payload: {
        conversationId: '33333333-3333-4333-8333-333333333333',
        title: 'Newest notification',
        body: 'First page item.',
      },
    });
    const second = notification({
      id: '22222222-2222-4222-8222-222222222222',
      payload: {
        conversationId: '33333333-3333-4333-8333-333333333333',
        title: 'Older notification',
        body: 'Second page item.',
      },
    });

    mocks.useNotifications.mockReturnValue(queryResult([page(1, [first], 'cursor-1')]));
    const { rerender, queryClient } = renderWithQuery(
      <NotificationBell workspaceId={WORKSPACE_ID} />,
    );
    await user.click(screen.getByRole('button', { name: 'Notifications, 1 unread' }));

    const loadOlder = screen.getByRole('button', { name: strings.notifications.loadOlder });
    await user.click(loadOlder);
    expect(mocks.fetchNextPage).toHaveBeenCalledOnce();

    mocks.useNotifications.mockReturnValue(
      queryResult([page(1, [first], 'cursor-1')], { isFetchingNextPage: true }),
    );
    rerender(
      <QueryClientProvider client={queryClient}>
        <NotificationBell workspaceId={WORKSPACE_ID} />
      </QueryClientProvider>,
    );
    const loadingBtn = screen.getByRole('button', { name: strings.notifications.loadingOlder });
    expect(loadingBtn).toBeDisabled();

    mocks.useNotifications.mockReturnValue(
      queryResult([page(1, [first], 'cursor-1'), page(1, [first, second], null)]),
    );
    rerender(
      <QueryClientProvider client={queryClient}>
        <NotificationBell workspaceId={WORKSPACE_ID} />
      </QueryClientProvider>,
    );

    expect(screen.getAllByText('Newest notification')).toHaveLength(1);
    expect(screen.getByText('Older notification')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.notifications.loadOlder })).toBeNull();
  });

  it('announces a failed later-page request and allows retry without losing loaded items', async () => {
    const user = userEvent.setup();
    const first = notification({
      payload: {
        conversationId: '33333333-3333-4333-8333-333333333333',
        title: 'Loaded notification',
        body: 'Still visible on error.',
      },
    });

    mocks.useNotifications.mockReturnValue(
      queryResult([page(1, [first], 'cursor-1')], { isFetchNextPageError: true }),
    );
    renderWithQuery(<NotificationBell workspaceId={WORKSPACE_ID} />);
    await user.click(screen.getByRole('button', { name: 'Notifications, 1 unread' }));

    expect(screen.getByText('Loaded notification')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(strings.notifications.loadOlderError);
    await user.click(screen.getByRole('button', { name: strings.notifications.retryOlder }));
    expect(mocks.fetchNextPage).toHaveBeenCalledOnce();
  });

  it('requests limit=30 and passes cursor only when provided', async () => {
    const { fetchNotifications } = await vi.importActual<typeof import('./api')>('./api');
    const calls = mockApi({
      [`GET /api/v1/workspaces/${WORKSPACE_ID}/notifications`]: [200, page(0, [])],
    });

    await fetchNotifications(WORKSPACE_ID);
    await fetchNotifications(WORKSPACE_ID, 'cursor-2');

    expect(calls.map((c) => c.url)).toEqual([
      `/api/v1/workspaces/${WORKSPACE_ID}/notifications?limit=30`,
      `/api/v1/workspaces/${WORKSPACE_ID}/notifications?limit=30&cursor=cursor-2`,
    ]);
  });
});

describe('PreferencesForm', () => {
  it('shows role defaults and saves updated channel preferences', async () => {
    const user = userEvent.setup();
    const defaults = DEFAULT_NOTIFICATION_PREFERENCES.agent satisfies NotificationPreferencesDto;
    mocks.useNotificationPreferences.mockReturnValue({
      data: defaults,
      isPending: false,
      isError: false,
    });
    renderWithQuery(<PreferencesForm workspaceId={WORKSPACE_ID} />);

    const handoffEmail = screen.getByRole('checkbox', {
      name: 'A conversation needs a person — Email',
    });
    expect(handoffEmail).not.toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'A conversation needs a person — In app' }),
    ).toBeChecked();

    await user.click(handoffEmail);
    await user.click(screen.getByRole('button', { name: 'Save preferences' }));

    await waitFor(() => {
      expect(mocks.save.mutate).toHaveBeenCalledOnce();
    });
    const saved = mocks.save.mutate.mock.calls[0]?.[0] as NotificationPreferencesDto;
    expect(saved.handoff_requested).toEqual({ email: true, inApp: true });
    expect(Object.keys(saved)).toHaveLength(NOTIFICATION_TYPES.length);
    expect(screen.getByRole('status')).toHaveTextContent('Preferences saved.');
  });

  it('keeps the changed choices after a failed save and clears the error on a successful retry', async () => {
    const user = userEvent.setup();
    const submitted: NotificationPreferencesDto[] = [];
    let attempt = 0;
    // A save mutation whose isError changes like React Query's: true after a rejected
    // attempt, false again once a new attempt succeeds.
    mocks.useSaveNotificationPreferences.mockImplementation(() => {
      const [isError, setIsError] = useState(false);
      return {
        isPending: false,
        isError,
        mutate: (preferences: NotificationPreferencesDto, options: { onSuccess: () => void }) => {
          submitted.push(preferences);
          attempt += 1;
          if (attempt === 1) {
            setIsError(true);
            return;
          }
          setIsError(false);
          options.onSuccess();
        },
      };
    });
    renderWithQuery(<PreferencesForm workspaceId={WORKSPACE_ID} />);

    const handoffEmail = screen.getByRole('checkbox', {
      name: 'A conversation needs a person — Email',
    });
    const handoffInApp = screen.getByRole('checkbox', {
      name: 'A conversation needs a person — In app',
    });
    await user.click(handoffEmail);
    await user.click(handoffInApp);
    await user.click(screen.getByRole('button', { name: 'Save preferences' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(strings.notifications.saveError);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(handoffEmail).toBeChecked();
    expect(handoffInApp).not.toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Save preferences' }));

    expect(await screen.findByRole('status')).toHaveTextContent(strings.notifications.saved);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // The form still shows what was saved, not the defaults it started from.
    expect(handoffEmail).toBeChecked();
    expect(handoffInApp).not.toBeChecked();
    expect(submitted).toHaveLength(2);
    for (const preferences of submitted) {
      expect(preferences.handoff_requested).toEqual({ email: true, inApp: false });
      expect(Object.keys(preferences)).toHaveLength(NOTIFICATION_TYPES.length);
    }
  });
});
