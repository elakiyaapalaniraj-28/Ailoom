// SPDX-License-Identifier: AGPL-3.0-only
import { expect, it, vi } from 'vitest';

import { ConversationsController } from './conversations.controller';

it('keeps the attachment filter in the CSV query and drops inbox pagination', async () => {
  const list = vi.fn().mockResolvedValue({ data: [], nextCursor: null });
  const controller = new ConversationsController({ list } as never, {} as never, {} as never);
  const response = {
    statusCode: 0,
    setHeader: vi.fn(),
    write: vi.fn(() => true),
    end: vi.fn(),
  };

  await controller.export(
    { workspace: { id: 'workspace-1' }, userId: 'agent-1' } as never,
    { hasAttachments: 'true', cursor: 'inbox-page-2', limit: 1 } as never,
    response as never,
  );

  expect(list).toHaveBeenCalledExactlyOnceWith(
    'workspace-1',
    { hasAttachments: 'true', limit: 100 },
    'agent-1',
  );
  expect(response.end).toHaveBeenCalledOnce();
});
