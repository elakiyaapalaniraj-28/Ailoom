// SPDX-License-Identifier: AGPL-3.0-only
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { strings } from '@/strings';
import { apiError, mockApi } from '@/test/fetch';
import { renderWithQuery } from '@/test/render';
import type { AuditEntryDto } from '@app/shared';

import { AuditLogTable } from './components/audit-log-table';

const WS = 'w1';

function makeEntry(id: string, action: AuditEntryDto['action']): AuditEntryDto {
  return {
    id,
    workspaceId: WS,
    actorUserId: `user-${id}`,
    action,
    targetType: 'bot',
    targetId: `bot-${id}`,
    metadata: {},
    ip: null,
    createdAt: '2026-12-01T10:00:00Z',
  };
}

describe('AuditLogTable', () => {
  it('shows an error alert when the initial load fails', async () => {
    mockApi({
      [`GET /api/v1/workspaces/${WS}/audit-log`]: [500, apiError('internal_error')],
    });

    renderWithQuery(<AuditLogTable workspaceId={WS} />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(strings.app.genericError);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('keeps loaded entries visible in mobile and desktop views when Load more fails and retries the same cursor', async () => {
    const entry1 = makeEntry('a1', 'bot.created');
    const entry2 = makeEntry('a2', 'bot.updated');

    let attempt = 0;
    const requestedUrls: string[] = [];
    let resolvePendingRetry: ((res: Response) => void) | null = null;

    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        requestedUrls.push(url);
        const query = url.split('?')[1] ?? '';
        const params = new URLSearchParams(query);
        const cursor = params.get('cursor');

        if (cursor === null) {
          return Promise.resolve(
            new Response(JSON.stringify({ data: [entry1], nextCursor: 'cursor-1' }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }

        attempt += 1;
        if (attempt === 1) {
          return Promise.resolve(
            new Response(JSON.stringify(apiError('internal_error')), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }

        return new Promise<Response>((resolve) => {
          resolvePendingRetry = resolve;
        });
      }),
    );

    renderWithQuery(<AuditLogTable workspaceId={WS} />);

    expect(await screen.findAllByText('bot.created')).toHaveLength(2);

    const loadMoreBtn = screen.getByRole('button', { name: strings.audit.loadMore });
    await userEvent.click(loadMoreBtn);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(strings.app.genericError);

    // Loaded entries remain rendered in both mobile list and desktop table.
    const mobileList = screen.getByRole('list');
    expect(within(mobileList).getByText('bot.created')).toBeInTheDocument();
    const desktopTable = screen.getByRole('table');
    expect(within(desktopTable).getByText('bot.created')).toBeInTheDocument();

    const retryBtn = screen.getByRole('button', { name: strings.audit.retry });
    await userEvent.click(retryBtn);

    await waitFor(() => {
      const pendingBtn = screen.getByRole('button', { name: strings.audit.loadingMore });
      expect(pendingBtn).toBeDisabled();
    });

    resolvePendingRetry!(
      new Response(JSON.stringify({ data: [entry2], nextCursor: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    expect(await screen.findAllByText('bot.updated')).toHaveLength(2);
    expect(screen.getAllByText('bot.created')).toHaveLength(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.audit.loadMore })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.audit.retry })).not.toBeInTheDocument();

    const nextPageCalls = requestedUrls.filter((u) => u.includes('cursor=cursor-1'));
    expect(nextPageCalls).toHaveLength(2);
  });
});
