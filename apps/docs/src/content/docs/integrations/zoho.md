---
title: Connect Zoho CRM
description: Set up and safely verify AiLoom's beta Zoho CRM contact connector
---

AiLoom's Zoho CRM connector is **beta and contact-only**. It creates or updates a Zoho contact from
a visitor's name and email. It does not create leads, deals, tickets, handoff records, activities,
or transcript records. The connector has offline contract tests, but no live Zoho contact delivery
or OAuth setup has been recorded. Use a sandbox or developer environment before production.

## Choose the Zoho data center

The HTTPS **API origin** is required when connecting Zoho. It is the hostname AiLoom calls for CRM
API requests; it is not the Zoho Accounts hostname used for OAuth. Choose the API origin for the
data center and environment that contain the organization you will authorize. The following
production origins and OAuth Accounts domains are the mappings supported by AiLoom:

| Data center  | API origin to enter in AiLoom | OAuth Accounts domain used by AiLoom |
| ------------ | ----------------------------- | ------------------------------------ |
| US           | `https://www.zohoapis.com`    | `https://accounts.zoho.com`          |
| Australia    | `https://www.zohoapis.com.au` | `https://accounts.zoho.com.au`       |
| Europe       | `https://www.zohoapis.eu`     | `https://accounts.zoho.eu`           |
| India        | `https://www.zohoapis.in`     | `https://accounts.zoho.in`           |
| China        | `https://www.zohoapis.com.cn` | `https://accounts.zoho.com.cn`       |
| Japan        | `https://www.zohoapis.jp`     | `https://accounts.zoho.jp`           |
| Saudi Arabia | `https://www.zohoapis.sa`     | `https://accounts.zoho.sa`           |
| Canada       | `https://www.zohoapis.ca`     | `https://accounts.zohocloud.ca`      |

These are origins only: do not include `/crm/v8`, a record path, query, or fragment. Zoho returns
an `api_domain` for API calls during OAuth; AiLoom stores and uses that value. For an existing Zoho
connection or manually supplied token, use the API domain for the same data center and environment.
Zoho documents the [regional Accounts domains](https://www.zoho.com/crm/developer/docs/api/v8/access-refresh.html),
[multi-data-center behavior](https://www.zoho.com/crm/developer/docs/api/v8/multi-dc.html), and
environment-specific API domains for sandbox and developer accounts in the
[access-token response](https://www.zoho.com/crm/developer/docs/api/v8/access-refresh.html).

For a sandbox or developer organization, use Zoho's documented environment-specific API origin
for that data center. AiLoom recognizes Zoho API subdomains for the regions in the table. An
unrecognized API host is rejected for OAuth instead of silently sending the login to the US Accounts
domain. The manual bearer-token connection still requires its API origin to match the token's data
center.

## Configure Zoho OAuth

In the Zoho API Console, register a server-based web application for the Zoho CRM account or data
centers you plan to connect. Zoho's [authorization-code guide](https://www.zoho.com/crm/developer/docs/api/v8/auth-request.html)
describes web-based applications and organization selection. Register this exact redirect URI,
using the public HTTPS origin of your AiLoom instance:

```text
https://<your-ailoom-public-origin>/v1/integrations/oauth/callback/zoho
```

For example, if `PUBLIC_URL=https://support.example.com`, register
`https://support.example.com/v1/integrations/oauth/callback/zoho`. The callback must match exactly.
Set the app's client ID and client secret in the API server's `CRM_OAUTH_CLIENTS` JSON setting:

```json
{ "zoho": { "clientId": "<client-id>", "clientSecret": "<client-secret>" } }
```

Keep the secret in the server's secret/configuration mechanism; do not put it in browser code or
commit it. One AiLoom instance has one configured Zoho client ID and secret. If the app serves
multiple Zoho data centers, configure the app for Zoho's Multi-DC use and select the same client
secret across those data centers, as permitted by Zoho. Otherwise, only connect the data center
whose app credentials match the configured secret.

In AiLoom, open **Workspace → Settings → Integrations**, choose **Zoho CRM**, enter a connection
name and the API origin for the account, then select **Continue with OAuth**. Sign in and select the
intended organization and environment if Zoho prompts you. AiLoom requests these least-privilege
scopes, separated with commas as required by Zoho:

```text
ZohoCRM.users.READ,
ZohoCRM.modules.contacts.CREATE,
ZohoCRM.modules.contacts.WRITE
```

`ZohoCRM.users.READ` is needed for AiLoom's read-only **Test connection** check. The Contacts
`CREATE` and `WRITE` scopes allow Zoho's upsert to insert or update a contact; AiLoom does not make
a separate Contacts read request. Zoho's [Users API](https://www.zoho.com/crm/developer/docs/api/v8/get-users.html),
[upsert API](https://www.zoho.com/crm/developer/docs/api/v8/upsert-records.html), and
[scope format](https://www.zoho.com/crm/developer/docs/api/v8/scopes.html) document these API
requirements. Zoho access tokens expire; OAuth connections can refresh them while the refresh token
remains valid. Zoho returns the Accounts domain for the authorization in its callback, which AiLoom
uses for the authorization-code exchange.

## Connect with a bearer token manually

If you already have a Zoho OAuth access token from a trusted token-acquisition process, choose
**Zoho CRM**, enter the connection name and matching API origin, paste the access token in **Access
token or API key**, and choose **Connect**. The token must include the `users.READ` and Contacts
create/write scopes above. AiLoom sends it using Zoho's `Zoho-oauthtoken` authorization format
and encrypts it at rest. Manually supplied tokens do not include a refresh token; when one expires or
is revoked, connect again with a replacement token. Never paste access or refresh tokens into an
issue or support message.

## Test access and verify a contact write

**Test connection** makes a read-only request to Zoho's current-user endpoint. It confirms that the
API origin and credential can reach Zoho CRM; it does not write a contact. The OAuth scopes include
`ZohoCRM.users.READ` specifically for this check.

To verify a write, use a test workspace and a synthetic visitor with a unique email and name. From a
page that has loaded the AiLoom widget, identify the visitor:

```js
await AiloomChat.identify({
  externalId: 'crm-smoke-zoho-001',
  email: 'crm-smoke-zoho-001@example.com',
  name: 'AiLoom CRM Smoke Test',
});
```

The connector sends a Zoho Contacts upsert using the email as its duplicate-check field. Zoho
creates a contact when there is no email match or updates a matching contact. AiLoom sends only the
visitor's name and email in this connector operation.

1. Wait for the event in AiLoom's **Recent CRM events** to show **Delivered**.
2. Search the selected Zoho organization and environment for the synthetic email and verify the
   contact yourself. **Delivered** means Zoho returned a successful HTTP response; AiLoom does not
   read the contact back after writing it.
3. Delete the synthetic contact in Zoho and disconnect the temporary AiLoom integration.

Follow the shared [CRM live-sandbox smoke checklist](https://github.com/li4nee/Ailoom/blob/main/docs/integrations/crm-verification.md#live-sandbox-smoke)
for common verification and cleanup steps. Test connection alone is not evidence of a contact write.
The [provider matrix](https://github.com/li4nee/Ailoom/blob/main/docs/integrations/crm-provider-matrix.md)
tracks live verification; Zoho remains beta until a sandbox delivery is recorded.

## Reauthorization and disconnect

If Zoho rejects an expired, revoked, or mismatched OAuth credential, AiLoom marks the integration as
requiring reauthorization. Connect a replacement Zoho integration through OAuth, test it, and
confirm a synthetic contact delivery before disconnecting the old one. AiLoom does not replace a
saved credential in place. For a manual bearer token, create a new connection with a replacement
token.

Before disconnecting, review **Recent CRM events** and resolve any delivery you still need.
Disconnecting removes the encrypted credential and queued work for that integration will be skipped.

## References

- [Zoho CRM multi-data-center support](https://www.zoho.com/crm/developer/docs/api/v8/multi-dc.html)
  — regional Accounts and API domains.
- [Zoho CRM OAuth authorization request](https://www.zoho.com/crm/developer/docs/api/v8/auth-request.html)
  — web-app authorization, organization selection, and callback parameters.
- [Zoho CRM access and refresh tokens](https://www.zoho.com/crm/developer/docs/api/v8/access-refresh.html)
  — Accounts domains, `api_domain`, token lifetime, and refresh behavior.
- [Zoho CRM OAuth scopes](https://www.zoho.com/crm/developer/docs/api/v8/scopes.html)
  — scope names and comma-separated multiple scopes.
- [Zoho CRM Users API](https://www.zoho.com/crm/developer/docs/api/v8/get-users.html) and
  [Upsert Records API](https://www.zoho.com/crm/developer/docs/api/v8/upsert-records.html) — health
  check and contact delivery APIs.

Provider references checked on 2026-12-11. Recheck Zoho's current region and OAuth requirements
before changing a production integration.
