// SPDX-License-Identifier: AGPL-3.0-only
import { type APIRequestContext, type APIResponse, type Page, request } from '@playwright/test';

import { applyApiSession, expect, test } from '../fixtures';
import { BASE_URL, HOST_URL } from '../stack';

const API = '/api/v1';
const HOST = HOST_URL;

async function json<T>(response: APIResponse): Promise<T> {
  if (!response.ok())
    throw new Error(
      `${response.url()} answered ${String(response.status())}: ${await response.text()}`,
    );
  return (await response.json()) as T;
}

async function logIn(page: Page, api: APIRequestContext): Promise<void> {
  await applyApiSession(page, api);
}

test('creates a dataset, adds cases, runs it, and opens the results', async ({
  page,
  adminApi,
}) => {
  test.setTimeout(180_000);
  const api = await request.newContext({
    baseURL: BASE_URL,
    storageState: await adminApi.storageState(),
    extraHTTPHeaders: { Origin: BASE_URL, 'X-Requested-With': 'fetch' },
  });
  const workspace = await json<{ id: string }>(
    await api.post(`${API}/workspaces`, { data: { name: 'Eval Suite E2E' } }),
  );
  const base = `${API}/workspaces/${workspace.id}`;
  const credential = await json<{ id: string }>(
    await api.post(`${base}/credentials`, { data: { provider: 'mock', label: 'Eval mock' } }),
  );
  const bot = await json<{ id: string }>(
    await api.post(`${base}/bots`, {
      data: {
        name: 'Eval support',
        chatCredentialId: credential.id,
        chatModel: 'mock-chat',
        embeddingCredentialId: credential.id,
        embeddingModel: 'mock-embed',
        allowedOrigins: [HOST],
        retrievalThreshold: 0,
      },
    }),
  );

  await logIn(page, api);
  await page.goto(`/w/${workspace.id}/bots/${bot.id}/evaluate`);
  await page.getByLabel('New dataset name').fill('Smoke cases');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.locator('#eval-dataset option:checked')).toHaveText('Smoke cases (0 cases)');
  const cases: [string, string][] = [
    ['Where is the support team?', 'Contact support by email.'],
    ['When will support reply?', 'The team replies within one business day.'],
  ];
  for (const [question, answer] of cases) {
    await page.getByLabel('Question').fill(question);
    await page.getByLabel('Expected answer').fill(answer);
    await page.getByRole('button', { name: 'Add case' }).click();
    await expect(page.getByText(question)).toBeVisible();
  }
  await page.getByRole('button', { name: 'Start run' }).click();
  await expect(page.getByText(/completed · (?:Semantic|Hybrid) · 2\/2/)).toBeVisible({
    timeout: 120_000,
  });
  await page
    .getByRole('button', { name: /20\d\d-/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Run results' })).toBeVisible();
  await expect(page.getByText(/Failed · escalated/).first()).toBeVisible();
  await expect(page.getByText(/I couldn't find that in our help content/).first()).toBeVisible();
  await api.dispose();
});
