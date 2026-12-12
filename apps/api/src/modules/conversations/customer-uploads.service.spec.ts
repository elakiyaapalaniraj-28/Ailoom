// SPDX-License-Identifier: AGPL-3.0-only
import type { DataSource } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadConfig } from '../../common/config';
import { MalwareDetectedError, MemoryStorage } from '../../common/storage';
import { asBotId, asContactId, asConversationId, asWorkspaceId } from '../../db/ids';
import type { CurrentVisitorData } from '../widget/widget-rate-limits';
import {
  type CustomerUploadRow,
  type CustomerUploadsRepository,
} from './customer-uploads.repository';
import { CustomerUploadsService } from './customer-uploads.service';

const WORKSPACE = asWorkspaceId('0190b000-0000-7000-8000-000000000003');
const BOT = asBotId('0190b000-0000-7000-8000-000000000002');
const CONTACT = asContactId('0190b000-0000-7000-8000-000000000001');
const CONVERSATION = asConversationId('0190b000-0000-7000-8000-000000000004');
const FILE = '0190b000-0000-7000-8000-000000000005';

function config() {
  return loadConfig({
    NODE_ENV: 'test',
    PUBLIC_URL: 'https://support.example.com',
    DATABASE_URL: 'postgres://user:pass@localhost:5432/ailoom',
    AUTH_SECRET: 'a'.repeat(32),
    WIDGET_SECRET: 'w'.repeat(32),
    ENCRYPTION_KEYS: `v1:${'ab'.repeat(32)}`,
    CUSTOMER_UPLOAD_MAX_MB: '1',
  });
}

describe('CustomerUploadsService', () => {
  let service: CustomerUploadsService;
  let storage: MemoryStorage;
  let conversationBelongsTo: ReturnType<typeof vi.fn>;
  let conversationOwner: ReturnType<typeof vi.fn>;
  let scan: ReturnType<typeof vi.fn>;
  let insert: ReturnType<typeof vi.fn>;
  let extractImage: ReturnType<typeof vi.fn>;
  let expiredBatch: ReturnType<typeof vi.fn>;
  let deleteFiles: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    storage = new MemoryStorage();
    conversationBelongsTo = vi.fn(() => Promise.resolve(true));
    conversationOwner = vi.fn(() => Promise.resolve({ bot_id: BOT, contact_id: CONTACT }));
    scan = vi.fn(() => Promise.resolve(undefined));
    insert = vi.fn(() => Promise.resolve({ id: FILE, createdAt: '2026-12-05T00:00:00.000Z' }));
    extractImage = vi.fn(() => Promise.resolve('Invoice number: 42'));
    expiredBatch = vi.fn(() => Promise.resolve([]));
    deleteFiles = vi.fn(() => Promise.resolve(undefined));
    const repository = {
      conversationBelongsTo,
      conversationOwner,
      insert,
      expiredBatch,
      deleteFiles,
    } as unknown as CustomerUploadsRepository;
    const ds = {
      transaction: async <T>(callback: (manager: object) => Promise<T>) =>
        callback({ query: vi.fn(() => Promise.resolve([])) }),
    } as unknown as DataSource;
    service = new CustomerUploadsService(
      ds,
      repository,
      storage,
      { scan } as never,
      { extract: extractImage } as never,
      config(),
    );
  });

  const visitor = {
    claims: { workspaceId: WORKSPACE, botId: BOT, contactId: CONTACT },
    bot: { allowAttachments: true },
  } as unknown as CurrentVisitorData;

  it('scans, stores separately from knowledge, and returns text only as a visitor preview', async () => {
    const result = await service.upload(
      visitor,
      CONVERSATION,
      { filename: '../receipt.txt', buffer: Buffer.from('Order number: 42') },
      true,
    );

    expect(scan).toHaveBeenCalledWith(Buffer.from('Order number: 42'));
    expect(insert).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        workspaceId: WORKSPACE,
        botId: BOT,
        contactId: CONTACT,
        conversationId: CONVERSATION,
        filename: 'receipt.txt',
        mimeType: 'text/plain',
        sensitiveConsent: true,
      }),
    );
    expect(storage.blobs.size).toBe(1);
    expect(result).toMatchObject({
      id: FILE,
      filename: 'receipt.txt',
      previewText: 'Order number: 42',
      downloadUrl: `/api/v1/workspaces/${WORKSPACE}/conversations/${CONVERSATION}/uploads/${FILE}`,
    });
  });

  it('stores agent attachments through the same scanner and private storage without visitor consent', async () => {
    const result = await service.uploadForAgent(
      WORKSPACE,
      CONVERSATION,
      '0190b000-0000-7000-8000-000000000006',
      { filename: 'reply.txt', buffer: Buffer.from('Helpful instructions') },
    );

    expect(conversationOwner).toHaveBeenCalledWith(WORKSPACE, CONVERSATION);
    expect(scan).toHaveBeenCalledWith(Buffer.from('Helpful instructions'));
    expect(insert).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        sensitiveConsent: false,
        uploaderType: 'agent',
        uploadedByUserId: '0190b000-0000-7000-8000-000000000006',
      }),
    );
    expect(result).toMatchObject({ filename: 'reply.txt', uploadedBy: 'agent' });
    expect(storage.blobs.size).toBe(1);
  });

  it('requires explicit consent and rejects a conversation belonging to another contact', async () => {
    await expect(
      service.upload(
        visitor,
        CONVERSATION,
        { filename: 'receipt.txt', buffer: Buffer.from('ok') },
        false,
      ),
    ).rejects.toMatchObject({ code: 'forbidden' });

    conversationBelongsTo.mockResolvedValue(false);
    await expect(
      service.upload(
        visitor,
        CONVERSATION,
        { filename: 'receipt.txt', buffer: Buffer.from('ok') },
        true,
      ),
    ).rejects.toMatchObject({ code: 'not_found' });
    expect(storage.blobs.size).toBe(0);
  });

  it('rejects visitor uploads when the bot has disabled attachments', async () => {
    const disabledVisitor = { ...visitor, bot: { allowAttachments: false } };
    await expect(
      service.upload(
        disabledVisitor,
        CONVERSATION,
        { filename: 'receipt.txt', buffer: Buffer.from('ok') },
        true,
      ),
    ).rejects.toMatchObject({ code: 'forbidden' });
    expect(scan).not.toHaveBeenCalled();
    expect(storage.blobs.size).toBe(0);
  });

  it('rejects malformed, oversized and scanner-unavailable uploads before storing bytes', async () => {
    await expect(
      service.upload(
        visitor,
        CONVERSATION,
        { filename: 'image.png', buffer: Buffer.from('not png') },
        true,
      ),
    ).rejects.toMatchObject({ code: 'unsupported_file_type' });

    await expect(
      service.upload(
        visitor,
        CONVERSATION,
        { filename: 'big.txt', buffer: Buffer.alloc(1024 * 1024 + 1, 65) },
        true,
      ),
    ).rejects.toMatchObject({ code: 'payload_too_large' });

    scan.mockRejectedValue(new Error('clamd offline'));
    await expect(
      service.upload(
        visitor,
        CONVERSATION,
        { filename: 'receipt.txt', buffer: Buffer.from('ok') },
        true,
      ),
    ).rejects.toMatchObject({ status: 503 });
    expect(storage.blobs.size).toBe(0);
  });

  it('rejects infected files before persisting extraction text', async () => {
    scan.mockRejectedValue(new MalwareDetectedError());
    await expect(
      service.upload(
        visitor,
        CONVERSATION,
        { filename: 'receipt.txt', buffer: Buffer.from('eicar') },
        true,
      ),
    ).rejects.toMatchObject({ code: 'validation_failed' });
    expect(insert).not.toHaveBeenCalled();
    expect(storage.blobs.size).toBe(0);
  });

  it('shows bounded OCR text for an image so the visitor can review before sending it', async () => {
    const result = await service.upload(
      visitor,
      CONVERSATION,
      {
        filename: 'receipt.png',
        buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      },
      true,
    );

    expect(extractImage).toHaveBeenCalledOnce();
    expect(result.previewText).toBe('Invoice number: 42');
    expect(insert).toHaveBeenCalledOnce();
  });

  it('retries expired-upload cleanup safely after a partial storage deletion failure', async () => {
    const first: CustomerUploadRow = {
      id: FILE,
      workspace_id: WORKSPACE,
      bot_id: BOT,
      contact_id: CONTACT,
      conversation_id: CONVERSATION,
      storage_key: `${WORKSPACE}/expired-first`,
      filename: 'first.txt',
      mime_type: 'text/plain',
      size_bytes: '3',
      created_at: new Date('2026-01-01T00:00:00.000Z'),
      uploader_type: 'visitor',
    };
    const second: CustomerUploadRow = {
      ...first,
      id: '0190b000-0000-7000-8000-000000000007',
      storage_key: `${WORKSPACE}/expired-second`,
      filename: 'second.txt',
    };
    expiredBatch
      .mockResolvedValueOnce([first, second])
      .mockResolvedValueOnce([first, second])
      .mockResolvedValueOnce([]);
    await storage.put(first.storage_key, Buffer.from('one'));
    await storage.put(second.storage_key, Buffer.from('two'));

    const deleteObject = storage.delete.bind(storage);
    let failSecondDelete = true;
    const deleteSpy = vi.spyOn(storage, 'delete').mockImplementation(async (key) => {
      if (key === second.storage_key && failSecondDelete) {
        failSecondDelete = false;
        throw new Error('temporary storage failure');
      }
      await deleteObject(key);
    });

    await expect(service.deleteExpired()).rejects.toThrow('temporary storage failure');
    expect(await storage.exists(first.storage_key)).toBe(false);
    expect(await storage.exists(second.storage_key)).toBe(true);
    expect(deleteFiles).not.toHaveBeenCalled();

    await expect(service.deleteExpired()).resolves.toBe(2);
    expect(deleteSpy).toHaveBeenCalledTimes(4);
    expect(deleteFiles).toHaveBeenCalledExactlyOnceWith([first.id, second.id]);
    const lastStorageDeleteCall =
      deleteSpy.mock.invocationCallOrder.at(-1) ?? Number.MAX_SAFE_INTEGER;
    const metadataDeleteCall = deleteFiles.mock.invocationCallOrder[0] ?? 0;
    expect(lastStorageDeleteCall).toBeLessThan(metadataDeleteCall);
    expect(await storage.exists(first.storage_key)).toBe(false);
    expect(await storage.exists(second.storage_key)).toBe(false);
  });
});
