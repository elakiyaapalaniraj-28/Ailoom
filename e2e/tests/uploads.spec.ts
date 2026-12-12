// SPDX-License-Identifier: AGPL-3.0-only
import { type APIRequestContext, type APIResponse, type Page, request } from '@playwright/test';

import { applyApiSession, expect, test } from '../fixtures';
import { BASE_URL, HOST_URL } from '../stack';

const API = '/api/v1';
const HOST = HOST_URL;
interface Created {
  id: string;
  publicKey?: string;
}

async function json<T>(response: APIResponse): Promise<T> {
  if (!response.ok()) {
    throw new Error(
      `${response.url()} answered ${String(response.status())}: ${await response.text()}`,
    );
  }
  return (await response.json()) as T;
}

async function logIn(page: Page, api: APIRequestContext): Promise<void> {
  await applyApiSession(page, api);
}

test('admins enable compatible visitor uploads and both sides can exchange scanned files', async ({
  browser,
  page,
  adminApi,
}) => {
  test.setTimeout(120_000);
  const api = await request.newContext({
    baseURL: BASE_URL,
    storageState: await adminApi.storageState(),
    extraHTTPHeaders: { Origin: BASE_URL, 'X-Requested-With': 'fetch' },
  });
  const workspace = await json<Created>(
    await api.post(`${API}/workspaces`, { data: { name: 'Attachment E2E' } }),
  );
  const base = `${API}/workspaces/${workspace.id}`;
  const credential = await json<Created>(
    await api.post(`${base}/credentials`, { data: { provider: 'mock', label: 'Mock' } }),
  );
  const bot = await json<Created>(
    await api.post(`${base}/bots`, {
      data: {
        name: 'Support',
        chatCredentialId: credential.id,
        chatModel: 'mock-chat',
        embeddingCredentialId: credential.id,
        embeddingModel: 'mock-embed',
        allowedOrigins: [HOST],
        allowAttachments: false,
      },
    }),
  );
  if (bot.publicKey === undefined) throw new Error('the bot has no public key');

  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await logIn(admin, api);
  await admin.goto(`/w/${workspace.id}/bots/${bot.id}/behavior`);
  const allowUploads = admin.getByRole('checkbox', { name: 'Allow visitors to attach files' });
  await expect(allowUploads).toBeEnabled();
  await allowUploads.check();
  await admin.getByRole('button', { name: 'Save changes' }).click();
  await expect(admin.getByText('Saved.', { exact: true })).toBeVisible();

  await page.goto(`${HOST}/hostile.html?key=${encodeURIComponent(bot.publicKey)}`);
  await page.getByRole('button', { name: 'Open chat' }).click();
  await expect(page.getByRole('dialog', { name: 'Support' })).toBeVisible();
  const visitorUpload = page.getByLabel('Attach a file');
  await expect(visitorUpload).toBeVisible();
  await page.getByLabel(/I consent to AiLoom processing this file/).check();
  await visitorUpload.setInputFiles({
    name: 'visitor-note.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('The order number is 42.'),
  });
  const conversationResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response.url().includes('/api/widget/v1/conversations') &&
      !response.url().includes('/uploads'),
  );
  await page.getByRole('button', { name: 'Attach a file', exact: true }).last().click();
  const conversationResponseValue = await conversationResponse;
  if (!conversationResponseValue.ok()) {
    throw new Error(
      `${conversationResponseValue.url()} answered ${String(conversationResponseValue.status())}`,
    );
  }
  const conversation = (await conversationResponseValue.json()) as { id: string };
  await expect(page.getByText('visitor-note.txt', { exact: true })).toBeVisible();

  await admin.goto(`/w/${workspace.id}/conversations/${conversation.id}`);
  await expect(admin.getByRole('heading', { name: 'Attachments' })).toBeVisible();
  await admin.getByLabel('Attach file').setInputFiles({
    name: 'agent-guide.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Here is the setup guide.'),
  });
  await expect(admin.getByText(/agent-guide.txt.*agent/)).toBeVisible();
  await expect(page.getByText('agent-guide.txt', { exact: true })).toBeVisible();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download' }).last().click();
  expect((await download).suggestedFilename()).toBe('agent-guide.txt');

  await adminContext.close();
  await api.dispose();
});

test('agents can block a visitor or the conversation IP from the inbox', async ({
  browser,
  adminApi,
}) => {
  test.setTimeout(120_000);
  const api = await request.newContext({
    baseURL: BASE_URL,
    storageState: await adminApi.storageState(),
    extraHTTPHeaders: { Origin: BASE_URL, 'X-Requested-With': 'fetch' },
  });
  const workspace = await json<Created>(
    await api.post(`${API}/workspaces`, { data: { name: 'Visitor blocking E2E' } }),
  );
  const base = `${API}/workspaces/${workspace.id}`;
  const credential = await json<Created>(
    await api.post(`${base}/credentials`, { data: { provider: 'mock', label: 'Mock' } }),
  );
  const bot = await json<Created>(
    await api.post(`${base}/bots`, {
      data: {
        name: 'Support',
        chatCredentialId: credential.id,
        chatModel: 'mock-chat',
        embeddingCredentialId: credential.id,
        embeddingModel: 'mock-embed',
        allowedOrigins: [HOST],
      },
    }),
  );
  if (bot.publicKey === undefined) throw new Error('the bot has no public key');

  const widgetHeaders = { Origin: HOST };
  const session = await json<{ token: string }>(
    await api.post('/api/widget/v1/sessions', {
      headers: widgetHeaders,
      data: { publicKey: bot.publicKey },
    }),
  );
  const conversation = await json<{ id: string }>(
    await api.post('/api/widget/v1/conversations', {
      headers: { ...widgetHeaders, Authorization: `Bearer ${session.token}` },
      data: {},
    }),
  );

  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await logIn(admin, api);
  await admin.goto(`/w/${workspace.id}/conversations/${conversation.id}`);
  await expect(admin.getByRole('region', { name: 'Visitor access' })).toBeVisible();

  await admin.getByRole('button', { name: 'Block visitor', exact: true }).click();
  await expect(admin.getByRole('button', { name: 'Unblock visitor', exact: true })).toBeVisible();
  const contactBlocked = await api.get('/api/widget/v1/conversations/current', {
    headers: { ...widgetHeaders, Authorization: `Bearer ${session.token}` },
  });
  expect(contactBlocked.status()).toBe(403);

  await admin.getByRole('button', { name: 'Unblock visitor', exact: true }).click();
  await expect(admin.getByRole('button', { name: 'Block visitor', exact: true })).toBeVisible();
  await expect(
    await api.get('/api/widget/v1/conversations/current', {
      headers: { ...widgetHeaders, Authorization: `Bearer ${session.token}` },
    }),
  ).toBeOK();

  await admin.getByRole('button', { name: 'Block visitor IP', exact: true }).click();
  await expect(
    admin.getByRole('button', { name: 'Unblock visitor IP', exact: true }),
  ).toBeVisible();
  const ipBlocked = await api.post('/api/widget/v1/sessions', {
    headers: widgetHeaders,
    data: { publicKey: bot.publicKey },
  });
  expect(ipBlocked.status()).toBe(403);

  await admin.getByRole('button', { name: 'Unblock visitor IP', exact: true }).click();
  await expect(admin.getByRole('button', { name: 'Block visitor IP', exact: true })).toBeEnabled();
  const unblockedSession = await api.post('/api/widget/v1/sessions', {
    headers: widgetHeaders,
    data: { publicKey: bot.publicKey },
  });
  expect(unblockedSession.ok()).toBe(true);

  await adminContext.close();
  await api.dispose();
});
