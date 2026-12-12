# ADR-016: Define a provider-neutral inbound channel adapter

Date: 2026-12-11

Status: Proposed

## Context

AiLoom currently receives customer messages through the web widget. A conversation stores a
`channel` (currently only `web`), a workspace, bot, contact, status, and conversation metadata.
Widget visitors are scoped by a short-lived token whose claims bind the contact, bot, and
workspace. The message and handoff services enforce that scope before reading or changing a
conversation. Attachments require explicit consent, size/type checks, malware scanning, private
storage, and scoped downloads. Assignment, handoff, realtime events, usage accounting, and durable
CRM events are already part of the web workflow.

The [current roadmap](../roadmap-v0.2.0.md#proposed-next-direction) identifies email, WhatsApp,
and voice as future channels, with identity, threading, consent, attachments, retries, and handoff
still to be defined. These channels cannot safely be added as a second widget route with
provider-specific fields scattered through shared services. Each provider retries deliveries,
identifies threads and senders differently, and supplies different evidence about identity and
consent. A future channel must create the same workspace-scoped inbox conversation while preserving
the assurances and privacy boundaries of its source channel.

This is a design proposal only. It adds no channel, database schema, provider, or behavior to the
current product.

## Decision

Introduce a provider adapter boundary for inbound messages. The adapter authenticates and validates
the provider delivery, then emits a small normalized event to a channel-independent conversation
ingress service. That service owns tenant resolution, identity mapping, thread resolution,
deduplication, persistence, and dispatch into the existing conversation workflow. Provider data
must not be trusted to choose a workspace or bot without matching a server-configured channel
connection.

### Normalized inbound event

The internal event should carry only fields needed to process and audit the delivery:

| Field                                  | Meaning                                                                                                         |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `connectionId`                         | Server-resolved workspace channel configuration; never accepted as an untrusted tenant selector.                |
| `providerMessageId`                    | Stable provider message/delivery identity, scoped to the connection.                                            |
| `providerThreadId`                     | Provider's stable conversation/thread identity, when available.                                                 |
| `providerSequence`                     | Authoritative per-thread order, or enough provider history to recover that order.                               |
| `senderId`                             | Provider-scoped sender identity used to map a channel contact.                                                  |
| `senderAddress`                        | Address required for a reply (for example, email); classify its trust separately from verified AiLoom identity. |
| `occurredAt` / `receivedAt`            | Provider event time and AiLoom receipt time, kept distinct.                                                     |
| `content`                              | Normalized text and, if supported, structured content with bounded size.                                        |
| `attachments`                          | Provider references and bounded metadata; bytes are fetched and scanned through the upload pipeline.            |
| `identityEvidence` / `consentEvidence` | Explicit, typed evidence supplied by the adapter; absence means unverified or not opted in.                     |

The event also carries an adapter/provider identifier for diagnostics. It does not carry raw webhook
payloads, provider credentials, a caller-selected workspace ID, or an assertion that the sender is
verified. Provider-specific values stay inside the adapter or encrypted channel configuration.
Reject malformed, oversized, unsupported, or unverifiable deliveries before they reach the
conversation service.

### Stable channel identity and contact mapping

Represent a connected channel as a server-managed connection scoped to one workspace and one
provider account or destination. A channel identity is the tuple `(workspace, connection,
provider sender ID)`, not an email address or phone number shared across providers. Map that tuple
to a workspace contact through a dedicated identity mapping. Do not automatically merge contacts
across channels based only on matching email, phone, display name, or provider-supplied claims.

Keep the existing verified-identity fields for identities established by the current host-signed
assertion or email-code flow. A sender address carried by an authenticated provider delivery may
serve as a reply destination under that channel's policy, but it is not verified AiLoom identity
and is not sufficient authorization for customer-specific tools, resource access, data export, or
other operations that require verified identity. Those operations must use an assurance method
explicitly accepted by the action and must fail closed when the channel cannot provide it; see the
existing [customer-action idempotency and verification decision](011-action-idempotency.md).

### Conversation threading

Resolve a reply using the channel connection plus the provider's stable thread ID. If a provider has
no thread ID, an adapter may use documented message-reference identifiers; it must not infer a
thread from subject text, sender address, or a fuzzy time window alone. Enforce one active AiLoom
thread mapping for each `(workspace, connection, providerThreadId)` and create a new conversation
only when no mapping exists.

An inbound reply to a mapped thread appends a visitor message to that conversation and preserves
its channel. If the conversation was closed, reopen the same conversation as `needs_human` rather
than silently starting a second AI session or discarding the reply. The normal handoff/assignment
workflow, inbox authorization, audit history, and notification rules remain authoritative. A
future channel may define a stricter reopen policy only as a separate, explicit product decision.

### Deduplication, ordering, and retries

Use a unique receipt key `(workspace, connection, providerMessageId)` to make provider retries
idempotent. Persist the receipt, normalized message, thread/contact mapping changes, and an outbox
event in one database transaction. A duplicate delivery returns the provider's successful
acknowledgement without storing another message, consuming another conversation usage unit, or
starting another AI run. Conflicting reuse of one provider message ID with different content is
rejected and audited without recording the content in logs.

Keep provider event time for display and diagnosis, but do not use a sender-controlled timestamp to
reorder messages. Serialize thread mutations to avoid races and order messages by an authoritative
provider sequence or canonical provider thread history. A provider that offers neither can only be
processed in AiLoom receipt order, with late arrivals identified for operators; provider selection
must account for this limitation. Acknowledge only after durable acceptance; retry transient
failures with bounded backoff and a dead-letter path visible to the operator. Outbound replies need
a separate delivery record and stable idempotency key. If the provider cannot deduplicate sends, an
ambiguous timeout must be shown as unknown and reconciled; never blindly resend a potentially
delivered reply.

### Consent and attachments

Treat consent as purpose- and channel-specific evidence, not a boolean inferred from account
creation or an inbound message. Store the source, time, scope, and revocation state needed to honor
the channel's rules. An inbound support request permits only the response required to handle that
request; it does not grant marketing consent or consent to send content through another channel.
Honor provider opt-outs and workspace blocks before any outbound send.

Do not fetch provider attachment URLs directly from arbitrary webhook data. The adapter must use
the configured provider connection, constrain requests to documented provider origins, reject
redirects that leave the allowed origin, and enforce count/size/time limits before downloading.
Pass bytes through AiLoom's existing content sniffing, quarantine, malware scan, private storage,
authorized retrieval, and retention path, as defined in the
[upload and scanning decision](014-upload-storage-and-scanning.md). Keep attachments disabled until
the channel's disclosure and consent flow is explicit. A failed or unavailable scanner rejects the
attachment; it does not fall back to passing bytes or extracted text to a model.

### Handoff and inbox behavior

Create one normal AiLoom conversation for each resolved channel thread. Store the channel and a
reference to its thread mapping; do not create a parallel inbox model. Existing role checks and
workspace scoping apply to every read and mutation. Handoff changes the conversation through the
existing state transition and assignment workflow. Agent replies go back through the adapter for
the conversation's channel and thread; email notifications, Slack alerts, CRM delivery, and
Zendesk handoff tickets remain integrations, not inbound channels.

Do not include provider tokens, full webhook bodies, attachment bytes, or unredacted message
content in ordinary logs. Audit connection changes, failed authentication, consent changes,
identity mapping changes, delivery outcomes, and operator replay/dead-letter actions with stable
IDs and redacted metadata. Disconnecting a channel revokes its credentials and stops future
delivery; contact erasure must also remove its channel identity mappings and retained attachments.

### First channel recommendation: email

Implement email first, using one provider adapter at a time. Email is already a common support
entry point and the product has outbound email delivery primitives, but those notification and
agent-reply emails are not an inbound email channel and do not supply threading, inbound
authentication, or consent guarantees. A first provider must offer:

- authenticated, replay-resistant inbound webhooks with stable message and thread IDs, plus a
  sequence or canonical thread-history endpoint for ordering delayed events;
- a documented way to fetch attachments from a bounded provider origin;
- outbound replies in the same thread, with delivery receipts or idempotent send support;
- event status and retry behavior that can be represented in AiLoom's delivery records; and
- a sandbox or synthetic-address test mode that does not require paid credentials in CI.

Do not commit to a particular email vendor in this ADR. Select one only after confirming its
webhook signature verification, thread semantics, attachment retrieval, retention, and self-hosted
operating costs against the above contract.

Email is a narrower first step than voice, which adds real-time media, recording, and transcription
consent, or WhatsApp, which adds business-account setup, explicit opt-in, template, and delivery
window requirements. Direct provider-specific branches inside the widget and conversation services
are rejected because they would couple shared workflows to each vendor and duplicate trust checks.
Separate provider-owned conversation stores are rejected because they would fragment inbox,
assignment, retention, and audit behavior. Email still has meaningful risks: sender spoofing,
quoted-text parsing, thread ambiguity, large or malicious files, provider retry storms, and reply
loops. These require the adapter and test boundaries above; ordinary SMTP notifications do not
provide an inbound support channel.

## Required implementation and test plan

Before enabling a provider, implement the shared contract and test it with synthetic fixtures and
a fake transport. Contract tests must cover signature failure and replay, unknown connection,
cross-workspace rejection, duplicate and conflicting provider message IDs, thread continuation,
closed-thread reopening, out-of-order delivery, consent revocation, sender identity assurance,
attachment size/type and scanner failure, transient provider retries, and ambiguous outbound send
reconciliation. Use deterministic fake clocks and no real network calls in unit or CI tests.

Provide an opt-in sandbox smoke procedure for the selected provider using synthetic addresses and
attachments, cleanup steps, documented webhook setup, credential rotation, queue/dead-letter
monitoring, and recovery behavior. Record live-verification status separately from passing fake
transport tests.

## Compatibility and migration

Keep `web` as the default and retain the current widget token, origin check, contact claims,
conversation creation, message, upload, and handoff routes. Add a channel value only in a forward
database migration; existing rows and API clients continue to see `web`. Backfill no external
identities from `contacts.email` or `externalId`. Add channel-connection, channel-contact, and
channel-thread mappings with explicit workspace-scoped foreign keys and uniqueness constraints,
then route inbound provider events through the same conversation service without granting them
widget-token authority.

Before rollout, confirm inbox filters, message rendering, transcript export, retention, contact
erasure, audit history, realtime notifications, usage accounting, and channel-aware reply delivery
handle additional channel values. Existing integrations and web visitors keep their current
behavior when no channel connection is configured.

## Consequences

- A single normalized ingress path can reuse the workspace-scoped contact, conversation, handoff,
  inbox, audit, and retention model without teaching core services each provider's webhook format.
- Provider account identity, sender assurance, consent, and message deduplication become explicit
  domain data instead of being guessed from email or phone values.
- Email is the recommended first channel, but provider selection and production enablement remain
  open until its webhook, thread, attachment, delivery, and sandbox contracts pass review.
- Channel connections and mappings require new schema, credential lifecycle, retention, and
  operator tooling; this proposal does not resolve their final table/API shape.
- Delayed, duplicated, forged, out-of-order, or ambiguously delivered provider events remain
  operational risks that require contract tests and visible reconciliation paths.
