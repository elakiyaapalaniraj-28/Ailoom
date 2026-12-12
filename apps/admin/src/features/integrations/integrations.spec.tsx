// SPDX-License-Identifier: AGPL-3.0-only
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { strings } from '@/strings';
import { apiError, mockApi } from '@/test/fetch';
import { renderWithQuery } from '@/test/render';
import type {
  IntegrationDeliveryDto,
  IntegrationDto,
  WebhookDeliveryDto,
  WebhookDto,
} from '@app/shared';

import { IntegrationsSettings } from './components/integrations-settings';

const WS = 'w1';
const INTEGRATION: IntegrationDto = {
  id: 'integration-1',
  workspaceId: WS,
  provider: 'hubspot',
  name: 'Support CRM',
  status: 'reauth_required',
  scopes: ['contacts', 'tickets'],
  externalAccountId: 'portal-1',
  transcriptSharing: false,
  crmContextFields: null,
  caseSyncEnabled: false,
  lastError: 'reauth_required',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  disconnectedAt: null,
};
const WEBHOOK: WebhookDto = {
  id: 'webhook-1',
  workspaceId: WS,
  destination: 'signed',
  url: 'https://example.com/events',
  events: ['handoff.requested'],
  status: 'active',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  lastError: null,
};
const SLACK_WEBHOOK: WebhookDto = {
  ...WEBHOOK,
  id: 'webhook-slack',
  destination: 'slack',
  url: 'https://hooks.slack.com/services/[hidden]',
  events: ['handoff.requested'],
};
const DELIVERY: WebhookDeliveryDto = {
  id: 'delivery-1',
  workspaceId: WS,
  webhookId: WEBHOOK.id,
  eventId: 'event-1',
  eventType: 'handoff.requested',
  status: 'failed',
  statusCode: 503,
  durationMs: 1000,
  attemptCount: 6,
  lastError: 'delivery_retryable',
  nextAttemptAt: null,
  deliveredAt: null,
  createdAt: '2026-01-01T00:00:00Z',
};
const CRM_DELIVERY: IntegrationDeliveryDto = {
  id: 'crm-delivery-1',
  workspaceId: WS,
  integrationId: INTEGRATION.id,
  eventId: 'event-crm-1',
  eventType: 'contact.updated',
  status: 'delivered',
  attemptCount: 1,
  statusCode: 200,
  durationMs: 42,
  lastError: null,
  externalObjectType: 'contact',
  externalObjectId: 'crm-contact-1',
  externalStatus: null,
  externalStatusUpdatedAt: null,
  deliveredAt: '2026-01-01T00:00:00Z',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

describe('IntegrationsSettings', () => {
  it('shows provider setup steps and updates them when the provider changes', async () => {
    mockApi({
      [`GET /api/v1/workspaces/${WS}/integrations`]: [200, []],
      [`GET /api/v1/workspaces/${WS}/webhooks`]: [200, []],
    });

    renderWithQuery(<IntegrationsSettings workspaceId={WS} />);

    expect(await screen.findByText(/crm\.objects\.contacts\.read/u)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: strings.integrations.setupDocs })).toHaveAttribute(
      'href',
      strings.integrations.setupGuides.hubspot.url,
    );

    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: strings.integrations.provider }),
      'zendesk',
    );
    expect(await screen.findByText(/Zendesk Support test instance/u)).toBeInTheDocument();

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: strings.integrations.provider }),
      'pipedrive',
    );
    expect(screen.getByRole('combobox', { name: strings.integrations.authMode })).toHaveValue(
      'api_key',
    );
    expect(await screen.findByText(/Settings > Personal preferences > API/u)).toBeInTheDocument();
  });

  it('sends a Zendesk callback secret only through manual connect', async () => {
    const connectedZendesk = {
      ...INTEGRATION,
      provider: 'zendesk' as const,
      status: 'active' as const,
      caseSyncEnabled: true,
      lastError: null,
    };
    const calls = mockApi({
      [`GET /api/v1/workspaces/${WS}/integrations`]: [200, []],
      [`GET /api/v1/workspaces/${WS}/webhooks`]: [200, []],
      [`POST /api/v1/workspaces/${WS}/integrations`]: [201, connectedZendesk],
    });
    renderWithQuery(<IntegrationsSettings workspaceId={WS} />);

    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: strings.integrations.provider }),
      'zendesk',
    );
    await userEvent.type(screen.getByLabelText(strings.integrations.name), 'Zendesk support');
    await userEvent.type(
      await screen.findByLabelText(strings.integrations.accessToken),
      'zd-token',
    );
    await userEvent.type(
      screen.getByLabelText(strings.integrations.baseUrl),
      'https://acme.zendesk.com',
    );
    await userEvent.type(
      await screen.findByLabelText(strings.integrations.caseSyncSecret),
      'c'.repeat(40),
    );
    expect(screen.queryByRole('button', { name: strings.integrations.oauthConnect })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: strings.integrations.connect }));

    await waitFor(() => {
      expect(calls.find((call) => call.method === 'POST')?.body).toMatchObject({
        provider: 'zendesk',
        baseUrl: 'https://acme.zendesk.com',
        caseSyncSecret: 'c'.repeat(40),
      });
    });
  });

  it('labels connectors without live verification as beta', async () => {
    mockApi({
      [`GET /api/v1/workspaces/${WS}/integrations`]: [
        200,
        [{ ...INTEGRATION, id: 'integration-2', provider: 'salesforce', status: 'active' }],
      ],
      [`GET /api/v1/workspaces/${WS}/integrations/integration-2/deliveries`]: [200, []],
      [`GET /api/v1/workspaces/${WS}/webhooks`]: [200, []],
    });

    renderWithQuery(<IntegrationsSettings workspaceId={WS} />);

    expect(await screen.findByRole('option', { name: 'Salesforce (beta)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'HubSpot' })).toBeInTheDocument();
    expect(screen.queryByText(strings.integrations.betaNote)).not.toBeInTheDocument();
    expect(screen.getAllByText(strings.integrations.beta)).toHaveLength(1);

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: strings.integrations.provider }),
      'freshdesk',
    );
    expect(screen.getByText(strings.integrations.betaNote)).toBeInTheDocument();
    expect(screen.getAllByText(strings.integrations.beta)).toHaveLength(2);
  });

  it('shows a recoverable request error when the connection test is rejected', async () => {
    const active = { ...INTEGRATION, status: 'active' as const };
    let failing = true;
    const calls = mockApi({
      [`GET /api/v1/workspaces/${WS}/integrations`]: [200, [active]],
      [`GET /api/v1/workspaces/${WS}/integrations/${INTEGRATION.id}/deliveries`]: [200, []],
      [`GET /api/v1/workspaces/${WS}/webhooks`]: [200, []],
      [`POST /api/v1/workspaces/${WS}/integrations/${INTEGRATION.id}/test`]: () => {
        if (failing) return [503, apiError('integration_test_failed')];
        return [200, { ok: true, provider: 'hubspot', externalAccountId: null }];
      },
    });

    renderWithQuery(<IntegrationsSettings workspaceId={WS} />);

    await userEvent.click(await screen.findByRole('button', { name: strings.integrations.test }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      strings.integrations.testRequestError,
    );
    // The button stays available for a retry.
    expect(screen.getByRole('button', { name: strings.integrations.test })).toBeEnabled();

    failing = false;
    await userEvent.click(screen.getByRole('button', { name: strings.integrations.test }));

    expect(await screen.findByText(strings.integrations.testOk)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(2);
  });

  it('shows the Zendesk callback URL and latest case status without exposing the secret', async () => {
    const zendesk = {
      ...INTEGRATION,
      provider: 'zendesk' as const,
      caseSyncEnabled: true,
      lastError: null,
    };
    const zendeskDelivery = {
      ...CRM_DELIVERY,
      eventType: 'handoff.requested' as const,
      externalObjectType: 'ticket',
      externalObjectId: '98765',
      externalStatus: 'open',
      externalStatusUpdatedAt: '2026-01-02T00:00:00Z',
    };
    mockApi({
      [`GET /api/v1/workspaces/${WS}/integrations`]: [200, [zendesk]],
      [`GET /api/v1/workspaces/${WS}/integrations/${zendesk.id}/deliveries`]: [
        200,
        [zendeskDelivery],
      ],
      [`GET /api/v1/workspaces/${WS}/webhooks`]: [200, []],
    });

    renderWithQuery(<IntegrationsSettings workspaceId={WS} />);

    const callbackUrl = `${window.location.origin}/api/v1/workspaces/${WS}/integrations/${zendesk.id}/zendesk/case-status`;
    expect(await screen.findByText(callbackUrl)).toBeInTheDocument();
    expect(await screen.findByText(/^Zendesk status: open/u)).toBeInTheDocument();
    expect(screen.queryByText(/caseSyncSecret|callback-secret/u)).not.toBeInTheDocument();
  });

  it('creates a Slack destination with only handoff alerts and does not show the incoming URL', async () => {
    const calls = mockApi({
      [`GET /api/v1/workspaces/${WS}/integrations`]: [200, []],
      [`GET /api/v1/workspaces/${WS}/webhooks`]: [200, []],
      [`POST /api/v1/workspaces/${WS}/webhooks`]: [201, { webhook: SLACK_WEBHOOK }],
    });
    renderWithQuery(<IntegrationsSettings workspaceId={WS} />);

    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: strings.webhooks.destination }),
      'slack',
    );
    await userEvent.type(
      screen.getByLabelText(strings.webhooks.url),
      'https://hooks.slack.com/services/T01234567/B01234567/secret-token',
    );
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByText(strings.webhooks.slackHint)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: strings.webhooks.create }));

    await waitFor(() => {
      expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
        destination: 'slack',
        url: 'https://hooks.slack.com/services/T01234567/B01234567/secret-token',
        events: ['handoff.requested'],
      });
    });
    expect(screen.queryByText('secret-token')).not.toBeInTheDocument();
  });

  it('shows reauthentication and transcript privacy state, and replays failed deliveries', async () => {
    const calls = mockApi({
      [`GET /api/v1/workspaces/${WS}/integrations`]: [200, [INTEGRATION]],
      [`GET /api/v1/workspaces/${WS}/integrations/${INTEGRATION.id}/deliveries`]: [
        200,
        [CRM_DELIVERY],
      ],
      [`GET /api/v1/workspaces/${WS}/webhooks`]: [200, [WEBHOOK]],
      [`GET /api/v1/workspaces/${WS}/webhooks/${WEBHOOK.id}/deliveries`]: [200, [DELIVERY]],
      [`POST /api/v1/workspaces/${WS}/webhooks/${WEBHOOK.id}/deliveries/${DELIVERY.id}/replay`]: [
        204,
      ],
    });

    renderWithQuery(<IntegrationsSettings workspaceId={WS} />);

    expect(
      await screen.findByText(strings.integrations.statuses.reauth_required),
    ).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /transcript/i })).not.toBeInTheDocument();
    expect(await screen.findByText(/crm-contact-1/)).toBeInTheDocument();
    expect(screen.getAllByText('contact.updated')).toHaveLength(2);
    expect(await screen.findByText(WEBHOOK.url)).toBeInTheDocument();
    expect(await screen.findByText(/Failed · 6 attempts/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: strings.webhooks.replay }));

    expect(
      calls.some(
        (call) =>
          call.method === 'POST' &&
          call.url ===
            `/api/v1/workspaces/${WS}/webhooks/${WEBHOOK.id}/deliveries/${DELIVERY.id}/replay`,
      ),
    ).toBe(true);
  });

  it('shows accessible replay failure feedback, keeps the delivery retryable, and clears on retry', async () => {
    let replayAttempts = 0;
    let deliveryStatus: WebhookDeliveryDto['status'] = 'failed';
    mockApi({
      [`GET /api/v1/workspaces/${WS}/integrations`]: [200, []],
      [`GET /api/v1/workspaces/${WS}/webhooks`]: [200, [WEBHOOK]],
      [`GET /api/v1/workspaces/${WS}/webhooks/${WEBHOOK.id}/deliveries`]: () => [
        200,
        [{ ...DELIVERY, status: deliveryStatus }],
      ],
      [`POST /api/v1/workspaces/${WS}/webhooks/${WEBHOOK.id}/deliveries/${DELIVERY.id}/replay`]:
        () => {
          replayAttempts += 1;
          if (replayAttempts === 1) return [503, apiError('internal_error')];
          deliveryStatus = 'retrying';
          return [204];
        },
    });

    renderWithQuery(<IntegrationsSettings workspaceId={WS} />);

    const replayButton = await screen.findByRole('button', { name: strings.webhooks.replay });
    await userEvent.click(replayButton);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Could not replay delivery:/);
    expect(screen.getByText(/Failed · 6 attempts/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings.webhooks.replay })).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: strings.webhooks.replay }));

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByText(/Retrying · 6 attempts/)).toBeInTheDocument();
    });
  });
});
