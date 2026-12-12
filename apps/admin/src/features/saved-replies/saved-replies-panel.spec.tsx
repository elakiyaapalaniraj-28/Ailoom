// SPDX-License-Identifier: AGPL-3.0-only
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { WorkspaceRoleProvider } from '@/components/role-gate';
import { strings } from '@/strings';
import { mockApi } from '@/test/fetch';
import { renderWithQuery } from '@/test/render';
import type { Role, SavedReply } from '@app/shared';

import { SavedRepliesPanel } from './saved-replies-panel';

const WS = 'workspace-1';
const REPLY_ID = '00000000-0000-4000-8000-000000000114';
const ADMIN: Role = 'admin';

function asAdmin(ui: React.ReactElement): React.ReactElement {
  return <WorkspaceRoleProvider role={ADMIN}>{ui}</WorkspaceRoleProvider>;
}

describe('SavedRepliesPanel', () => {
  it('keeps creation disabled until both fields contain text', async () => {
    const calls = mockApi({ [`GET /api/v1/workspaces/${WS}/saved-replies`]: [200, []] });
    renderWithQuery(asAdmin(<SavedRepliesPanel workspaceId={WS} />));

    const create = screen.getByRole('button', { name: strings.savedReplies.create });
    const title = screen.getByLabelText(strings.savedReplies.replyTitle);
    const body = screen.getByLabelText(strings.savedReplies.body);
    expect(create).toBeDisabled();

    await userEvent.type(title, '   ');
    await userEvent.type(body, 'A useful response');
    expect(create).toBeDisabled();

    await userEvent.clear(title);
    await userEvent.type(title, 'Refund policy');
    await userEvent.clear(body);
    await userEvent.type(body, '   ');
    expect(create).toBeDisabled();
    expect(calls.map(({ method }) => method)).toEqual(['GET']);
  });

  it('creates a reply with the entered payload and archives it from the active list', async () => {
    let reply: SavedReply | null = null;
    const calls = mockApi({
      [`GET /api/v1/workspaces/${WS}/saved-replies`]: (call) => {
        const includeArchived = call.url.includes('includeArchived=true');
        return [
          200,
          reply !== null && (includeArchived || reply.archivedAt === null) ? [reply] : [],
        ];
      },
      [`POST /api/v1/workspaces/${WS}/saved-replies`]: (call) => {
        const payload = call.body as { title: string; body: string };
        reply = {
          id: REPLY_ID,
          ...payload,
          sortOrder: 0,
          archivedAt: null,
          updatedAt: '2026-12-11T00:00:00.000Z',
        };
        return [201, reply];
      },
      [`DELETE /api/v1/workspaces/${WS}/saved-replies/${REPLY_ID}`]: () => {
        if (reply === null) throw new Error('expected the reply to have been created first');
        reply = { ...reply, archivedAt: '2026-12-11T00:01:00.000Z' };
        return [204, undefined];
      },
    });
    renderWithQuery(asAdmin(<SavedRepliesPanel workspaceId={WS} />));

    await userEvent.type(screen.getByLabelText(strings.savedReplies.replyTitle), 'Refund policy');
    await userEvent.type(
      screen.getByLabelText(strings.savedReplies.body),
      'We can refund your purchase within 30 days.',
    );
    await userEvent.click(screen.getByRole('button', { name: strings.savedReplies.create }));

    expect(await screen.findByRole('heading', { name: 'Refund policy' })).toBeInTheDocument();
    expect(calls.find(({ method }) => method === 'POST')?.body).toEqual({
      title: 'Refund policy',
      body: 'We can refund your purchase within 30 days.',
    });
    expect(screen.getByLabelText(strings.savedReplies.replyTitle)).toHaveValue('');
    expect(screen.getByLabelText(strings.savedReplies.body)).toHaveValue('');

    await userEvent.click(screen.getByRole('button', { name: strings.savedReplies.archive }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Refund policy' })).not.toBeInTheDocument();
    });

    await userEvent.click(screen.getByLabelText(strings.savedReplies.showArchived));
    expect(
      await screen.findByRole('heading', { name: /Refund policy.*Archived/ }),
    ).toBeInTheDocument();
    expect(
      calls.some(({ method, url }) => method === 'GET' && url.includes('includeArchived=true')),
    ).toBe(true);
  });
});
