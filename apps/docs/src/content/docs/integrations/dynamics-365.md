---
title: Connect Microsoft Dynamics 365
description: Set up and safely verify AiLoom's beta Dataverse contact connector
---

AiLoom's Microsoft Dynamics 365 connector is **beta and contact-only**. It creates or updates a
Dataverse contact from a visitor's name and email. It does not create cases, tickets, handoff
records, activities, or transcript records. The connector has offline contract tests, but no live
contact delivery or OAuth setup has been recorded. Use a sandbox or test environment before
production.

## Before you connect

- Use a Power Platform environment that has a Dataverse database and the Dynamics 365 data you
  intend to connect. Prefer a sandbox for setup and verification.
- Ask a Power Platform administrator to confirm that the user who will authorize OAuth can access
  this environment and has a Dataverse security role with **Contact: Read, Create, and Write**.
  These permissions let AiLoom find a contact by email, create one when there is no match, or update
  the single matching contact. Keep the role scoped to the contacts and access levels the integration
  needs.
- Find the environment URL in the [Power Platform admin center](https://learn.microsoft.com/en-us/power-platform/admin/environments-overview):
  open **Manage → Environments**, select the environment, and copy the URL from its details. Enter
  only the HTTPS origin, such as `https://yourorg.crm.dynamics.com`. Do not append `/api/data/v9.2`,
  a page path, query, or fragment.
- Choose either OAuth or a manually supplied bearer token. OAuth requires an app registration and
  an instance operator to configure its client ID and secret in AiLoom. The manual path is for an
  operator who already has a valid Dataverse access token.

## Configure Microsoft Entra OAuth

Register a **Web** app in the Microsoft Entra tenant that can access the Dataverse environment.
Microsoft's [Dataverse app-registration walkthrough](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/walkthrough-register-app-azure-active-directory)
shows how to register the app, configure a redirect URI, add the Dataverse delegated
`user_impersonation` permission, and grant consent. The signed-in user still needs the Dataverse
Contact permissions described above; app registration does not grant table access by itself.

1. Set the app's Web redirect URI to the exact callback for your AiLoom installation:

   ```text
   https://<your-ailoom-public-origin>/v1/integrations/oauth/callback/dynamics365
   ```

   `<your-ailoom-public-origin>` is the public HTTPS origin configured as `PUBLIC_URL`, without a
   trailing path. For example, if `PUBLIC_URL=https://support.example.com`, register
   `https://support.example.com/v1/integrations/oauth/callback/dynamics365`. The URI must match
   exactly.

2. Give the app a client secret and configure the instance's `CRM_OAUTH_CLIENTS` secret as JSON:

   ```json
   { "dynamics365": { "clientId": "<application-client-id>", "clientSecret": "<client-secret>" } }
   ```

   Store this in the server's secret/configuration mechanism. Do not put the client secret in the
   browser, commit it, or share it with workspace users. Restart or redeploy the API as required by
   the instance's secret-loading setup.

3. In AiLoom, open **Workspace → Settings → Integrations**, choose **Microsoft Dynamics 365**, enter
   a connection name and the environment HTTPS origin, then select **Continue with OAuth**. Sign in
   as the integration user and grant the requested access. AiLoom requests the environment's
   `<environment-origin>/user_impersonation` scope and `offline_access` for delegated access and
   refresh-token support.

Microsoft documents [OAuth for Dataverse](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/authenticate-oauth)
and [Dataverse security roles](https://learn.microsoft.com/en-us/power-platform/admin/database-security).
Use the user-consent and app-registration policies approved by your organization's Entra
administrator.

## Connect with a bearer token manually

If you already have a Dataverse bearer access token from a trusted token-acquisition process, choose
**Microsoft Dynamics 365**, enter the connection name, environment HTTPS origin, and token in
**Access token or API key**, then choose **Connect**. The token is stored as an encrypted credential
and sent as a bearer token. AiLoom does not obtain or refresh tokens entered manually; when one
expires or is revoked, create a connection with a replacement token. Do not paste a client secret,
refresh token, or a token into an issue or support message.

## Test access and verify a contact write

**Test connection** calls Dataverse's read-only `WhoAmI` endpoint. It checks that the environment
and credential can reach Dataverse, but it does not create or update a contact and does not confirm
the integration user has the required Contact table permissions.

To verify a write, use a test workspace and a synthetic visitor with a unique email and name. From a
page that has loaded the AiLoom widget, identify that visitor:

```js
await AiloomChat.identify({
  externalId: 'crm-smoke-dynamics-001',
  email: 'crm-smoke-dynamics-001@example.com',
  name: 'AiLoom CRM Smoke Test',
});
```

The connector searches Dataverse for an exact email match. It creates a contact if there is no match,
updates the one matching contact, and rejects ambiguous multiple matches. The contact's name and
email are the only fields this connector writes.

1. Wait for the event in AiLoom's **Recent CRM events** to show **Delivered**.
2. Search the selected Dynamics environment for the synthetic email and verify the contact yourself.
   **Delivered** means Dataverse returned a successful response; AiLoom does not read the contact
   back after the write.
3. Delete the synthetic contact from the test environment and disconnect the temporary AiLoom
   integration.

Follow the shared [CRM live-sandbox smoke checklist](https://github.com/li4nee/Ailoom/blob/main/docs/integrations/crm-verification.md#live-sandbox-smoke)
for the common verification and cleanup steps. Test connection alone is not evidence of a contact
write. The [provider matrix](https://github.com/li4nee/Ailoom/blob/main/docs/integrations/crm-provider-matrix.md)
tracks provider status; Dynamics 365 remains beta until a sandbox delivery is recorded.

## References

- [Power Platform environments overview](https://learn.microsoft.com/en-us/power-platform/admin/environments-overview)
  — environment details and URLs in the admin center.
- [Register an app for Microsoft Dataverse](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/walkthrough-register-app-azure-active-directory)
  — Entra registration, redirect URI, and delegated permission setup.
- [Use OAuth with Microsoft Dataverse](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/authenticate-oauth)
  — Dataverse OAuth scopes and access tokens.
- [Role-based security for Dataverse](https://learn.microsoft.com/en-us/power-platform/admin/database-security)
  — assigning least-privilege table access.

Provider references checked on 2026-12-11. Recheck Microsoft's setup steps before changing a
production integration.
