---
title: Connect Freshdesk
description: Set up and safely verify AiLoom's beta Freshdesk contact connector
---

AiLoom's Freshdesk connector is **beta and contact-only**. It can create or update a Freshdesk
contact using the visitor's name and email. It does not create tickets, handoff cases, conversation
activities, or transcript records. Freshdesk OAuth is not available in AiLoom; connect with an API
key instead. The connector has offline contract tests, but no live Freshdesk delivery has been
recorded, so use a sandbox or test account before production.

## Before you connect

- Use a Freshdesk agent account whose role can access the contact API. Freshdesk applies that
  agent's role permissions to API requests.
- Find the HTTPS tenant origin for the helpdesk you want to connect. You can copy the host from
  the Freshdesk address bar; Freshdesk's API examples use a host such as
  `https://yourcompany.freshdesk.com`. Enter only the origin, with no `/a/...` page path, query, or
  fragment.
- Have access to the agent's Freshdesk API key. Keep the key private; AiLoom encrypts it at rest
  and does not show it again after saving.

## Find your Freshdesk API key

In Freshdesk, select your profile picture, open **Profile Settings**, choose **View API key**, and
complete the verification prompt. The key is available only to a verified agent, and API access is
limited by that agent's role. Freshdesk documents the current steps in its [API key help
article](https://support.freshdesk.com/support/solutions/articles/215517-how-to-find-your-api-key).

## Connect AiLoom

1. In AiLoom, open **Workspace → Settings → Integrations** and add **Freshdesk**.
2. Give the connection a recognizable name, set the tenant URL to the HTTPS origin, choose **API
   key** authentication, and paste the Freshdesk API key.
3. Save the connection, then select **Test connection**. This is a read-only health check against
   Freshdesk's current-agent endpoint. It confirms that the tenant URL and credentials can reach
   the API; it does not write a contact.

Freshdesk API-key authentication uses the key as the HTTP Basic-auth username and `X` as the
password. This is the format shown in [Freshdesk's API v2 authentication
guide](https://developers.freshdesk.com/api/). Do not choose bearer authentication for this
Freshdesk API-key setup.

## Verify a contact delivery

Use a test workspace and a synthetic visitor identity with a unique email and name. For example,
from a page that has loaded the AiLoom widget:

```js
await AiloomChat.identify({
  externalId: 'crm-smoke-freshdesk-001',
  email: 'crm-smoke-freshdesk-001@example.com',
  name: 'AiLoom CRM Smoke Test',
});
```

AiLoom searches Freshdesk contacts by exact email, then creates a contact or updates the single
matching contact. The connector needs both a name and an email; ambiguous exact matches are
rejected rather than choosing a record arbitrarily.

1. Wait for the event in AiLoom's **Recent CRM events** to show **Delivered**.
2. Search Freshdesk for the synthetic email and verify the name and email yourself. **Delivered**
   means Freshdesk returned a successful HTTP response; AiLoom does not read the contact back.
3. Remove the synthetic contact from Freshdesk and disconnect the temporary AiLoom integration.

Follow the shared [CRM live-sandbox smoke checklist](https://github.com/li4nee/Ailoom/blob/main/docs/integrations/crm-verification.md#live-sandbox-smoke)
for the common verification and cleanup steps. Test connection alone is not evidence of a contact
write. The [provider matrix](https://github.com/li4nee/Ailoom/blob/main/docs/integrations/crm-provider-matrix.md)
tracks live verification status; Freshdesk remains beta until a sandbox delivery is recorded.

## Rotate a key or disconnect

Freshdesk says resetting an API key revokes apps that use it, so first check which applications
depend on that agent's key. AiLoom currently does not edit a saved integration's credential in
place. If you have a replacement key that can be tested independently, create a new Freshdesk
connection in AiLoom, test it, and then disconnect the old connection. If you must reset the same
agent's key, plan the change with every application that uses it and update or reconnect them after
the reset.

Before disconnecting an AiLoom connection, review **Recent CRM events**. Disconnecting deletes the
encrypted credential and skips that connection's queued deliveries. Resolve or retry any pending
delivery you still need before disconnecting. See Freshdesk's [key reset
guidance](https://support.freshdesk.com/support/solutions/articles/215517-how-to-find-your-api-key)
for the effect on other apps using the key.

## References

- [Freshdesk API v2](https://developers.freshdesk.com/api/) — HTTPS endpoints, Basic authentication,
  and contact operations.
- [Find or reset a Freshdesk API key](https://support.freshdesk.com/support/solutions/articles/215517-how-to-find-your-api-key)
  — Freshdesk's profile steps and key-reset behavior.

Provider references checked on 2026-12-11. Recheck them before a production credential change.
