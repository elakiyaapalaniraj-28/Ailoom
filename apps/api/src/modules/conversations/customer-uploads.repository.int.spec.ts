// SPDX-License-Identifier: AGPL-3.0-only
import type { DataSource } from 'typeorm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { getTestDataSource, resetDatabase } from '../../../test/helpers/db';
import { createUser, createWorkspace } from '../../../test/helpers/factories';
import { loadConfig } from '../../common/config';
import { MemoryStorage } from '../../common/storage';
import { CustomerUploadsRepository } from './customer-uploads.repository';
import { CustomerUploadsService } from './customer-uploads.service';

let ds: DataSource;
let repository: CustomerUploadsRepository;

beforeAll(async () => {
  ds = await getTestDataSource();
  repository = new CustomerUploadsRepository(ds);
});

beforeEach(async () => {
  await resetDatabase(ds);
});

async function fixture(email: string, label: string) {
  const { user } = await createUser({ ds }, { email });
  const workspace = await createWorkspace({ ds }, user, label);
  const credentials = await ds.query<{ id: string }[]>(
    `INSERT INTO provider_credentials (workspace_id, provider, label)
     VALUES ($1, 'mock', $2) RETURNING id`,
    [workspace.id, `${label} credentials`],
  );
  const credentialId = credentials[0]?.id;
  if (credentialId === undefined) throw new Error('Expected test credentials to be inserted.');
  const bots = await ds.query<{ id: string }[]>(
    `INSERT INTO bots (workspace_id, name, public_key, chat_credential_id, chat_model,
                       embedding_credential_id, embedding_model, embedding_dim)
     VALUES ($1, $2, $3, $4, 'mock:chat', $4, 'local:test', 384) RETURNING id`,
    [workspace.id, `${label} bot`, `pk_${label.replace(/\W/g, '_')}`, credentialId],
  );
  const botId = bots[0]?.id;
  if (botId === undefined) throw new Error('Expected test bot to be inserted.');
  const contacts = await ds.query<{ id: string }[]>(
    'INSERT INTO contacts (workspace_id) VALUES ($1) RETURNING id',
    [workspace.id],
  );
  const contactId = contacts[0]?.id;
  if (contactId === undefined) throw new Error('Expected test contact to be inserted.');
  const conversations = await ds.query<{ id: string }[]>(
    'INSERT INTO conversations (workspace_id, bot_id, contact_id) VALUES ($1, $2, $3) RETURNING id',
    [workspace.id, botId, contactId],
  );
  const conversationId = conversations[0]?.id;
  if (conversationId === undefined) throw new Error('Expected test conversation to be inserted.');
  return { workspaceId: workspace.id, botId, contactId, conversationId };
}

describe('CustomerUploadsRepository', () => {
  it('scopes visitor and staff access and deletes metadata with the owning file', async () => {
    const owner = await fixture('upload-owner@example.com', 'Upload owner');
    const other = await fixture('upload-other@example.com', 'Upload other');
    const upload = await ds.transaction((manager) =>
      repository.insert(manager, {
        ...owner,
        storageKey: `${owner.workspaceId}/upload-object`,
        filename: 'receipt.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 128,
        sha256: 'a'.repeat(64),
        sensitiveConsent: true,
        expiresAt: new Date(Date.now() + 60_000),
      }),
    );

    await expect(
      repository.findForVisitor(
        owner.workspaceId,
        owner.botId,
        owner.contactId,
        owner.conversationId,
        upload.id,
      ),
    ).resolves.toMatchObject({ id: upload.id, filename: 'receipt.pdf' });
    await expect(
      repository.findForVisitor(
        other.workspaceId,
        other.botId,
        other.contactId,
        other.conversationId,
        upload.id,
      ),
    ).resolves.toBeNull();
    await expect(
      repository.findForStaff(other.workspaceId, owner.conversationId, upload.id),
    ).resolves.toBeNull();
    await expect(
      repository.delete(other.workspaceId, owner.conversationId, upload.id),
    ).resolves.toBe(false);
    await expect(
      repository.findForStaff(owner.workspaceId, owner.conversationId, upload.id),
    ).resolves.toMatchObject({
      id: upload.id,
      workspace_id: owner.workspaceId,
    });

    await expect(
      repository.delete(owner.workspaceId, owner.conversationId, upload.id),
    ).resolves.toBe(true);
    await expect(
      repository.findForStaff(owner.workspaceId, owner.conversationId, upload.id),
    ).resolves.toBeNull();
  });

  it('returns only expired uploads for storage cleanup', async () => {
    const owner = await fixture('upload-expiry@example.com', 'Upload expiry');
    const expired = await ds.transaction((manager) =>
      repository.insert(manager, {
        ...owner,
        storageKey: `${owner.workspaceId}/expired-object`,
        filename: 'old.txt',
        mimeType: 'text/plain',
        sizeBytes: 3,
        sha256: 'b'.repeat(64),
        sensitiveConsent: true,
        expiresAt: new Date(Date.now() - 1_000),
      }),
    );
    const active = await ds.transaction((manager) =>
      repository.insert(manager, {
        ...owner,
        storageKey: `${owner.workspaceId}/active-object`,
        filename: 'new.txt',
        mimeType: 'text/plain',
        sizeBytes: 3,
        sha256: 'c'.repeat(64),
        sensitiveConsent: true,
        expiresAt: new Date(Date.now() + 60_000),
      }),
    );
    const storage = new MemoryStorage();
    const expiredKey = `${owner.workspaceId}/expired-object`;
    const activeKey = `${owner.workspaceId}/active-object`;
    await storage.put(expiredKey, Buffer.from('old'));
    await storage.put(activeKey, Buffer.from('new'));
    const uploads = new CustomerUploadsService(
      ds,
      repository,
      storage,
      {} as never,
      { extract: () => Promise.resolve(null) },
      loadConfig({
        NODE_ENV: 'test',
        PUBLIC_URL: 'https://support.example.com',
        DATABASE_URL: 'postgres://user:pass@localhost:5432/ailoom',
        AUTH_SECRET: 'a'.repeat(32),
        WIDGET_SECRET: 'w'.repeat(32),
        ENCRYPTION_KEYS: `v1:${'ab'.repeat(32)}`,
        CUSTOMER_UPLOAD_MAX_MB: '1',
      }),
    );

    await expect(uploads.deleteExpired()).resolves.toBe(1);
    await expect(storage.exists(expiredKey)).resolves.toBe(false);
    await expect(storage.exists(activeKey)).resolves.toBe(true);
    await expect(
      repository.findForStaff(owner.workspaceId, owner.conversationId, expired.id),
    ).resolves.toBeNull();
    await expect(
      repository.findForStaff(owner.workspaceId, owner.conversationId, active.id),
    ).resolves.toMatchObject({
      id: active.id,
    });
  });
});
