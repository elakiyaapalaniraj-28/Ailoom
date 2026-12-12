// SPDX-License-Identifier: AGPL-3.0-only
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { WorkspaceRoleProvider } from '@/components/role-gate';
import { strings } from '@/strings';
import { mockApi } from '@/test/fetch';
import { renderWithQuery } from '@/test/render';
import type { Role, SavedReply } from '@app/shared';

import { SavedRepliesPanel } from './saved-replies-panel';

const WS = 'workspace-120';
const IDS = {
  returns: '00000000-0000-4000-8000-000000000121',
  shipping: '00000000-0000-4000-8000-000000000122',
  refundStatus: '00000000-0000-4000-8000-000000000123',
  archivedRefund: '00000000-0000-4000-8000-000000000124',
};
const ADMIN: Role = 'admin';

function reply(
  id: string,
  title: string,
  body: string,
  sortOrder: number,
  archivedAt: string | null = null,
): SavedReply {
  return { id, title, body, sortOrder, archivedAt, updatedAt: '2026-12-01T00:00:00.000Z' };
}

function asAdmin(ui: React.ReactElement): React.ReactElement {
  return <WorkspaceRoleProvider role={ADMIN}>{ui}</WorkspaceRoleProvider>;
}

function savedRepliesApi() {
  let data = [
    reply(IDS.returns, 'Returns policy', 'Refunds are accepted within 30 days.', 0),
    reply(IDS.shipping, 'Shipping update', 'Track a parcel with its tracking link.', 1),
    reply(IDS.refundStatus, 'Refund status', 'A refund usually takes five business days.', 2),
    reply(
      IDS.archivedRefund,
      'Archived refund instructions',
      'Use the old refund workflow for historical requests.',
      3,
      '2026-11-01T00:00:00.000Z',
    ),
  ];
  let reorderIds: string[] | null = null;
  const calls = mockApi({
    [`GET /api/v1/workspaces/${WS}/saved-replies`]: ({ url }) => {
      const params = new URL(url, 'http://test.local').searchParams;
      const query = params.get('q')?.trim().toLocaleLowerCase() ?? '';
      const includeArchived = params.get('includeArchived') === 'true';
      return [
        200,
        data
          .filter(
            (item) =>
              (includeArchived || item.archivedAt === null) &&
              (query === '' ||
                item.title.toLocaleLowerCase().includes(query) ||
                item.body.toLocaleLowerCase().includes(query)),
          )
          .sort((first, second) => first.sortOrder - second.sortOrder),
      ];
    },
    [`PATCH /api/v1/workspaces/${WS}/saved-replies/order`]: ({ body }) => {
      reorderIds = (body as { ids: string[] }).ids;
      const order = new Map(reorderIds.map((id, index) => [id, index]));
      data = data.map((item) =>
        item.archivedAt === null
          ? { ...item, sortOrder: order.get(item.id) ?? item.sortOrder }
          : item,
      );
      return [204, undefined];
    },
  });
  return { calls, getReorderIds: () => reorderIds };
}

describe('SavedRepliesPanel search', () => {
  it('filters title and body matches case-insensitively and combines search with archived replies', async () => {
    const user = userEvent.setup();
    const { calls } = savedRepliesApi();
    renderWithQuery(asAdmin(<SavedRepliesPanel workspaceId={WS} />));

    const search = screen.getByRole('searchbox', { name: strings.savedReplies.search });
    await user.type(search, 'REFUND');

    expect(await screen.findByRole('heading', { name: 'Returns policy' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Refund status' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Shipping update' })).not.toBeInTheDocument();
    expect(screen.getByText(strings.savedReplies.searchReorderHint)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: strings.savedReplies.moveUp })).toHaveLength(2);
    expect(
      screen
        .getAllByRole('button', { name: strings.savedReplies.moveUp })
        .every((button) => button.hasAttribute('disabled')),
    ).toBe(true);

    await user.click(screen.getByLabelText(strings.savedReplies.showArchived));
    expect(
      await screen.findByRole('heading', { name: /Archived refund instructions.*Archived/ }),
    ).toBeInTheDocument();
    const combinedRequest = calls
      .filter(({ method, url }) => method === 'GET' && url.includes('includeArchived=true'))
      .at(-1);
    expect(combinedRequest).toBeDefined();
    const params = new URL(combinedRequest?.url ?? '/', 'http://test.local').searchParams;
    expect(params.get('includeArchived')).toBe('true');
    expect(params.get('q')).toBe('REFUND');
  });

  it('announces no matches, clears the query, and reorders using the complete active list', async () => {
    const user = userEvent.setup();
    const { getReorderIds } = savedRepliesApi();
    renderWithQuery(asAdmin(<SavedRepliesPanel workspaceId={WS} />));

    const search = screen.getByRole('searchbox', { name: strings.savedReplies.search });
    await user.type(search, 'not a saved reply');
    expect(await screen.findByText(strings.savedReplies.noSearchResults)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Returns policy' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: strings.savedReplies.clearSearch }));
    await waitFor(() => expect(search).toHaveValue(''));
    expect(search).toHaveFocus();
    expect(await screen.findByRole('heading', { name: 'Returns policy' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Shipping update' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Refund status' })).toBeInTheDocument();

    const moveButtons = screen.getAllByRole('button', { name: strings.savedReplies.moveUp });
    expect(moveButtons[0]).toBeDisabled();
    expect(moveButtons[1]).toBeEnabled();
    await user.click(moveButtons[1]!);
    await waitFor(() => {
      expect(getReorderIds()).toEqual([IDS.shipping, IDS.returns, IDS.refundStatus]);
    });
    expect(
      within(screen.getByRole('list'))
        .getAllByRole('heading')
        .map((heading) => heading.textContent),
    ).toEqual(['Shipping update', 'Returns policy', 'Refund status']);
  });

  it('lets keyboard users clear search and returns focus to the field', async () => {
    const user = userEvent.setup();
    savedRepliesApi();
    renderWithQuery(asAdmin(<SavedRepliesPanel workspaceId={WS} />));

    const search = screen.getByRole('searchbox', { name: strings.savedReplies.search });
    await user.type(search, 'no matching reply');
    const clear = await screen.findByRole('button', { name: strings.savedReplies.clearSearch });
    await user.tab();
    await user.tab();
    expect(clear).toHaveFocus();

    await user.keyboard('{Enter}');
    await waitFor(() => expect(search).toHaveValue(''));
    expect(search).toHaveFocus();
    expect(screen.queryByText(strings.savedReplies.noSearchResults)).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Returns policy' })).toBeInTheDocument();
  });
});
