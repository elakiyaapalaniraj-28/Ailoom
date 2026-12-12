---
title: Connect Zendesk
description: Set up and safely verify AiLoom's beta Zendesk contact connector
---

AiLoom's Zendesk integration is **beta**. It can create or update Zendesk end users from contact
events. A separately configured case-sync path can create a private ticket when a visitor requests
a teammate. No live Zendesk OAuth or contact delivery has been recorded, so verify it against a
Zendesk sandbox before production use.

## Choose a connection method

- **OAuth** is the recommended path for contact sync. It creates a contact-only connection with
  `users:read` and `users:write` scopes.
- **Manually supplied credentials** can be used for contact sync and, with the case-status secret,
  optional handoff case sync. AiLoom accepts a bearer token or a Zendesk API token. Zendesk has
  blocked creation of new API tokens since October 27, 2026. Existing tokens unused for 30 days are
  deactivated and deleted after a further 60 days; all remaining API tokens stop working on April
  30, 2027. Use OAuth for a new contact-only connection, and migrate existing API-token credentials
  before the cutoff. See Zendesk's [API token access policy](https://support.zendesk.com/hc/en-us/articles/4408889192858-Managing-API-token-access-to-the-Zendesk-API).

The case-sync path is limited to an optional private ticket for a handoff and authenticated status
callbacks. It does not synchronize tickets generally, conversation transcripts, or agent messages.
OAuth connections currently do not enable case sync. See [Zendesk handoff case sync](/integrations/zendesk-case-sync/)
for ticket scopes, callback setup, and its complete operator checklist.

## Before you connect

- Use your Zendesk account's HTTPS subdomain origin, for example
  `https://acme.zendesk.com`. Enter only the origin, without an agent-page path, query, or fragment.
- Use a synthetic test visitor and a Zendesk sandbox when checking contact delivery.
- Never put a Zendesk token or OAuth client secret in widget code, a browser page, or a public
  repository. AiLoom encrypts saved integration credentials at rest and does not return them after
  creation.

## Set up OAuth for contact sync

The AiLoom instance operator must register a Zendesk OAuth client and configure its client ID and
secret in the server environment. Register this exact redirect URL with the Zendesk client:

```text
https://<your-ailoom-host>/v1/integrations/oauth/callback/zendesk
```

The callback is derived from the configured `PUBLIC_URL` origin; register the exact scheme, host,
and path shown above. AiLoom requests `users:read users:write` by default. If you restrict allowed
scopes on the Zendesk client, allow both scopes. Zendesk describes [OAuth scopes and API access](https://developer.zendesk.com/api-reference/introduction/security-and-auth/).

Set the client credentials on the AiLoom server, not in the browser:

```dotenv
CRM_OAUTH_CLIENTS={"zendesk":{"clientId":"...","clientSecret":"..."}}
```

Restart AiLoom after changing environment configuration. In **Workspace → Settings →
Integrations**, add Zendesk, enter the tenant origin, then choose **Continue with OAuth** and approve
the access request. The callback is generated from `PUBLIC_URL`; it must exactly match the URI
registered in Zendesk.

## Set up manual credentials

For a manual connection, use a bearer access token or an existing active Zendesk API token. Zendesk
no longer allows creating new API tokens. If you have an existing token, an administrator can
manage API access under **Apps and integrations → APIs → API configuration**. See Zendesk's guide to
[API access](https://support.zendesk.com/hc/en-us/articles/8662004958746-Turning-on-and-off-API-access)
and [API token management](https://support.zendesk.com/hc/en-us/articles/4408889192858-Managing-API-token-access-to-the-Zendesk-API).

In AiLoom, choose **API key** authentication and enter the account email in **Auth user**. AiLoom
sends the API token using HTTP Basic authentication with the username `email/token` and the token as
the password, matching Zendesk's [API-token authentication format](https://support.zendesk.com/hc/en-us/articles/8662004958746-Turning-on-and-off-API-access). Do not paste the API token into the email field.

If you use a manually supplied bearer token instead, choose **Bearer** and paste the access token.
The saved manual credential does not include refresh-token metadata; replace it before it expires.

## Test connection and verify a contact

**Test connection** calls Zendesk's current-user endpoint (`GET /api/v2/users/me.json`). It checks
that the tenant and credentials can read the account; it does not write a contact. OAuth therefore
needs `users:read` as well as the write scope.

To verify a contact write, use a test workspace and a unique synthetic visitor. For example, from a
page with the AiLoom widget:

```js
await AiloomChat.identify({
  externalId: 'crm-smoke-zendesk-001',
  email: 'crm-smoke-zendesk-001@example.com',
  name: 'AiLoom CRM Smoke Test',
});
```

AiLoom sends the visitor's name, email, and external ID to Zendesk's
[`create_or_update` user endpoint](https://developer.zendesk.com/api-reference/ticketing/users/users/).
Then:

1. Wait for the event in AiLoom's **Recent CRM events** to show **Delivered**.
2. Find the synthetic user in Zendesk and verify the fields yourself. **Delivered** means Zendesk
   returned a successful response; AiLoom does not read the contact back.
3. Delete the synthetic user if you no longer need it, then disconnect the temporary integration.

If you also need to check handoff case sync, follow the isolated test and cleanup steps in the
[case-sync runbook](/integrations/zendesk-case-sync/). A configured handoff creates a private ticket with a
bounded task summary/status and a reference to the AiLoom conversation. Status callbacks update
**Recent CRM events**; they do not close an AiLoom conversation or complete a task.

Follow the shared [CRM live-sandbox smoke checklist](https://github.com/li4nee/Ailoom/blob/main/docs/integrations/crm-verification.md#live-sandbox-smoke)
for common setup and cleanup. Zendesk remains beta until a sandbox contact delivery is recorded in
the [provider matrix](https://github.com/li4nee/Ailoom/blob/main/docs/integrations/crm-provider-matrix.md).

## Rotate credentials or disconnect

AiLoom does not edit a saved integration's credentials in place. To replace a token, create a new
Zendesk connection, test it, and then disconnect the old connection. Before disconnecting, review
**Recent CRM events** and resolve or retry any pending work you still need. Disconnecting deletes
the encrypted credential and skips queued deliveries for that connection.

## References

- [Zendesk API token access and retirement notice](https://support.zendesk.com/hc/en-us/articles/4408889192858-Managing-API-token-access-to-the-Zendesk-API)
- [Enable or disable Zendesk API access](https://support.zendesk.com/hc/en-us/articles/8662004958746-Turning-on-and-off-API-access)
- [Zendesk users API](https://developer.zendesk.com/api-reference/ticketing/users/users/)
- [Zendesk OAuth scopes and authentication](https://developer.zendesk.com/api-reference/introduction/security-and-auth/)

Provider references checked on 2026-12-11. Recheck them before a production credential change.
