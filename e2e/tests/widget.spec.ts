// SPDX-License-Identifier: AGPL-3.0-only
import AxeBuilder from '@axe-core/playwright';
import { type APIRequestContext, type APIResponse, type Page } from '@playwright/test';
import { request as playwrightRequest } from '@playwright/test';

import { expect, test } from '../fixtures';
import { BASE_URL, HOST_LOOPBACK_URL, HOST_URL } from '../stack';

const API = '/api/v1';
const HOST = HOST_URL;
const ORIGIN = HOST;
const FAQ =
  'Refunds are processed within five business days. Contact support with your order number to start a return.';

interface Seed {
  workspaceId: string;
  credentialId: string;
  botId: string;
  publicKey: string;
}

interface CreatedWorkspace {
  id: string;
}

interface CreatedCredential {
  id: string;
}

interface CreatedBot {
  id: string;
  publicKey: string;
}

interface CreatedSource {
  id: string;
  status: string;
}

interface TestRetrieval {
  results: { title: string; used: boolean }[];
}

interface InteractionSeed {
  publicKey: string;
}

const INTERACTIONS = {
  cards: [
    {
      id: 'returns',
      title: 'Returns',
      description: 'Read our return policy.',
      imageUrl: null,
      imageAlt: '',
      linkUrl: 'https://help.example.test/returns',
      linkLabel: 'Read returns policy',
    },
    {
      id: 'shipping',
      title: 'Shipping',
      description: 'Track a shipment or check delivery estimates.',
      imageUrl: null,
      imageAlt: '',
      linkUrl: 'https://help.example.test/shipping',
      linkLabel: 'Shipping details',
    },
    {
      id: 'billing',
      title: 'Billing',
      description: 'Understand invoices and payment methods.',
      imageUrl: null,
      imageAlt: '',
      linkUrl: 'https://help.example.test/billing',
      linkLabel: 'Billing help',
    },
  ],
  quickReplies: [
    { id: 'order-status', label: 'Where is my order?', prompt: 'Check order status for ORD-204.' },
  ],
  form: {
    title: 'Contact support',
    description: 'Share the details our team needs to help.',
    submitLabel: 'Send request',
    fields: [
      { id: 'order-number', label: 'Order number', type: 'text' as const, required: true },
      { id: 'email', label: 'Email', type: 'email' as const, required: true },
      {
        id: 'topic',
        label: 'Topic',
        type: 'select' as const,
        required: true,
        options: ['Order status', 'Returns'],
      },
    ],
  },
};

async function json<T>(response: APIResponse): Promise<T> {
  if (!response.ok()) {
    throw new Error(
      `${response.url()} answered ${String(response.status())}: ${await response.text()}`,
    );
  }
  return (await response.json()) as T;
}

/** Creates a workspace, a mock credential, a bot for the host origin and one text source. */
async function seed(api: APIRequestContext): Promise<Seed> {
  const workspace = await json<CreatedWorkspace>(
    await api.post(`${API}/workspaces`, { data: { name: 'Widget E2E' } }),
  );
  const base = `${API}/workspaces/${workspace.id}`;

  const credential = await json<CreatedCredential>(
    await api.post(`${base}/credentials`, { data: { provider: 'mock', label: 'Mock' } }),
  );

  const bot = await json<CreatedBot>(
    await api.post(`${base}/bots`, {
      data: {
        name: 'Support',
        chatCredentialId: credential.id,
        chatModel: 'mock-chat',
        embeddingCredentialId: credential.id,
        embeddingModel: 'mock-embed',
        allowedOrigins: [ORIGIN],
        // The mock embedding is hash-based, not semantic: a zero threshold keeps retrieval
        // deterministic so the answer can cite the pasted document.
        retrievalThreshold: 0,
      },
    }),
  );

  const source = await json<CreatedSource>(
    await api.post(`${base}/bots/${bot.id}/sources`, {
      data: { type: 'text', title: 'Refund policy', body: FAQ },
    }),
  );

  // `ready` means extraction finished; the worker still has to embed the chunks. Wait for the
  // same selection the answer uses, otherwise the first question can race the embeddings and
  // get the fallback answer.
  await expect
    .poll(
      async () => {
        const detail = await json<CreatedSource>(
          await api.get(`${base}/bots/${bot.id}/sources/${source.id}`),
        );
        return detail.status;
      },
      { timeout: 120_000, message: 'the knowledge source becomes ready' },
    )
    .toBe('ready');
  await expect
    .poll(
      async () => {
        const retrieval = await json<TestRetrieval>(
          await api.post(`${base}/bots/${bot.id}/test-retrieval`, { data: { query: FAQ } }),
        );
        return retrieval.results.some((result) => result.used && result.title === 'Refund policy');
      },
      { timeout: 120_000, message: 'the seeded chunk becomes searchable' },
    )
    .toBe(true);

  return {
    workspaceId: workspace.id,
    credentialId: credential.id,
    botId: bot.id,
    publicKey: bot.publicKey,
  };
}

async function seedInteractions(api: APIRequestContext, seeded: Seed): Promise<InteractionSeed> {
  const bot = await json<CreatedBot>(
    await api.post(`${API}/workspaces/${seeded.workspaceId}/bots`, {
      data: {
        name: 'Interaction Support',
        chatCredentialId: seeded.credentialId,
        chatModel: 'mock-chat',
        embeddingCredentialId: seeded.credentialId,
        embeddingModel: 'mock-embed',
        allowedOrigins: [ORIGIN],
        appearance: {
          displayName: 'Interaction Support',
          themeColor: '#c7f36b',
          position: 'right',
          welcomeMessage: 'Hi! How can I help?',
          avatarUrl: null,
          privacyUrl: null,
        },
        widgetInteractions: INTERACTIONS,
      },
    }),
  );
  return { publicKey: bot.publicKey };
}

function hostUrl(path: string, publicKey: string, locale?: string): string {
  const params = new URLSearchParams({ key: publicKey });
  if (locale !== undefined) params.set('locale', locale);
  return `${HOST}/${path}?${params}`;
}

/** Opens the host page, waits for the launcher, and opens the booted panel. */
async function open(page: Page, path: string, publicKey: string, locale?: string): Promise<void> {
  const booted = page.waitForResponse((response) =>
    response.url().includes('/api/widget/v1/conversations/current'),
  );
  await page.goto(hostUrl(path, publicKey, locale));
  const launcher = page.getByRole('button', { name: 'Open chat' });
  await expect(launcher).toBeVisible();
  await launcher.click();
  await booted;
  await expect(page.getByRole('dialog', { name: 'Support' })).toBeVisible();
}

function composer(page: Page) {
  return page.getByRole('textbox', { name: 'Type your message…' });
}

/** Sends a message and waits for the mock provider's streamed answer. */
async function ask(page: Page, text: string): Promise<void> {
  await composer(page).fill(text);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText(/Mock answer about/).last()).toBeVisible();
}

test.describe('widget on host pages', () => {
  let seedData: Seed;
  let interactionSeed: InteractionSeed;

  test.beforeAll(async ({ adminApi }) => {
    const api = await playwrightRequest.newContext({
      baseURL: BASE_URL,
      storageState: await adminApi.storageState(),
      extraHTTPHeaders: {
        // The admin API requires both on every mutating request (CSRF guard).
        Origin: BASE_URL,
        'X-Requested-With': 'fetch',
      },
    });
    try {
      seedData = await seed(api);
      interactionSeed = await seedInteractions(api, seedData);
    } finally {
      await api.dispose();
    }
  });

  test('survives aggressive host CSS and renders readable messages', async ({ page }) => {
    await open(page, 'hostile.html', seedData.publicKey);
    await ask(page, FAQ);

    const font = await page
      .locator('.ailoom-message[data-role="ai"]')
      .last()
      .evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
    expect(font).toBeGreaterThanOrEqual(14);
    expect(await page.getByRole('dialog', { name: 'Support' }).isVisible()).toBe(true);
  });

  test('loads, answers and logs no CSP violations under a strict policy', async ({ page }) => {
    const violations: string[] = [];
    page.on('console', (message) => {
      if (
        message.type() === 'error' &&
        /Content Security Policy|Refused to/i.test(message.text())
      ) {
        violations.push(message.text());
      }
    });
    page.on('pageerror', (error) => violations.push(error.message));

    await open(page, 'strict-csp.html', seedData.publicKey);
    await ask(page, FAQ);

    expect(violations).toEqual([]);
  });

  test('persists across SPA route changes and keeps the conversation', async ({ page }) => {
    await open(page, 'spa.html', seedData.publicKey);
    await ask(page, FAQ);

    await page.getByRole('button', { name: 'Browse products' }).click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(page.getByRole('dialog', { name: 'Support' })).toBeVisible();
    await expect(page.getByText(/Mock answer about/)).toHaveCount(1);

    await ask(page, FAQ);
    await expect(page.getByText(/Mock answer about/)).toHaveCount(2);
  });

  test('answers with citations and records a thumbs down', async ({ page }) => {
    await open(page, 'hostile.html', seedData.publicKey);
    await ask(page, FAQ);

    // A pasted text source has no URL, so its citation renders as plain text.
    await expect(page.getByText('Refund policy')).toBeVisible();

    const down = page.getByRole('button', { name: 'Not helpful' });
    await down.click();
    await expect(down).toHaveAttribute('aria-pressed', 'true');
  });

  test('marks an interrupted answer and retries once back online', async ({ page, context }) => {
    await open(page, 'hostile.html', seedData.publicKey);
    await ask(page, FAQ);

    await context.setOffline(true);
    await composer(page).fill(FAQ);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText('This answer was interrupted.')).toBeVisible();

    await context.setOffline(false);
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByText(/Mock answer about/)).toHaveCount(2);
  });

  test('fills a mobile viewport and keeps the composer reachable', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, 'hostile.html', seedData.publicKey);

    const panel = page.getByRole('dialog', { name: 'Support' });
    await expect.poll(async () => (await panel.boundingBox())?.width).toBe(390);
    await expect.poll(async () => (await panel.boundingBox())?.height).toBe(844);

    // A shorter viewport stands in for the software keyboard opening.
    await page.setViewportSize({ width: 390, height: 500 });
    await expect(composer(page)).toBeVisible();
    const composerBox = await composer(page).boundingBox();
    expect(composerBox).not.toBeNull();
    expect((composerBox?.y ?? 0) + (composerBox?.height ?? 0)).toBeLessThanOrEqual(500);
  });

  test('loads non-English locales and falls back to English without mobile overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });

    for (const { locale, closeLabel } of [
      { locale: 'es', closeLabel: 'Cerrar chat' },
      { locale: 'de', closeLabel: 'Chat schließen' },
      { locale: 'xx', closeLabel: 'Close chat' },
    ]) {
      await open(page, 'hostile.html', seedData.publicKey, locale);

      const panel = page.getByRole('dialog', { name: 'Support' });
      await expect(panel.getByRole('button', { name: closeLabel })).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
        .toBe(true);
      await expect
        .poll(() => panel.evaluate((element) => element.scrollWidth <= element.clientWidth))
        .toBe(true);
    }
  });

  test('has no serious or critical axe violations with the panel open', async ({ page }) => {
    await open(page, 'hostile.html', seedData.publicKey);
    await ask(page, FAQ);

    const results = await new AxeBuilder({ page }).include('ailoom-chat').analyze();
    const blocking = results.violations.filter(
      (violation) => violation.impact === 'serious' || violation.impact === 'critical',
    );
    expect(blocking).toEqual([]);
  });

  test('sends only the configured quick-reply prompt', async ({ page }) => {
    await open(page, 'hostile.html', interactionSeed.publicKey);
    const messageRequest = page.waitForRequest(
      (request) => request.method() === 'POST' && request.url().includes('/messages'),
    );
    await page.getByRole('button', { name: 'Where is my order?' }).click();

    const request = await messageRequest;
    expect(request.postDataJSON()).toEqual({ content: 'Check order status for ORD-204.' });
    await expect(page.locator('.ailoom-message[data-role="visitor"]').last()).toHaveText(
      'Check order status for ORD-204.',
    );
  });

  test('supports keyboard, carousel, links, and an accessible validated form on mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 'hostile.html', interactionSeed.publicKey);

    const dialog = page.getByRole('dialog', { name: 'Interaction Support' });
    const panelBox = await dialog.boundingBox();
    expect(panelBox?.width).toBe(390);
    expect(panelBox?.height).toBe(844);

    const assertNoBlockingAxeViolations = async (): Promise<void> => {
      const results = await new AxeBuilder({ page }).include('ailoom-chat').analyze();
      const blocking = results.violations.filter(
        (violation) => violation.impact === 'serious' || violation.impact === 'critical',
      );
      expect(blocking).toEqual([]);
    };
    await assertNoBlockingAxeViolations();

    // Opening the panel focuses the composer. Reverse-tab through every interaction to prove
    // keyboard users can reach fields, quick replies, card links, carousel controls, and submit.
    const reverseTabTo = async (locator: ReturnType<Page['getByRole']>): Promise<void> => {
      await page.keyboard.press('Shift+Tab');
      await expect(locator).toBeFocused();
      await expect(locator).toHaveCSS('outline-style', 'solid');
    };
    await reverseTabTo(page.getByRole('button', { name: 'Send request' }));
    await reverseTabTo(page.getByLabel('Topic'));
    await reverseTabTo(page.getByLabel('Email'));
    await reverseTabTo(page.getByLabel('Order number'));
    await reverseTabTo(page.getByRole('button', { name: 'Where is my order?' }));
    await reverseTabTo(page.getByRole('link', { name: 'Billing help' }));
    await reverseTabTo(page.getByRole('link', { name: 'Shipping details' }));
    await reverseTabTo(page.getByRole('link', { name: 'Read returns policy' }));
    await reverseTabTo(page.getByRole('button', { name: 'Next links' }));
    await reverseTabTo(page.getByRole('button', { name: 'Previous links' }));
    await reverseTabTo(page.getByRole('button', { name: 'Close chat' }));
    await reverseTabTo(page.getByRole('button', { name: 'Talk to a human' }));
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Close chat' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('button', { name: 'Talk to a human' })).toBeFocused();
    // Attachments are disabled by default, so the file control is absent from the tab order.
    await expect(page.getByLabel('Attach a file')).toHaveCount(0);

    const rail = page.locator('.ailoom-card-rail');
    await page.getByRole('button', { name: 'Next links' }).click();
    await expect.poll(() => rail.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    const afterNext = await rail.evaluate((element) => element.scrollLeft);
    await page.getByRole('button', { name: 'Previous links' }).click();
    await expect.poll(() => rail.evaluate((element) => element.scrollLeft)).toBeLessThan(afterNext);

    await page
      .context()
      .route('https://help.example.test/**', (route) =>
        route.fulfill({ status: 200, contentType: 'text/html', body: 'Help page' }),
      );
    const popupPromise = page.waitForEvent('popup');
    await page.getByRole('link', { name: 'Read returns policy' }).click();
    const popup = await popupPromise;
    await expect(popup).toHaveURL('https://help.example.test/returns');
    expect(page.url()).toContain('/hostile.html');
    await popup.close();

    const form = page.locator('form.ailoom-interaction-form');
    await page.getByRole('button', { name: 'Send request' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toHaveText('Please complete each required field with a valid answer.');
    await expect(page.getByLabel('Order number')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Order number')).toHaveAttribute(
      'aria-describedby',
      'ailoom-interaction-error',
    );
    await assertNoBlockingAxeViolations();

    // Complete the form with the keyboard from the invalid field, then submit with Enter.
    await page.keyboard.type('ORD-204');
    await page.keyboard.press('Tab');
    await page.keyboard.type('visitor@example.com');
    await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Send request' })).toBeFocused();

    const messageRequest = page.waitForRequest(
      (request) => request.method() === 'POST' && request.url().includes('/messages'),
    );
    await page.keyboard.press('Enter');
    const request = await messageRequest;
    expect(request.postDataJSON()).toEqual({
      content: 'Contact support\nOrder number: ORD-204\nEmail: visitor@example.com\nTopic: Returns',
    });
    await expect(page.locator('.ailoom-message[data-role="visitor"]')).toHaveCount(1);
    await expect(
      page.getByRole('status').filter({ hasText: 'Your details were added to the conversation.' }),
    ).toHaveText('Your details were added to the conversation.');
    await assertNoBlockingAxeViolations();
    await expect(form).toHaveCount(0);
  });

  test('shows unavailable on an origin the bot does not allow', async ({ page }) => {
    await page.goto(
      `${HOST_LOOPBACK_URL}/hostile.html?key=${encodeURIComponent(seedData.publicKey)}`,
    );
    await page.getByRole('button', { name: 'Open chat' }).click();
    await expect(page.getByText('Chat is unavailable right now.')).toBeVisible();
  });
});
