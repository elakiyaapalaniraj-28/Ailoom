// SPDX-License-Identifier: AGPL-3.0-only
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WorkspaceRoleProvider } from '@/components/role-gate';
import { strings } from '@/strings';
import { apiError, mockApi, type RecordedCall } from '@/test/fetch';
import { renderWithQuery } from '@/test/render';
import type { ConversationDetail } from '@app/shared';

import { ContactSidebar } from './contact-sidebar';

const contact: ConversationDetail['contact'] = {
  id: 'ct1',
  name: 'Ada',
  email: 'ada@example.com',
  externalId: null,
  identityVerifiedEmail: null,
  identityVerifiedAt: null,
  identityVerificationMethod: null,
  identityAssertionExpiresAt: null,
  attributes: {},
  firstSeenAt: '2026-11-15T10:00:00Z',
  lastSeenAt: '2026-11-15T10:02:00Z',
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ContactSidebar privacy controls', () => {
  const route = 'DELETE /api/v1/workspaces/ws/contacts/ct1';
  const deletes = (calls: RecordedCall[]) => calls.filter((call) => call.method === 'DELETE');

  function renderAsAdmin(onErased = vi.fn()) {
    renderWithQuery(
      // eslint-disable-next-line jsx-a11y/aria-role -- This prop is the workspace role context.
      <WorkspaceRoleProvider role="admin">
        <ContactSidebar
          workspaceId="ws"
          contact={contact}
          history={[]}
          crmLinks={[]}
          onErased={onErased}
        />
      </WorkspaceRoleProvider>,
    );
    return onErased;
  }

  async function openDialog(): Promise<HTMLElement> {
    await userEvent.click(
      screen.getByRole('button', { name: strings.conversations.detail.eraseContact }),
    );
    return screen.findByRole('dialog', { name: strings.conversations.detail.eraseContact });
  }

  it('lets an administrator confirm erasure in a dialog and returns to the inbox', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    const calls = mockApi({ [route]: [204] });
    const onErased = renderAsAdmin();

    const dialog = await openDialog();
    expect(
      within(dialog).getByText(strings.conversations.detail.confirmEraseContact),
    ).toBeInTheDocument();
    expect(deletes(calls)).toHaveLength(0);

    await userEvent.click(
      within(dialog).getByRole('button', { name: strings.conversations.detail.eraseContact }),
    );

    await waitFor(() => {
      expect(onErased).toHaveBeenCalledOnce();
    });
    expect(deletes(calls)).toEqual([
      expect.objectContaining({ url: '/api/v1/workspaces/ws/contacts/ct1' }),
    ]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('cancels with the button or Escape without erasing', async () => {
    const calls = mockApi({ [route]: [204] });
    const onErased = renderAsAdmin();

    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole('button', { name: strings.workspaces.cancel }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await openDialog();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    expect(deletes(calls)).toHaveLength(0);
    expect(onErased).not.toHaveBeenCalled();
  });

  it('disables a repeat confirmation while the request is pending', async () => {
    let release: () => void = () => undefined;
    const calls: RecordedCall[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init: RequestInit = {}) => {
        calls.push({ method: init.method ?? 'GET', url, body: undefined });
        return new Promise<Response>((resolve) => {
          release = () => {
            resolve(new Response(null, { status: 204 }));
          };
        });
      }),
    );
    const onErased = renderAsAdmin();

    const dialog = await openDialog();
    await userEvent.click(
      within(dialog).getByRole('button', { name: strings.conversations.detail.eraseContact }),
    );
    const pending = await within(dialog).findByRole('button', {
      name: strings.conversations.detail.erasingContact,
    });
    expect(pending).toBeDisabled();
    await userEvent.click(pending);
    expect(deletes(calls)).toHaveLength(1);

    release();
    await waitFor(() => {
      expect(onErased).toHaveBeenCalledOnce();
    });
  });

  it('shows a failed request inside the dialog and allows a retry', async () => {
    let attempt = 0;
    const calls = mockApi({
      [route]: () => {
        attempt += 1;
        return attempt === 1 ? [500, apiError('internal_error')] : [204];
      },
    });
    const onErased = renderAsAdmin();

    const dialog = await openDialog();
    const confirmButton = within(dialog).getByRole('button', {
      name: strings.conversations.detail.eraseContact,
    });
    await userEvent.click(confirmButton);

    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(onErased).not.toHaveBeenCalled();

    await userEvent.click(
      within(dialog).getByRole('button', { name: strings.conversations.detail.eraseContact }),
    );
    await waitFor(() => {
      expect(onErased).toHaveBeenCalledOnce();
    });
    expect(deletes(calls)).toHaveLength(2);
  });

  it('does not expose the destructive control to agents', () => {
    renderWithQuery(
      // eslint-disable-next-line jsx-a11y/aria-role -- This prop is the workspace role context.
      <WorkspaceRoleProvider role="agent">
        <ContactSidebar
          workspaceId="ws"
          contact={contact}
          history={[]}
          crmLinks={[]}
          onErased={vi.fn()}
        />
      </WorkspaceRoleProvider>,
    );

    expect(
      screen.queryByRole('button', { name: strings.conversations.detail.eraseContact }),
    ).not.toBeInTheDocument();
  });
});
