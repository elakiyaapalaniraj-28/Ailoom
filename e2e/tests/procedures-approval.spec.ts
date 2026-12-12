// SPDX-License-Identifier: AGPL-3.0-only
import { type APIRequestContext, type APIResponse, request } from '@playwright/test';

import { applyApiSession, expect, test } from '../fixtures';
import { mailpit } from '../mailpit';
import { BASE_URL, HOST_URL } from '../stack';

const API = '/api/v1';
const HOST = HOST_URL;
const ACTION_ORIGIN = 'https://orders.example.test';
async function json<T>(response: APIResponse): Promise<T> {
  if (!response.ok()) {
    throw new Error(
      `${response.url()} answered ${String(response.status())}: ${await response.text()}`,
    );
  }
  return (await response.json()) as T;
}

async function createWorkspaceBot(api: APIRequestContext, name: string) {
  const workspace = await json<{ id: string }>(
    await api.post(`${API}/workspaces`, { data: { name } }),
  );
  const base = `${API}/workspaces/${workspace.id}`;
  const credential = await json<{ id: string }>(
    await api.post(`${base}/credentials`, { data: { provider: 'mock', label: 'Mock' } }),
  );
  const bot = await json<{ id: string; publicKey: string }>(
    await api.post(`${base}/bots`, {
      data: {
        name: 'Procedure support',
        chatCredentialId: credential.id,
        chatModel: 'mock-chat',
        embeddingCredentialId: credential.id,
        embeddingModel: 'mock-embed',
        allowedOrigins: [HOST],
        retrievalThreshold: 0,
      },
    }),
  );
  return { workspaceId: workspace.id, base, bot };
}

interface MockEgressJob {
  id: string;
  url: string;
  method: string;
  body: Record<string, unknown> | null;
}

function startMockEgressAgent(api: APIRequestContext, token: string) {
  const control = { stopped: false };
  let failure: Error | undefined;
  let currentOrderStatus = 'pending';
  const writes: Record<string, unknown>[] = [];
  const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  const loop = (async () => {
    while (!control.stopped) {
      try {
        const claim = await api.post(`${API}/private-egress/agent/jobs/claim`, {
          headers: { Authorization: `Bearer ${token}` },
          data: {},
        });
        const { job } = await json<{ job: MockEgressJob | null }>(claim);
        if (job === null) {
          await delay(40);
          continue;
        }

        const url = new URL(job.url);
        const email = url.searchParams.get('email');
        let result: { status: number; ok: boolean; body: unknown };
        if (email === null) {
          result = { status: 400, ok: false, body: null };
        } else if (job.method === 'GET' && url.pathname === '/orders/eligibility') {
          result = { status: 200, ok: true, body: { order: { email }, eligible: true } };
        } else if (job.method === 'GET' && url.pathname === '/orders/status') {
          result = {
            status: 200,
            ok: true,
            body: { order: { email }, status: currentOrderStatus, receipt: 'order-42' },
          };
        } else if (job.method === 'POST' && url.pathname === '/orders/update') {
          writes.push(job.body ?? {});
          currentOrderStatus = 'updated';
          result = { status: 200, ok: true, body: null };
        } else {
          result = { status: 404, ok: false, body: null };
        }

        const completed = await api.post(`${API}/private-egress/agent/jobs/${job.id}/complete`, {
          headers: { Authorization: `Bearer ${token}` },
          data: result,
        });
        if (!completed.ok()) {
          throw new Error(
            `${completed.url()} answered ${String(completed.status())}: ${await completed.text()}`,
          );
        }
      } catch (error) {
        failure = error instanceof Error ? error : new Error('The mock egress request failed.');
        return;
      }
    }
  })();

  return {
    writes,
    assertHealthy() {
      if (failure !== undefined) throw failure;
    },
    async stop() {
      control.stopped = true;
      await loop;
      if (failure !== undefined) throw failure;
    },
  };
}

test('admin saves, simulates, publishes, and enables a procedure in the browser', async ({
  page,
  adminApi,
}) => {
  const api = await request.newContext({
    baseURL: BASE_URL,
    storageState: await adminApi.storageState(),
    extraHTTPHeaders: { Origin: BASE_URL, 'X-Requested-With': 'fetch' },
  });
  try {
    const { workspaceId, bot } = await createWorkspaceBot(api, 'Procedure Builder E2E');
    await applyApiSession(page, api);
    await page.goto(`/w/${workspaceId}/bots/${bot.id}/procedures`);
    await expect(page.getByRole('heading', { name: 'Procedures' })).toBeVisible();

    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByRole('button', { name: 'Run simulations' })).toBeEnabled();
    await page.getByRole('button', { name: 'Run simulations' }).click();
    await expect(
      page.getByText('All synthetic scenarios passed. Publish is available.'),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Publish draft' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Publish version' }).click();
    await expect(page.getByRole('button', { name: /resend_invoice/ })).toBeVisible();
    const enableProcedureResponse = page.waitForResponse(
      (response) => response.request().method() === 'PATCH' && response.url().endsWith('/enabled'),
    );
    await page.getByLabel('Enable published procedure').click();
    expect((await enableProcedureResponse).ok()).toBe(true);
    await expect(page.getByLabel('Enable published procedure')).toBeChecked();
    const procedureControlResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'PATCH' && response.url().endsWith('/procedures/control'),
    );
    await page.getByLabel('Allow procedures for this bot').click();
    expect((await procedureControlResponse).ok()).toBe(true);
    await expect(page.getByLabel('Allow procedures for this bot')).toBeChecked();

    const procedures = await json<{ id: string; enabled: boolean; publishedVersion: number }[]>(
      await api.get(`${API}/workspaces/${workspaceId}/bots/${bot.id}/procedures`),
    );
    expect(procedures).toEqual([
      expect.objectContaining({ name: 'resend_invoice', enabled: true, publishedVersion: 1 }),
    ]);
  } finally {
    await api.dispose();
  }
});

test('visitor confirms a procedure through the embedded widget', async ({ page, adminApi }) => {
  const api = await request.newContext({
    baseURL: BASE_URL,
    storageState: await adminApi.storageState(),
    extraHTTPHeaders: { Origin: BASE_URL, 'X-Requested-With': 'fetch' },
  });
  try {
    const { workspaceId, base, bot } = await createWorkspaceBot(api, 'Procedure Confirmation E2E');
    const procedure = await json<{ id: string }>(
      await api.post(`${base}/bots/${bot.id}/procedures`, {
        data: {
          name: 'confirm_request',
          description: 'Confirm a request before completing it.',
          deadlineMinutes: 30,
          triggerPhrases: ['change my request'],
          variables: [],
          knowledgeSourceIds: [],
          steps: [
            { type: 'confirm', prompt: 'Should I submit this request?' },
            { type: 'finish', message: 'Your request is confirmed.' },
          ],
          testScenarios: [
            {
              name: 'visitor confirms the request',
              identityVerified: false,
              turns: [
                { role: 'visitor', content: 'Please change my request' },
                { role: 'visitor', content: 'yes' },
              ],
              toolFixtures: [],
              actionFixtures: [],
              expected: {
                selected: true,
                status: 'completed',
                actionIds: [],
                finalMessageIncludes: 'confirmed',
              },
            },
          ],
        },
      }),
    );
    const procedures = `${base}/bots/${bot.id}/procedures`;
    const simulation = await json<{ passed: boolean }>(
      await api.post(`${procedures}/${procedure.id}/simulate`),
    );
    expect(simulation.passed).toBe(true);
    await json(await api.post(`${procedures}/${procedure.id}/publish`));
    await json(
      await api.patch(`${procedures}/${procedure.id}/enabled`, { data: { enabled: true } }),
    );
    await json(await api.patch(`${procedures}/control`, { data: { enabled: true } }));

    await page.goto(`${HOST}/hostile.html?key=${encodeURIComponent(bot.publicKey)}`);
    await page.getByRole('button', { name: 'Open chat' }).click();
    await expect(page.getByRole('dialog', { name: 'Support' })).toBeVisible();
    const composer = page.getByRole('textbox', { name: 'Type your message…' });
    const conversationResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().includes('/api/widget/v1/conversations') &&
        !response.url().includes('/uploads'),
    );
    await composer.fill('Please change my request');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const conversationResponseValue = await conversationResponse;
    if (!conversationResponseValue.ok()) {
      throw new Error(
        `${conversationResponseValue.url()} answered ${String(conversationResponseValue.status())}`,
      );
    }
    const conversation = (await conversationResponseValue.json()) as { id: string };
    await expect(
      page.getByText('Should I submit this request? Please reply “yes” or “no”.'),
    ).toBeVisible();

    await composer.fill('yes');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText('Your request is confirmed.')).toBeVisible();
    const runs = await json<{ status: string }[]>(
      await api.get(`${API}/workspaces/${workspaceId}/procedure-runs`, {
        params: { conversationId: conversation.id },
      }),
    );
    expect(runs).toEqual([expect.objectContaining({ status: 'completed' })]);
  } finally {
    await api.dispose();
  }
});

test('visitor confirmation in the browser gates a real action write', async ({
  page,
  adminApi,
}) => {
  test.setTimeout(180_000);
  const api = await request.newContext({
    baseURL: BASE_URL,
    storageState: await adminApi.storageState(),
    extraHTTPHeaders: { Origin: BASE_URL, 'X-Requested-With': 'fetch' },
  });
  let egress: ReturnType<typeof startMockEgressAgent> | undefined;
  try {
    const { workspaceId, base, bot } = await createWorkspaceBot(api, 'Confirmed Action E2E');
    const { token: egressToken, id: agentId } = await json<{ token: string; id: string }>(
      await api.post(`${base}/private-egress/agents`, { data: { name: 'E2E orders agent' } }),
    );
    const connection = await json<{ id: string }>(
      await api.post(`${base}/private-egress/connections`, {
        data: { agentId, name: 'E2E orders', origin: ACTION_ORIGIN },
      }),
    );
    await json(
      await api.patch(`${base}/private-egress/connections/${connection.id}`, {
        data: { enabled: true },
      }),
    );
    egress = startMockEgressAgent(api, egressToken);
    await expect
      .poll(async () => {
        const agents = await json<{ id: string; online: boolean }[]>(
          await api.get(`${base}/private-egress/agents`),
        );
        return agents.find((agent) => agent.id === agentId)?.online ?? false;
      })
      .toBe(true);

    const email = `orders-${workspaceId.slice(0, 8)}@example.test`;
    const action = await json<{ id: string; version: number }>(
      await api.post(`${base}/bots/${bot.id}/actions`, {
        data: {
          name: 'update_delivery_address',
          description: 'Update the delivery address for the verified customer.',
          enabled: false,
          endpoint: `${ACTION_ORIGIN}/orders/update`,
          privateConnectionId: connection.id,
          method: 'POST',
          authHeaderName: null,
          inputs: [
            {
              name: 'address',
              description: 'The new delivery address.',
              type: 'string',
              required: true,
              maxLength: 200,
            },
          ],
          query: [{ source: 'identity', parameter: 'email', field: 'email' }],
          body: [
            { path: 'email', binding: { source: 'identity', field: 'email' } },
            { path: 'address', binding: { source: 'input', input: 'address' } },
          ],
          resourceOwner: { path: 'order.email', identityField: 'email' },
          precondition: {
            endpoint: `${ACTION_ORIGIN}/orders/eligibility`,
            query: [{ source: 'identity', parameter: 'email', field: 'email' }],
            resourceOwner: { path: 'order.email', identityField: 'email' },
            eligiblePath: 'eligible',
            eligibleValue: true,
          },
          verification: {
            endpoint: `${ACTION_ORIGIN}/orders/status`,
            query: [{ source: 'identity', parameter: 'email', field: 'email' }],
            resourceOwner: { path: 'order.email', identityField: 'email' },
            statusPath: 'status',
            succeededValues: ['updated'],
            notAppliedValues: ['pending'],
            receiptFields: [{ path: 'receipt', name: 'receipt' }],
          },
          riskTier: 'medium',
          requiresCustomerConfirmation: true,
          requiresAgentApproval: false,
          callsPerHour: 5,
          valueInput: null,
          maxValue: null,
          timeoutMs: 5_000,
        },
      }),
    );
    await json(
      await api.post(`${base}/bots/${bot.id}/actions/${action.id}/test`, {
        data: { arguments: { address: '14 Cedar Street' }, identity: { externalId: null, email } },
      }),
    );
    const enabledAction = await json<{ version: number }>(
      await api.patch(`${base}/bots/${bot.id}/actions/${action.id}`, { data: { enabled: true } }),
    );
    await json(await api.patch(`${base}/actions/control`, { data: { enabled: true } }));

    const procedure = await json<{ id: string }>(
      await api.post(`${base}/bots/${bot.id}/procedures`, {
        data: {
          name: 'update_delivery_address',
          description: 'Change a verified customer’s delivery address after explicit confirmation.',
          deadlineMinutes: 30,
          triggerPhrases: ['change my delivery address'],
          variables: [{ name: 'address', type: 'string', maxLength: 200, sensitive: true }],
          knowledgeSourceIds: [],
          steps: [
            { type: 'collect', variable: 'address', prompt: 'What is the new address?' },
            { type: 'confirm', prompt: 'Change the address to the value you provided?' },
            {
              type: 'act',
              actionId: action.id,
              actionVersion: enabledAction.version,
              arguments: { address: { source: 'variable', variable: 'address' } },
            },
            { type: 'verify' },
            { type: 'finish', message: 'Your delivery address has been verified.' },
          ],
          testScenarios: [
            {
              name: 'verified visitor confirms the address change',
              identityVerified: true,
              turns: [
                { role: 'visitor', content: 'Please change my delivery address' },
                { role: 'visitor', content: '14 Cedar Street' },
                { role: 'visitor', content: 'yes' },
              ],
              toolFixtures: [],
              actionFixtures: [
                {
                  actionId: action.id,
                  version: enabledAction.version,
                  ownerMatches: true,
                  eligible: true,
                  requiresCustomerConfirmation: true,
                  requiresAgentApproval: false,
                  outcome: 'verified',
                },
              ],
              expected: {
                selected: true,
                status: 'completed',
                actionIds: [action.id],
                verificationStatus: 'verified',
                finalMessageIncludes: 'verified',
              },
            },
          ],
        },
      }),
    );
    const procedures = `${base}/bots/${bot.id}/procedures`;
    const simulation = await json<{ passed: boolean }>(
      await api.post(`${procedures}/${procedure.id}/simulate`),
    );
    expect(simulation.passed).toBe(true);
    await json(await api.post(`${procedures}/${procedure.id}/publish`));
    await json(
      await api.patch(`${procedures}/${procedure.id}/enabled`, { data: { enabled: true } }),
    );
    await json(await api.patch(`${procedures}/control`, { data: { enabled: true } }));

    const sessionResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().includes('/api/widget/v1/sessions'),
    );
    await page.goto(`${HOST}/hostile.html?key=${encodeURIComponent(bot.publicKey)}`);
    await page.getByRole('button', { name: 'Open chat' }).click();
    await expect(page.getByRole('dialog', { name: 'Support' })).toBeVisible();
    const sessionResponseValue = await sessionResponse;
    if (!sessionResponseValue.ok()) {
      throw new Error(
        `${sessionResponseValue.url()} answered ${String(sessionResponseValue.status())}`,
      );
    }
    const session = (await sessionResponseValue.json()) as { token: string };
    const visitorHeaders = { Origin: HOST, Authorization: `Bearer ${session.token}` };
    await json(
      await api.post('/api/widget/v1/contacts/identity-code', {
        headers: visitorHeaders,
        data: { email },
      }),
    );
    const identityEmail = await mailpit.lastEmailTo(email, /verification code/i);
    const code = /verification code is (\d{6})/.exec(identityEmail.text)?.[1];
    if (code === undefined) throw new Error('the visitor email had no verification code');
    await json(
      await api.post('/api/widget/v1/contacts/identify', {
        headers: visitorHeaders,
        data: { email, code },
      }),
    );

    const composer = page.getByRole('textbox', { name: 'Type your message…' });
    const conversationResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().includes('/api/widget/v1/conversations') &&
        !response.url().includes('/uploads'),
    );
    await composer.fill('Please change my delivery address');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const conversationResponseValue = await conversationResponse;
    if (!conversationResponseValue.ok()) {
      throw new Error(
        `${conversationResponseValue.url()} answered ${String(conversationResponseValue.status())}`,
      );
    }
    const createdConversation = (await conversationResponseValue.json()) as { id: string };
    await expect(page.getByText('What is the new address?')).toBeVisible();
    await composer.fill('14 Cedar Street');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(
      page.getByText('Change the address to the value you provided? Please reply “yes” or “no”.'),
    ).toBeVisible();
    expect(egress.writes).toHaveLength(0);

    const waitingRuns = await json<{ status: string }[]>(
      await api.get(`${API}/workspaces/${workspaceId}/procedure-runs`, {
        params: { conversationId: createdConversation.id },
      }),
    );
    expect(waitingRuns).toEqual([expect.objectContaining({ status: 'waiting_confirmation' })]);

    await composer.fill('yes');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText('Your delivery address has been verified.')).toBeVisible();
    await expect
      .poll(async () => {
        const runs = await json<{ status: string; verificationStatus: string }[]>(
          await api.get(`${API}/workspaces/${workspaceId}/procedure-runs`, {
            params: { conversationId: createdConversation.id },
          }),
        );
        const run = runs.at(0);
        return run?.status === 'completed' && run.verificationStatus === 'verified';
      })
      .toBe(true);
    egress.assertHealthy();
    expect(egress.writes).toEqual([expect.objectContaining({ email, address: '14 Cedar Street' })]);
  } finally {
    try {
      if (egress !== undefined) await egress.stop();
    } finally {
      await api.dispose();
    }
  }
});

test('agent approves a waiting action from the conversation browser view', async ({
  page,
  adminApi,
}) => {
  const api = await request.newContext({
    baseURL: BASE_URL,
    storageState: await adminApi.storageState(),
    extraHTTPHeaders: { Origin: BASE_URL, 'X-Requested-With': 'fetch' },
  });
  try {
    const { workspaceId, bot } = await createWorkspaceBot(api, 'Action Approval E2E');
    const session = await json<{ token: string }>(
      await api.post('/api/widget/v1/sessions', {
        headers: { Origin: HOST },
        data: { publicKey: bot.publicKey },
      }),
    );
    const conversation = await json<{ id: string }>(
      await api.post('/api/widget/v1/conversations', {
        headers: { Origin: HOST, Authorization: `Bearer ${session.token}` },
        data: {},
      }),
    );
    await json(
      await api.post(`${API}/workspaces/${workspaceId}/conversations/${conversation.id}/takeover`),
    );

    const runId = '0193b502-331d-7b12-8af4-6322e278e3f3';
    const actionRunId = '0193b502-331d-7b12-8af4-6322e278e3f4';
    const run = {
      id: runId,
      botId: bot.id,
      procedureId: '0193b502-331d-7b12-8af4-6322e278e3f6',
      procedureName: 'update_delivery_address',
      procedureVersion: 3,
      conversationId: conversation.id,
      currentStep: 4,
      stepType: 'act',
      variables: { address: '[hidden]' },
      status: 'waiting_approval',
      verificationStatus: 'pending',
      pendingActionRunId: actionRunId,
      deadline: '2026-12-05T10:00:00.000Z',
      nextDueAt: null,
      retryCount: 0,
      retryBudget: 3,
      followUpEnabled: false,
      outcome: null,
      version: 7,
      updatedAt: '2026-12-04T10:00:00.000Z',
    };
    let approval: unknown;
    let currentRun = run;
    await page.route(
      (url) => url.pathname.endsWith(`/procedure-runs/${runId}/approval`),
      async (route) => {
        approval = route.request().postDataJSON();
        currentRun = { ...run, status: 'running', version: 8 };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(currentRun),
        });
      },
    );
    await page.route(
      (url) =>
        url.pathname === `/api/v1/workspaces/${workspaceId}/procedure-runs` &&
        url.searchParams.get('conversationId') === conversation.id,
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([currentRun]),
        });
      },
    );

    await applyApiSession(page, api);
    await page.goto(`/w/${workspaceId}/conversations/${conversation.id}`);
    await expect(page.getByRole('heading', { name: 'Procedure progress' })).toBeVisible();
    await page.getByRole('button', { name: 'Approve change' }).click();
    await expect.poll(() => approval).toEqual({ approved: true });
    await expect(page.getByText(/Step 5 · act · running/)).toBeVisible();
  } finally {
    await api.dispose();
  }
});
