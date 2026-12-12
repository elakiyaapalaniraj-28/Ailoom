---
title: Data handling
description: What an AiLoom instance stores, sends to providers, and retains
---

AiLoom is self-hosted. The instance operator controls the server, database, uploaded-file
storage, backups, logs, email transport, and which model and integration providers are
configured. AiLoom does not send telemetry or phone home. Operators should tell their own
customers what data the instance collects and which providers receive it.

## What the instance stores

PostgreSQL stores account and workspace records, contacts and their configured identity
attributes, conversation messages and workflow state, bot instructions, knowledge-source
metadata and indexed content, generation traces and usage, audit records, integration state,
and file metadata. File bytes use the selected `STORAGE_PROVIDER`: local disk (`/data/files` in
the Compose deployment), AWS S3 or an S3-compatible store such as Cloudflare R2 or MinIO, or
Cloudinary. Provider and integration credentials are encrypted using `ENCRYPTION_KEYS`; losing
those keys can make saved credentials unrecoverable.

Generation traces can include the prompt version, bot instructions, retrieved content and
scores, provider and model names, token counts, cost, latency, and outcome. Admins can inspect
answer details in the trace view. Treat database access and trace access as access to customer
conversation data.

Bot admins can enable email, phone, payment-card, and credential redaction in bot behavior
settings. Selected values are replaced with typed markers before new visitor and agent messages
are stored, before conversation text is sent to chat, rewrite, verification, or agent-assist
models, before configured tools receive arguments, and in persisted provider snapshots. Existing
transcripts are not rewritten, but selected values in old messages are redacted before AI or tool
requests. Redaction applies to common formats, uses a checksum for payment-card candidates, and
can miss unusual or deliberately obfuscated values. It is not a substitute for reviewing what a
provider or integration receives. It does not change contact identity attributes explicitly
selected for CRM sync or knowledge-source indexing.

## Where data is sent

- **Chat and embedding providers:** A chat request can include the bot instructions, relevant
  knowledge, recent conversation history, and the visitor's latest message. Embedding requests
  include the text being indexed or searched. These are sent to the provider configured for
  that bot. For chat search queries, the bot's selected PII categories are redacted before
  embedding. Knowledge-source indexing is unchanged. Built-in local embeddings run inside the AiLoom deployment; Ollama sends requests
  to the configured Ollama host. Check each provider's data-processing terms and retention
  settings before connecting it.
- **Email provider:** When email is enabled, the configured SMTP or Resend service processes
  the recipient and the email content AiLoom sends, such as account messages and configured
  handoff or reply notifications. `EMAIL_TRANSPORT=none` logs email content locally instead
  of delivering it; do not use that mode on a public instance.
- **CRM and webhooks:** Integrations send their configured contact fields and event payloads.
  Supported CRM context sync sends only the compact summary and analysis fields that an admin
  maps; native CRM sync does not send the full transcript. Webhooks use type-specific event
  payloads. Review [Integrations](/integrations/) before connecting a destination.
- **Website widget:** The widget sends chat messages and the configured visitor identity
  fields to the AiLoom instance. Only send identity fields your website has verified. See
  [Widget identity](/widget/#identifying-visitors).
- **Customer attachments:** Upload bytes are sent to the configured ClamAV scanner and file
  storage backend. When S3-compatible storage or Cloudinary is selected, the object leaves the
  AiLoom host. Image OCR runs locally in the API container; extracted text is shown to the visitor
  and is sent to a model only if the visitor chooses to submit it as a message. See
  [Customer uploads](/customer-uploads/).
- **Controlled actions:** A confirmed action sends its configured fields to the fixed customer
  API. With private egress, the encrypted request is delivered to the registered agent, which
  sends it to the pinned private API and returns the read-back result. See
  [Controlled actions](/controlled-actions/) and [Private egress](/private-egress/).
- **Enterprise identity:** OIDC or SAML sign-in exchanges the configured authentication claims
  with the identity provider. SCIM sends provisioning requests to AiLoom; the IdP supplies user
  profile and group data. See [Enterprise authentication](/enterprise-auth/).

AiLoom does not control how external providers retain or use data after receiving it. Review
their current settings and terms directly.

## Retention and deletion

The cleanup worker runs once daily at 03:00 UTC. Current defaults are:

| Data                       | Default                                              | Behavior                                                                                                                                                                                                         |
| -------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conversations and messages | Keep indefinitely (`RETENTION_CONVERSATIONS_DAYS=0`) | When enabled, hard-deletes conversations with no message within the configured number of days if they are closed or still AI-owned. Conversations assigned to a person or waiting for a person are retained.     |
| Generation traces          | 90 days                                              | Hard-deletes older traces. Set to `0` to disable cleanup.                                                                                                                                                        |
| Revoked sessions           | 90 days                                              | Hard-deletes old revoked session records. Set to `0` to disable cleanup.                                                                                                                                         |
| Customer attachments       | 30-day expiry timestamp                              | Visitor removal, qualifying conversation retention, and workspace purge delete blobs. Automatic cleanup by attachment expiry is not scheduled in this release; do not treat the timestamp as guaranteed erasure. |

Conversation retention uses the time of the last message, not the creation date. Retention
deletes primary database records; it does not erase copies already included in backups or
copies delivered to an email, CRM, or webhook provider.

Deleting a workspace queues a background purge of that workspace's database records and
uploaded files. Keep the worker running and check its logs to confirm the purge completed.
Existing backups remain until the operator's backup lifecycle removes them.

Workspace owners and admins can fulfill a contact erasure request from an associated conversation
in the shared inbox: open the conversation, choose **Erase visitor data** in the sidebar's **Privacy**
section, and confirm. The [agent guide's contact sidebar section](/agent-productivity/#customer-context)
describes that workflow. Erasure deletes the contact profile and its workspace conversation
history and messages, local CRM-link records, upload records and stored file objects, conversation
traces, tool invocations, and related integration events and webhook deliveries. Other contacts
are unaffected. AiLoom keeps an audit event with the erased contact ID and counts of its conversations
and uploads.

Erasure does not remove backups, host logs, or copies already sent to external CRM, webhook, email,
or model providers. Operators must handle those copies using their backup and provider retention
controls. Deleting a user account is not a contact-data export or erasure workflow.

## Backups, keys, and access

The bundled backup scripts include PostgreSQL and files in the local `/data/files` volume. They do
not copy objects from S3-compatible storage or Cloudinary; back up those objects separately and
include a restore check for the selected backend. Backups can contain conversations, contacts,
traces, file metadata, and encrypted provider credentials. Store them off-host, restrict access,
encrypt them, and set a deletion schedule. Keep the matching `ENCRYPTION_KEYS` securely available
for restore, separately from the backup archive. See [Backups and restore](/backups/).

Use a production email service, restrict signup as appropriate, protect the host and database,
and limit admin access to people who need to handle conversation data. See [Security](/security/)
and [Configuration](/configuration/) for the relevant controls.
