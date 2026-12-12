// SPDX-License-Identifier: AGPL-3.0-only
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { strings } from '@/strings';
import { apiError, mockApi } from '@/test/fetch';
import { renderWithQuery } from '@/test/render';
import type { VisitorBlockRequest, VisitorBlockStatus } from '@app/shared';

import { VisitorBlockControls } from './visitor-block-controls';

const WS = 'workspace-1';
const CONVERSATION = 'conversation-1';
const BLOCK_URL = `/api/v1/workspaces/${WS}/conversations/${CONVERSATION}/visitor-blocks`;

const AVAILABLE_STATUS: VisitorBlockStatus = {
  visitor: false,
  ip: false,
  ipAvailable: true,
};

describe('VisitorBlockControls', () => {
  it('sends the visitor block state when blocking and unblocking', async () => {
    const calls = mockApi({
      [`PATCH ${BLOCK_URL}`]: (call) => {
        const request = call.body as VisitorBlockRequest;
        return [
          200,
          {
            visitor: request.target === 'visitor' && request.blocked,
            ip: request.target === 'ip' && request.blocked,
            ipAvailable: true,
          },
        ];
      },
    });
    const rendered = renderWithQuery(
      <VisitorBlockControls
        workspaceId={WS}
        conversationId={CONVERSATION}
        status={AVAILABLE_STATUS}
      />,
    );

    await userEvent.click(
      screen.getByRole('button', { name: strings.conversations.detail.blockVisitor }),
    );
    expect(calls[0]?.body).toEqual({ target: 'visitor', blocked: true });

    rendered.unmount();
    renderWithQuery(
      <VisitorBlockControls
        workspaceId={WS}
        conversationId={CONVERSATION}
        status={{ ...AVAILABLE_STATUS, visitor: true }}
      />,
    );
    await userEvent.click(
      screen.getByRole('button', { name: strings.conversations.detail.unblockVisitor }),
    );
    expect(calls.map(({ body }) => body)).toEqual([
      { target: 'visitor', blocked: true },
      { target: 'visitor', blocked: false },
    ]);
    expect(calls.every(({ method, url }) => method === 'PATCH' && url === BLOCK_URL)).toBe(true);
  });

  it('disables the IP action when the conversation has no recorded address', async () => {
    const calls = mockApi({});
    renderWithQuery(
      <VisitorBlockControls
        workspaceId={WS}
        conversationId={CONVERSATION}
        status={{ ...AVAILABLE_STATUS, ipAvailable: false }}
      />,
    );

    const ipButton = screen.getByRole('button', {
      name: strings.conversations.detail.blockVisitorIp,
    });
    expect(ipButton).toBeDisabled();
    expect(screen.getByText(strings.conversations.detail.ipUnavailable)).toBeInTheDocument();
    await userEvent.click(ipButton);
    expect(calls).toHaveLength(0);
  });

  it('shows the existing alert when a visitor-block request fails', async () => {
    const calls = mockApi({ [`PATCH ${BLOCK_URL}`]: [500, apiError('internal_error')] });
    renderWithQuery(
      <VisitorBlockControls
        workspaceId={WS}
        conversationId={CONVERSATION}
        status={AVAILABLE_STATUS}
      />,
    );

    await userEvent.click(
      screen.getByRole('button', { name: strings.conversations.detail.blockVisitor }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      strings.conversations.detail.visitorBlockFailed,
    );
    expect(calls[0]?.body).toEqual({ target: 'visitor', blocked: true });
  });
});
