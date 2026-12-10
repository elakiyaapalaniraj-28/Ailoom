// SPDX-License-Identifier: AGPL-3.0-only
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { strings } from '@/strings';
import { apiError, mockApi, type RecordedCall } from '@/test/fetch';
import { renderWithQuery } from '@/test/render';
import type { InternalNote } from '@app/shared';

import { InternalNotes } from './internal-notes';

const WS = 'w1';
const CID = 'c1';
const NOTES = `/api/v1/workspaces/${WS}/conversations/${CID}/internal-notes`;
const ME = {
  id: '0193a111-2222-7333-8444-555555555570',
  email: 'agent@example.com',
  name: 'Ada Agent',
  emailVerified: true,
  isInstanceAdmin: false,
  memberships: [{ workspaceId: WS, workspaceName: 'Acme', role: 'agent' }],
};

const note = (overrides: Partial<InternalNote> = {}): InternalNote => ({
  id: '0193a111-2222-7333-8444-555555555567',
  conversationId: '0193a111-2222-7333-8444-555555555568',
  author: { id: ME.id, name: ME.name },
  body: 'Check the order dashboard.',
  version: 3,
  createdAt: '2026-11-18T10:00:00Z',
  updatedAt: '2026-11-18T10:00:00Z',
  deletedAt: null,
  deletedBy: null,
  ...overrides,
});

const NOTE = note();
const DELETED = note({
  body: null,
  version: 4,
  deletedAt: '2026-11-18T11:00:00Z',
  deletedBy: { id: ME.id, name: ME.name },
});
const DELETE_ROUTE = `DELETE ${NOTES}/${NOTE.id}`;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const deletes = (calls: RecordedCall[]) => calls.filter((call) => call.method === 'DELETE');

function routes(deleteRoute: Parameters<typeof mockApi>[0][string]) {
  let deleted = false;
  return mockApi({
    'GET /api/v1/auth/me': [200, ME],
    [`GET ${NOTES}`]: () => [200, [deleted ? DELETED : NOTE]],
    [DELETE_ROUTE]: (call) => {
      const answer = typeof deleteRoute === 'function' ? deleteRoute(call) : deleteRoute;
      if (answer[0] === 200) deleted = true;
      return answer;
    },
  });
}

function renderNotes(memberRole: string) {
  return renderWithQuery(<InternalNotes workspaceId={WS} conversationId={CID} role={memberRole} />);
}

async function openDialog(): Promise<HTMLElement> {
  await userEvent.click(
    await screen.findByRole('button', { name: strings.conversations.detail.deleteNote }),
  );
  return screen.findByRole('dialog', { name: strings.conversations.detail.deleteNote });
}

const confirmButton = (dialog: HTMLElement) =>
  within(dialog).getByRole('button', { name: strings.conversations.detail.deleteNote });

describe('InternalNotes delete confirmation', () => {
  it('names the operation and can be cancelled without a request', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    const calls = routes([200, DELETED]);
    renderNotes('agent');

    const dialog = await openDialog();
    expect(
      within(dialog).getByText(strings.conversations.detail.confirmDeleteNote),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: strings.workspaces.cancel }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await openDialog();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    expect(deletes(calls)).toHaveLength(0);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('deletes the selected note with its version and shows the deleted state', async () => {
    const calls = routes([200, DELETED]);
    renderNotes('agent');

    await userEvent.click(confirmButton(await openDialog()));

    expect(
      await screen.findByText(strings.conversations.detail.noteDeleted(ME.name)),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(deletes(calls)).toEqual([
      expect.objectContaining({ url: `${NOTES}/${NOTE.id}`, body: { expectedVersion: 3 } }),
    ]);
  });

  it('disables a repeat confirmation while the request is pending', async () => {
    let release: () => void = () => undefined;
    const calls: RecordedCall[] = [];
    let deleted = false;
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init: RequestInit = {}) => {
        const method = init.method ?? 'GET';
        calls.push({ method, url, body: undefined });
        const respond = (payload: unknown) =>
          new Response(JSON.stringify(payload), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        if (url.endsWith('/auth/me')) return Promise.resolve(respond(ME));
        if (method === 'GET') return Promise.resolve(respond([deleted ? DELETED : NOTE]));
        return new Promise<Response>((resolve) => {
          release = () => {
            deleted = true;
            resolve(respond(DELETED));
          };
        });
      }),
    );
    renderNotes('agent');

    const dialog = await openDialog();
    await userEvent.click(confirmButton(dialog));
    await waitFor(() => {
      expect(confirmButton(dialog)).toBeDisabled();
    });
    await userEvent.click(confirmButton(dialog));
    expect(deletes(calls)).toHaveLength(1);

    release();
    expect(
      await screen.findByText(strings.conversations.detail.noteDeleted(ME.name)),
    ).toBeInTheDocument();
  });

  it('keeps a failed deletion recoverable, with its error inside the dialog', async () => {
    let attempt = 0;
    const calls = routes(() => {
      attempt += 1;
      return attempt === 1 ? [409, apiError('stale_note')] : [200, DELETED];
    });
    renderNotes('agent');

    const dialog = await openDialog();
    await userEvent.click(confirmButton(dialog));

    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(screen.getByText(NOTE.body ?? '')).toBeInTheDocument();

    await userEvent.click(confirmButton(dialog));
    expect(
      await screen.findByText(strings.conversations.detail.noteDeleted(ME.name)),
    ).toBeInTheDocument();
    expect(deletes(calls)).toHaveLength(2);
  });

  it('offers deletion to the author and to admins only', async () => {
    const other = note({
      author: { id: '0193a111-2222-7333-8444-555555555571', name: 'Bo Other' },
    });
    mockApi({
      'GET /api/v1/auth/me': [200, ME],
      [`GET ${NOTES}`]: [200, [other]],
    });
    const { unmount } = renderNotes('agent');
    expect(await screen.findByText(other.body ?? '')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: strings.conversations.detail.deleteNote }),
    ).not.toBeInTheDocument();
    unmount();

    renderNotes('admin');
    expect(
      await screen.findByRole('button', { name: strings.conversations.detail.deleteNote }),
    ).toBeInTheDocument();
  });
});
