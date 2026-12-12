// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest';

import type { IntegrationProvider } from '@app/shared';

import { loadConfig } from '../../common/config';
import { ConnectorAuthError } from './connectors/rest-crm-connector';
import { OAuthFlowService } from './oauth-flow.service';

const validEnv = {
  PUBLIC_URL: 'https://support.example.com',
  DATABASE_URL: 'postgres://app:pass@localhost/ailoom',
  AUTH_SECRET: 'a'.repeat(32),
  WIDGET_SECRET: 'b'.repeat(32),
  ENCRYPTION_KEYS: `v1:${'0'.repeat(64)}`,
  CRM_OAUTH_CLIENTS: JSON.stringify({
    hubspot: { clientId: 'hub-client', clientSecret: 'hub-secret' },
    salesforce: { clientId: 'sf-client', clientSecret: 'sf-secret' },
    dynamics365: { clientId: 'd365-client', clientSecret: 'd365-secret' },
    zoho: { clientId: 'zoho-client', clientSecret: 'zoho-secret' },
    pipedrive: { clientId: 'pipe-client', clientSecret: 'pipe-secret' },
    zendesk: { clientId: 'zen-client', clientSecret: 'zen-secret' },
    intercom: { clientId: 'intercom-client', clientSecret: 'intercom-secret' },
  }),
};

describe('OAuthFlowService', () => {
  it('persists hashed, short-lived state and builds the provider authorization URL', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const service = new OAuthFlowService({ query } as never, loadConfig(validEnv));

    const result = await service.start({
      workspaceId: '0190b000-0000-7000-8000-000000000013',
      actorUserId: '0190b000-0000-7000-8000-000000000014',
      provider: 'hubspot',
      name: 'Support HubSpot',
      returnUrl: 'https://support.example.com/w/workspace/settings/integrations',
    });

    const url = new URL(result.authorizationUrl);
    expect(url.origin + url.pathname).toBe('https://app.hubspot.com/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('hub-client');
    expect(url.searchParams.get('scope')).toBe(
      'crm.objects.contacts.read crm.objects.contacts.write',
    );
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://support.example.com/v1/integrations/oauth/callback/hubspot',
    );
    const rawState = url.searchParams.get('state');
    expect(rawState).toMatch(/^[\w-]{43}$/u);
    expect(query).toHaveBeenCalledTimes(2);
    const insertValues = query.mock.calls[0]?.[1] as unknown[];
    expect(insertValues[0]).toMatch(/^[a-f0-9]{64}$/u);
    expect(insertValues[0]).not.toBe(rawState);
  });

  it.each([
    ['https://www.zohoapis.com', 'https://accounts.zoho.com'],
    ['https://www.zohoapis.com.au', 'https://accounts.zoho.com.au'],
    ['https://developer.zohoapis.au', 'https://accounts.zoho.com.au'],
    ['https://www.zohoapis.eu', 'https://accounts.zoho.eu'],
    ['https://www.zohoapis.in', 'https://accounts.zoho.in'],
    ['https://www.zohoapis.com.cn', 'https://accounts.zoho.com.cn'],
    ['https://www.zohoapis.jp', 'https://accounts.zoho.jp'],
    ['https://www.zohoapis.sa', 'https://accounts.zoho.sa'],
    ['https://www.zohoapis.ca', 'https://accounts.zohocloud.ca'],
  ])('uses the matching Zoho Accounts region for API origin %s', async (baseUrl, accountsUrl) => {
    const query = vi.fn().mockResolvedValue(undefined);
    const service = new OAuthFlowService({ query } as never, loadConfig(validEnv));

    const result = await service.start({
      workspaceId: '0190b000-0000-7000-8000-000000000013',
      actorUserId: '0190b000-0000-7000-8000-000000000014',
      provider: 'zoho',
      name: 'Support Zoho',
      baseUrl,
      returnUrl: 'https://support.example.com/w/workspace/settings/integrations',
    });

    const authorization = new URL(result.authorizationUrl);
    expect(`${authorization.origin}${authorization.pathname}`).toBe(`${accountsUrl}/oauth/v2/auth`);
    expect(authorization.searchParams.get('scope')).toBe(
      'ZohoCRM.users.READ,ZohoCRM.modules.contacts.CREATE,ZohoCRM.modules.contacts.WRITE',
    );
    expect(authorization.searchParams.get('access_type')).toBe('offline');
  });

  it('rejects an unknown Zoho API data-center host instead of routing OAuth to US', async () => {
    const query = vi.fn();
    const service = new OAuthFlowService({ query } as never, loadConfig(validEnv));

    await expect(
      service.start({
        workspaceId: '0190b000-0000-7000-8000-000000000013',
        actorUserId: '0190b000-0000-7000-8000-000000000014',
        provider: 'zoho',
        name: 'Support Zoho',
        baseUrl: 'https://crm.example.net',
        returnUrl: 'https://support.example.com/w/workspace/settings/integrations',
      }),
    ).rejects.toMatchObject({ code: 'validation_failed' });
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    ['https://www.zohoapis.com', 'https://accounts.zoho.com'],
    ['https://www.zohoapis.com.au', 'https://accounts.zoho.com.au'],
    ['https://www.zohoapis.eu', 'https://accounts.zoho.eu'],
    ['https://www.zohoapis.in', 'https://accounts.zoho.in'],
    ['https://www.zohoapis.com.cn', 'https://accounts.zoho.com.cn'],
    ['https://www.zohoapis.jp', 'https://accounts.zoho.jp'],
    ['https://www.zohoapis.sa', 'https://accounts.zoho.sa'],
    ['https://www.zohoapis.ca', 'https://accounts.zohocloud.ca'],
  ])(
    'refreshes Zoho tokens through the matching Accounts region for %s',
    async (baseUrl, accountsUrl) => {
      const fetcher = vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ access_token: 'new-access', expires_in: 3600, api_domain: baseUrl }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
        );
      const service = new OAuthFlowService(
        { query: vi.fn() } as never,
        loadConfig(validEnv),
        fetcher as never,
      );

      await service.refresh('zoho', {
        accessToken: 'old-access',
        refreshToken: 'refresh-token',
        authMode: 'bearer',
        baseUrl,
      });

      expect(fetcher.mock.calls[0]?.[0]).toBe(`${accountsUrl}/oauth/v2/token`);
    },
  );

  it.each([
    ['https://acme.my.salesforce.com', 'https://login.salesforce.com'],
    ['https://test.salesforce.com', 'https://test.salesforce.com'],
    ['https://acme--dev.sandbox.my.salesforce.com', 'https://test.salesforce.com'],
    // Lookalike hosts that merely contain a sandbox marker are not sandbox tenants.
    ['https://test.salesforce.com.example.net', 'https://login.salesforce.com'],
    ['https://acme.sandbox.example.net', 'https://login.salesforce.com'],
  ])('chooses the Salesforce login host for %s by hostname', async (baseUrl, origin) => {
    const query = vi.fn().mockResolvedValue(undefined);
    const service = new OAuthFlowService({ query } as never, loadConfig(validEnv));

    const result = await service.start({
      workspaceId: '0190b000-0000-7000-8000-000000000013',
      actorUserId: '0190b000-0000-7000-8000-000000000014',
      provider: 'salesforce',
      name: 'Support Salesforce',
      baseUrl,
      returnUrl: 'https://support.example.com/w/workspace/settings/integrations',
    });

    expect(new URL(result.authorizationUrl).origin).toBe(origin);
  });

  it('rejects an OAuth return URL outside the AiLoom instance', async () => {
    const query = vi.fn();
    const service = new OAuthFlowService({ query } as never, loadConfig(validEnv));

    await expect(
      service.start({
        workspaceId: '0190b000-0000-7000-8000-000000000013',
        actorUserId: '0190b000-0000-7000-8000-000000000014',
        provider: 'hubspot',
        name: 'Support HubSpot',
        returnUrl: 'https://attacker.example/steal',
      }),
    ).rejects.toMatchObject({ code: 'validation_failed' });
    expect(query).not.toHaveBeenCalled();
  });

  it('consumes state once and exchanges a HubSpot code without returning tokens to the browser', async () => {
    const query = vi.fn().mockResolvedValue([
      {
        workspaceId: '0190b000-0000-7000-8000-000000000013',
        actorUserId: '0190b000-0000-7000-8000-000000000014',
        provider: 'hubspot',
        name: 'Support HubSpot',
        baseUrl: null,
        scopes: ['crm.objects.contacts.read', 'crm.objects.contacts.write'],
        returnUrl: 'https://support.example.com/w/workspace/settings/integrations',
      },
    ]);
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: 'short-lived-token',
          refresh_token: 'refresh-token',
          expires_in: 1800,
          hub_id: 42,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    const service = new OAuthFlowService(
      { query } as never,
      loadConfig(validEnv),
      fetcher as never,
    );

    const result = await service.complete(
      'hubspot',
      'state-token-that-is-long-enough-for-callback',
      'authorization-code',
      new URLSearchParams(),
    );

    expect(query).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://api.hubapi.com/oauth/v3/token');
    expect((fetcher.mock.calls[0]?.[1] as RequestInit).body).toMatch(/client_secret=hub-secret/u);
    expect(result.credentials.accessToken).toBe('short-lived-token');
    expect(result.credentials.refreshToken).toBe('refresh-token');
    expect(result.externalAccountId).toBe('42');
    expect(result.returnUrl).toContain('/settings/integrations');
  });

  it('rotates an expired HubSpot OAuth token using its refresh token', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: 'new-access',
          refresh_token: 'new-refresh',
          expires_in: 1800,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    const service = new OAuthFlowService(
      { query: vi.fn() } as never,
      loadConfig(validEnv),
      fetcher as never,
    );

    const updated = await service.refresh('hubspot', {
      accessToken: 'old-access',
      refreshToken: 'old-refresh',
      authMode: 'bearer',
    });

    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://api.hubapi.com/oauth/v3/token');
    expect((fetcher.mock.calls[0]?.[1] as RequestInit).body).toMatch(/grant_type=refresh_token/u);
    expect(updated.accessToken).toBe('new-access');
    expect(updated.refreshToken).toBe('new-refresh');
    expect(Date.parse(updated.tokenExpiresAt ?? '')).toBeGreaterThan(Date.now());
  });

  it.each([
    {
      provider: 'hubspot',
      clientId: 'hub-client',
      clientSecret: 'hub-secret',
      endpoint: 'https://api.hubapi.com/oauth/v3/token',
      accessToken: 'hubspot-access',
      refreshToken: 'hubspot-next-refresh',
      response: { access_token: 'hubspot-access', refresh_token: 'hubspot-next-refresh' },
    },
    {
      provider: 'salesforce',
      clientId: 'sf-client',
      clientSecret: 'sf-secret',
      baseUrl: 'https://acme.my.salesforce.com',
      endpoint: 'https://login.salesforce.com/services/oauth2/token',
      accessToken: 'salesforce-access',
      refreshToken: 'old-refresh',
      response: {
        access_token: 'salesforce-access',
        instance_url: 'https://new-instance.my.salesforce.com',
      },
      updatedBaseUrl: 'https://new-instance.my.salesforce.com',
    },
    {
      provider: 'salesforce',
      clientId: 'sf-client',
      clientSecret: 'sf-secret',
      baseUrl: 'https://acme--dev.sandbox.my.salesforce.com',
      endpoint: 'https://test.salesforce.com/services/oauth2/token',
      accessToken: 'salesforce-sandbox-access',
      refreshToken: 'old-refresh',
      response: { access_token: 'salesforce-sandbox-access' },
    },
    {
      provider: 'dynamics365',
      clientId: 'd365-client',
      clientSecret: 'd365-secret',
      baseUrl: 'https://acme.crm.dynamics.com',
      endpoint: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
      accessToken: 'dynamics-access',
      refreshToken: 'dynamics-next-refresh',
      response: { access_token: 'dynamics-access', refresh_token: 'dynamics-next-refresh' },
      scope: 'https://acme.crm.dynamics.com/user_impersonation offline_access',
    },
    {
      provider: 'zoho',
      clientId: 'zoho-client',
      clientSecret: 'zoho-secret',
      baseUrl: 'https://www.zohoapis.eu',
      endpoint: 'https://accounts.zoho.eu/oauth/v2/token',
      accessToken: 'zoho-access',
      refreshToken: 'old-refresh',
      response: { access_token: 'zoho-access', api_domain: 'https://www.zohoapis.eu' },
      updatedBaseUrl: 'https://www.zohoapis.eu',
    },
    {
      provider: 'pipedrive',
      clientId: 'pipe-client',
      clientSecret: 'pipe-secret',
      endpoint: 'https://oauth.pipedrive.com/oauth/token',
      accessToken: 'pipedrive-access',
      refreshToken: 'old-refresh',
      response: {
        access_token: 'pipedrive-access',
        refresh_token: 'old-refresh',
        api_domain: 'https://acme.pipedrive.com',
      },
      updatedBaseUrl: 'https://acme.pipedrive.com',
      basicAuth: 'pipe-client:pipe-secret',
    },
    {
      provider: 'zendesk',
      clientId: 'zen-client',
      clientSecret: 'zen-secret',
      baseUrl: 'https://acme.zendesk.com',
      endpoint: 'https://acme.zendesk.com/oauth/tokens',
      accessToken: 'zendesk-access',
      refreshToken: 'zendesk-next-refresh',
      response: { access_token: 'zendesk-access', refresh_token: 'zendesk-next-refresh' },
    },
  ] as const)(
    'refreshes %s tokens using the provider request and response contract',
    async ({
      provider,
      clientId,
      clientSecret,
      baseUrl,
      endpoint,
      accessToken,
      refreshToken,
      response,
      updatedBaseUrl,
      scope,
      basicAuth,
    }) => {
      const startedAt = Date.now();
      const fetcher = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ...response, expires_in: 1800 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
      const service = new OAuthFlowService(
        { query: vi.fn() } as never,
        loadConfig(validEnv),
        fetcher as never,
      );

      const updated = await service.refresh(provider, {
        accessToken: 'old-access',
        refreshToken: 'old-refresh',
        authMode: 'bearer',
        ...(baseUrl === undefined ? {} : { baseUrl }),
      });

      expect(fetcher).toHaveBeenCalledOnce();
      expect(fetcher.mock.calls[0]?.[0]).toBe(endpoint);
      const request = fetcher.mock.calls[0]?.[1] as RequestInit;
      expect(request.method).toBe('POST');
      expect(new Headers(request.headers).get('content-type')).toBe(
        'application/x-www-form-urlencoded',
      );
      const form = new URLSearchParams(request.body as string);
      expect(form.get('grant_type')).toBe('refresh_token');
      expect(form.get('refresh_token')).toBe('old-refresh');
      expect(form.get('client_id')).toBe(basicAuth === undefined ? clientId : null);
      expect(form.get('client_secret')).toBe(basicAuth === undefined ? clientSecret : null);
      expect(form.get('scope')).toBe(scope ?? null);
      expect(new Headers(request.headers).get('authorization')).toBe(
        basicAuth === undefined ? null : `Basic ${Buffer.from(basicAuth).toString('base64')}`,
      );
      expect(updated.accessToken).toBe(accessToken);
      expect(updated.refreshToken).toBe(refreshToken);
      expect(Date.parse(updated.tokenExpiresAt ?? '')).toBeGreaterThanOrEqual(
        startedAt + 1_800_000,
      );
      expect(Date.parse(updated.tokenExpiresAt ?? '')).toBeLessThanOrEqual(startedAt + 1_801_000);
      expect(updated.baseUrl).toBe(updatedBaseUrl ?? baseUrl);
    },
  );

  it.each(['hubspot', 'salesforce', 'dynamics365', 'zoho', 'pipedrive', 'zendesk'] as const)(
    'maps a rejected %s refresh credential to the existing safe reauthorization error',
    async (provider) => {
      const baseUrl =
        provider === 'salesforce'
          ? 'https://acme.my.salesforce.com'
          : provider === 'dynamics365'
            ? 'https://acme.crm.dynamics.com'
            : provider === 'zoho'
              ? 'https://www.zohoapis.eu'
              : provider === 'zendesk'
                ? 'https://acme.zendesk.com'
                : undefined;
      const fetcher = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'redacted' }), {
          status: 400,
        }),
      );
      const service = new OAuthFlowService(
        { query: vi.fn() } as never,
        loadConfig(validEnv),
        fetcher as never,
      );

      const rejection = service.refresh(provider, {
        accessToken: 'synthetic-access',
        refreshToken: 'synthetic-revoked-refresh',
        authMode: 'bearer',
        ...(baseUrl === undefined ? {} : { baseUrl }),
      });

      await expect(rejection).rejects.toBeInstanceOf(ConnectorAuthError);
      await expect(rejection).rejects.toMatchObject({
        reauthRequired: true,
        statusCode: 400,
        message: `${provider} rejected the refresh token`,
      });
      await expect(rejection).rejects.not.toThrow('synthetic-revoked-refresh');
      expect(fetcher).toHaveBeenCalledOnce();
    },
  );

  it('asks Intercom to be reauthorized without attempting an unsupported refresh grant', async () => {
    const fetcher = vi.fn();
    const service = new OAuthFlowService(
      { query: vi.fn() } as never,
      loadConfig(validEnv),
      fetcher as never,
    );

    await expect(
      service.refresh('intercom', {
        accessToken: 'synthetic-access',
        refreshToken: 'synthetic-refresh',
        authMode: 'bearer',
      }),
    ).rejects.toMatchObject({
      reauthRequired: true,
      statusCode: 401,
      message: 'intercom does not support token refresh',
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([
    [
      'hubspot',
      undefined,
      'https://app.hubspot.com/oauth/authorize',
      'https://api.hubapi.com/oauth/v3/token',
    ],
    [
      'salesforce',
      'https://acme.my.salesforce.com',
      'https://login.salesforce.com/services/oauth2/authorize',
      'https://login.salesforce.com/services/oauth2/token',
    ],
    [
      'dynamics365',
      'https://acme.crm.dynamics.com',
      'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
      'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    ],
    [
      'zoho',
      'https://www.zohoapis.com',
      'https://accounts.zoho.com/oauth/v2/auth',
      'https://accounts.zoho.com/oauth/v2/token',
    ],
    [
      'zoho',
      'https://www.zohoapis.eu',
      'https://accounts.zoho.eu/oauth/v2/auth',
      'https://accounts.zoho.eu/oauth/v2/token',
    ],
    [
      'zoho',
      'https://www.zohoapis.ca',
      'https://accounts.zohocloud.ca/oauth/v2/auth',
      'https://accounts.zohocloud.ca/oauth/v2/token',
    ],
    [
      'pipedrive',
      undefined,
      'https://oauth.pipedrive.com/oauth/authorize',
      'https://oauth.pipedrive.com/oauth/token',
    ],
    [
      'zendesk',
      'https://acme.zendesk.com',
      'https://acme.zendesk.com/oauth/authorizations/new',
      'https://acme.zendesk.com/oauth/tokens',
    ],
    [
      'intercom',
      undefined,
      'https://app.intercom.com/oauth',
      'https://api.intercom.io/auth/eagle/token',
    ],
    [
      'intercom',
      'https://api.eu.intercom.io',
      'https://app.eu.intercom.com/oauth',
      'https://api.eu.intercom.io/auth/eagle/token',
    ],
    [
      'intercom',
      'https://api.au.intercom.io',
      'https://app.au.intercom.com/oauth',
      'https://api.au.intercom.io/auth/eagle/token',
    ],
  ] as const)(
    '%s uses its provider authorization and token endpoints',
    async (rawProvider, baseUrl, authEndpoint, expectedTokenEndpoint) => {
      const provider = rawProvider as IntegrationProvider;
      const scopes =
        provider === 'hubspot' ? ['crm.objects.contacts.read', 'crm.objects.contacts.write'] : [];
      const pending = {
        workspaceId: '0190b000-0000-7000-8000-000000000013',
        actorUserId: '0190b000-0000-7000-8000-000000000014',
        provider,
        name: `CRM ${provider}`,
        baseUrl: baseUrl ?? null,
        scopes,
        returnUrl: 'https://support.example.com/w/workspace/settings/integrations',
      };
      const query = vi.fn((sql: string) =>
        Promise.resolve(sql.includes('RETURNING') ? [pending] : []),
      );
      const fetcher = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            access_token: 'provider-access',
            token: 'provider-access',
            refresh_token: 'provider-refresh',
            expires_in: 3600,
            api_domain: provider === 'zoho' ? baseUrl : 'https://www.zohoapis.com',
            instance_url: 'https://acme.my.salesforce.com',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );
      const service = new OAuthFlowService(
        { query } as never,
        loadConfig(validEnv),
        fetcher as never,
      );
      const start = await service.start({
        workspaceId: pending.workspaceId,
        actorUserId: pending.actorUserId,
        provider,
        name: pending.name,
        ...(baseUrl === undefined ? {} : { baseUrl }),
        returnUrl: pending.returnUrl,
      });
      const authorization = new URL(start.authorizationUrl);
      expect(`${authorization.origin}${authorization.pathname}`).toBe(authEndpoint);
      expect(authorization.searchParams.get('client_secret')).toBeNull();

      const completion = await service.complete(
        provider,
        authorization.searchParams.get('state') ?? '',
        'one-time-code',
        new URLSearchParams(
          provider === 'zoho' ? { 'accounts-server': new URL(expectedTokenEndpoint).origin } : {},
        ),
      );

      expect(fetcher).toHaveBeenCalledOnce();
      expect(fetcher.mock.calls[0]?.[0]).toBe(expectedTokenEndpoint);
      expect(completion.credentials.accessToken).toBe('provider-access');
      expect(completion.workspaceId).toBe(pending.workspaceId);
    },
  );
});
