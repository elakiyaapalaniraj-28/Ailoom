// SPDX-License-Identifier: AGPL-3.0-only
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>();
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    Link: ({
      to,
      children,
      className,
      'aria-current': ariaCurrent,
      'data-inbox-conversation-id': conversationId,
    }: {
      to: string;
      children: React.ReactNode;
      className?: string;
      'aria-current'?: 'true';
      'data-inbox-conversation-id'?: string;
    }) => (
      <a
        aria-current={ariaCurrent}
        className={className}
        data-inbox-conversation-id={conversationId}
        href={to}
      >
        {children}
      </a>
    ),
  };
});

vi.mock('@/features/bots/api', () => ({
  useBots: () => ({
    data: [
      { id: 'b1', name: 'Help' },
      { id: 'b2', name: 'Sales' },
    ],
    isLoading: false,
    error: null,
  }),
}));

import { strings } from '@/strings';
import { mockApi } from '@/test/fetch';
import { renderWithQuery } from '@/test/render';
import type { ConversationListItem } from '@app/shared';

import type { InboxFilters } from './api';
import { Inbox } from './components/inbox';
import { InboxFilters as FiltersForm } from './components/inbox-filters';

const WS = 'w1';
const USER_ID = '00000000-0000-4000-8000-000000000001';

const CONVERSATION: ConversationListItem = {
  id: 'c1',
  botId: 'b1',
  botName: 'Help',
  status: 'needs_human',
  workflowVersion: 1,
  priority: 'normal',
  tags: ['billing'],
  contact: { id: 'ct1', name: 'Ada', email: 'ada@example.com' },
  assignedTo: null,
  handoffReason: 'explicit_request',
  handoffRequestedAt: '2026-11-15T10:00:00Z',
  lastMessageAt: '2026-11-15T10:00:00Z',
  lastMessagePreview: 'Can a person help?',
  unansweredByHuman: true,
  sla: {
    firstResponseDueAt: null,
    resolutionDueAt: null,
    firstResponseBreachedAt: null,
    resolutionBreachedAt: null,
  },
};

const routes = (): Record<string, [number, unknown?]> => ({
  [`GET /api/v1/workspaces/${WS}/conversations`]: [200, { data: [CONVERSATION], nextCursor: null }],
  [`GET /api/v1/workspaces/${WS}/conversations/counts`]: [200, { needsHuman: 1, mine: 0 }],
  'GET /api/v1/auth/me': [
    200,
    {
      id: USER_ID,
      email: 'agent@example.com',
      name: 'Alex Agent',
      emailVerified: true,
      isInstanceAdmin: false,
      memberships: [],
    },
  ],
});

describe('Inbox', () => {
  it('points needing-human conversations out in the list', async () => {
    const calls = mockApi(routes());
    renderWithQuery(<Inbox workspaceId={WS} filters={{}} onFiltersChange={() => undefined} />);

    expect(await screen.findAllByText('Ada')).toHaveLength(2);
    expect(screen.getAllByText(strings.conversations.statuses.needs_human)).toHaveLength(4);
    expect(calls[0]?.url).toBe(`/api/v1/workspaces/${WS}/conversations`);
  });

  it('round-trips filters into the list request', async () => {
    const calls = mockApi(routes());
    renderWithQuery(
      <Inbox
        workspaceId={WS}
        filters={{
          status: 'needs_human',
          assignedTo: 'me',
          q: 'refund',
          hasAttachments: 'true',
        }}
        onFiltersChange={() => undefined}
      />,
    );

    await screen.findAllByText('Ada');
    expect(calls[0]?.url).toContain('status=needs_human');
    expect(calls[0]?.url).toContain('assignedTo=me');
    expect(calls[0]?.url).toContain('q=refund');
    expect(calls[0]?.url).toContain('hasAttachments=true');
  });

  it('exports all matching rows while ignoring the inbox cursor and page size', async () => {
    mockApi(routes());
    renderWithQuery(
      <Inbox
        workspaceId={WS}
        filters={{
          status: 'needs_human',
          tag: 'billing',
          hasAttachments: 'false',
          cursor: 'page-2',
          limit: 25,
        }}
        onFiltersChange={() => undefined}
      />,
    );

    const link = await screen.findByRole('link', { name: strings.conversations.exportCsv });
    const url = new URL(link.getAttribute('href') ?? '', 'http://localhost');
    expect(url.pathname).toBe(`/api/v1/workspaces/${WS}/conversations/export`);
    expect(url.searchParams.get('status')).toBe('needs_human');
    expect(url.searchParams.get('tag')).toBe('billing');
    expect(url.searchParams.get('hasAttachments')).toBe('false');
    expect(url.searchParams.has('cursor')).toBe(false);
    expect(url.searchParams.has('limit')).toBe(false);
  });

  it('passes a tag filter to the list request', async () => {
    const calls = mockApi(routes());
    renderWithQuery(
      <Inbox workspaceId={WS} filters={{ tag: 'billing' }} onFiltersChange={() => undefined} />,
    );
    await screen.findAllByText('Ada');
    expect(calls[0]?.url).toContain('tag=billing');
  });

  it('uses j/k to move, Enter to open, and / to focus search', async () => {
    mockApi(routes());
    renderWithQuery(<Inbox workspaceId={WS} filters={{}} onFiltersChange={() => undefined} />);
    await screen.findAllByText('Ada');

    await userEvent.keyboard('j');
    expect(document.querySelector('[data-inbox-conversation-id="c1"]')).toHaveAttribute(
      'aria-current',
      'true',
    );
    await userEvent.keyboard('/');
    expect(screen.getByLabelText(strings.conversations.search)).toHaveFocus();
  });

  it('closes and assigns the keyboard-selected conversation with existing APIs', async () => {
    const calls = mockApi({
      ...routes(),
      [`POST /api/v1/workspaces/${WS}/conversations/c1/close`]: [200, { status: 'closed' }],
      [`PATCH /api/v1/workspaces/${WS}/conversations/c1/assignment`]: [
        200,
        { assignedTo: { id: USER_ID, name: 'Alex Agent' }, status: 'human', workflowVersion: 2 },
      ],
    });
    renderWithQuery(<Inbox workspaceId={WS} filters={{}} onFiltersChange={() => undefined} />);
    await screen.findAllByText('Ada');
    await userEvent.keyboard('j');
    await userEvent.keyboard('e');
    await userEvent.keyboard('a');

    expect(calls.some((call) => call.method === 'POST' && call.url.endsWith('/c1/close'))).toBe(
      true,
    );
    const assignment = calls.find((call) => call.method === 'PATCH');
    expect(assignment?.body).toMatchObject({
      assignedUserId: USER_ID,
      expectedWorkflowVersion: 1,
    });
  });

  it('bulk closes the selected conversations and reports partial failures', async () => {
    const secondConversation: ConversationListItem = {
      ...CONVERSATION,
      id: 'c2',
      contact: { id: 'ct2', name: 'Sam', email: 'sam@example.com' },
    };
    const calls = mockApi({
      ...routes(),
      [`GET /api/v1/workspaces/${WS}/conversations`]: [
        200,
        { data: [CONVERSATION, secondConversation], nextCursor: null },
      ],
      [`POST /api/v1/workspaces/${WS}/conversations/c1/close`]: [200, { status: 'closed' }],
      [`POST /api/v1/workspaces/${WS}/conversations/c2/close`]: [
        409,
        { error: { code: 'conflict' } },
      ],
    });
    renderWithQuery(<Inbox workspaceId={WS} filters={{}} onFiltersChange={() => undefined} />);
    const ada = await screen.findAllByLabelText(strings.conversations.selectConversation('Ada'));
    const sam = screen.getAllByLabelText(strings.conversations.selectConversation('Sam'));
    await userEvent.click(ada[0]!);
    await userEvent.click(sam[0]!);
    await userEvent.click(screen.getByRole('button', { name: strings.conversations.bulkClose }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Updated 1 conversations; 1 could not be updated.',
    );
    expect(
      calls.filter((call) => call.method === 'POST' && call.url.endsWith('/close')),
    ).toHaveLength(2);
  });

  it('shows the filtered empty state instead of the first-run one', async () => {
    mockApi({
      [`GET /api/v1/workspaces/${WS}/conversations`]: [200, { data: [], nextCursor: null }],
    });
    renderWithQuery(
      <Inbox workspaceId={WS} filters={{ q: 'nothing' }} onFiltersChange={() => undefined} />,
    );

    expect(await screen.findByText(strings.conversations.emptyFilters)).toBeInTheDocument();
  });
});

describe('InboxFilters', () => {
  it('clears the cursor and omits an empty status', async () => {
    const onChange = vi.fn<(next: InboxFilters) => void>();
    renderWithQuery(
      <FiltersForm
        workspaceId={WS}
        filters={{ cursor: 'abc', status: 'needs_human' }}
        onChange={onChange}
      />,
    );

    await userEvent.selectOptions(
      screen.getByLabelText(strings.conversations.status),
      strings.conversations.allStatuses,
    );

    expect(onChange).toHaveBeenCalledWith({});
  });

  it('clears pagination when the tag filter changes', async () => {
    const onChange = vi.fn<(next: InboxFilters) => void>();
    function ControlledFilter() {
      const [filters, setFilters] = useState<InboxFilters>({ cursor: 'abc', tag: 'billing' });
      return (
        <FiltersForm
          workspaceId={WS}
          filters={filters}
          onChange={(next) => {
            onChange(next);
            setFilters(next);
          }}
        />
      );
    }
    renderWithQuery(<ControlledFilter />);
    await userEvent.clear(screen.getByLabelText(strings.conversations.tag));
    await userEvent.type(screen.getByLabelText(strings.conversations.tag), 'support');
    expect(onChange).toHaveBeenLastCalledWith({ tag: 'support' });
  });

  it('offers with and without attachment filters and clears pagination', async () => {
    const onChange = vi.fn<(next: InboxFilters) => void>();
    function ControlledFilter() {
      const [filters, setFilters] = useState<InboxFilters>({ cursor: 'abc' });
      return (
        <FiltersForm
          workspaceId={WS}
          filters={filters}
          onChange={(next) => {
            onChange(next);
            setFilters(next);
          }}
        />
      );
    }
    renderWithQuery(<ControlledFilter />);
    const filter = screen.getByLabelText(strings.conversations.hasAttachments);

    await userEvent.selectOptions(filter, 'true');
    expect(onChange).toHaveBeenLastCalledWith({ hasAttachments: 'true' });
    await userEvent.selectOptions(filter, 'false');
    expect(onChange).toHaveBeenLastCalledWith({ hasAttachments: 'false' });
  });
});
