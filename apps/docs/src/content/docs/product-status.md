---
title: Product status and roadmap
description: Current AiLoom features, known limits, and proposed small improvements for future releases.
---

**Current release:** v0.2.0 · **Stage:** self-hosted public beta · **Snapshot:** December 9, 2026

AiLoom combines knowledge-backed customer answers, a shared human inbox, and admin-configured
customer tasks. It is a self-hosted product; operators run the database, storage, email, malware
scanner, backups, and model-provider connections. This is a release-specific snapshot. The live
[GitHub issue list](https://github.com/li4nee/Ailoom/issues) remains the source of issue status.

## What is built

| Product area              | Shipped capabilities                                                                                                                                                                                          | Current limits and detail                                                                                                                                                                                                                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Self-hosting              | Docker Compose deployment; Caddy single origin; API and worker; PostgreSQL 18 with pgvector and pg-boss; local, S3-compatible, or Cloudinary file storage.                                                    | AiLoom does not provide managed hosting. Operators own backups, email, storage, scanner, model access, and upgrades. See [self-hosting](/self-hosting/), [backups](/backups/), and [upgrades](/upgrades/).                                                                                                                         |
| Grounded answers          | Website sources, files, and text are indexed into versioned knowledge; hybrid retrieval, citations, configurable answer checks, evaluation, prompt releases, unanswered questions, and traces.                | Model quality depends on provider, knowledge quality, and evaluation. See [knowledge freshness](/knowledge-freshness/), [answer verification](/answer-verification/), and [evaluation](/eval-suite/).                                                                                                                              |
| Visitor widget            | Embeddable chat, citations, feedback, handoff, welcome interactions, forms, quick replies, and six locales: English, Spanish, French, German, Portuguese, and Hindi.                                          | The website widget is the only full inbound support channel today. See [widget](/widget/).                                                                                                                                                                                                                                         |
| Team inbox                | Assignment, presence, routing capacity, priority, tags, search, attachment filtering, saved replies, internal notes, notifications, shortcuts, bulk actions, CSV export, visitor blocks, and contact erasure. | Search in the saved-reply manager remains open: [#120](https://github.com/li4nee/Ailoom/issues/120). See [agent productivity](/agent-productivity/).                                                                                                                                                                               |
| Human handoff             | Online-agent and business-hours checks, visitor email capture, first-response targets, idle close, transcript email, and optional Slack handoff alerts.                                                       | SLAs do not include holiday calendars, pause conditions, escalation tiers, or automatic reassignment. See [agent productivity](/agent-productivity/).                                                                                                                                                                              |
| AI for agents             | Handoff summaries and suggested replies remain drafts for an agent to review; answer corrections can be reviewed into knowledge; activity and quality reports are available.                                  | AI assistance is opt-in and can be disabled per bot. See [agent productivity](/agent-productivity/) and [analytics](/analytics/).                                                                                                                                                                                                  |
| Configured customer tasks | Versioned procedures, simulation, persisted runs, confirmation, optional agent approval, fixed API actions, idempotency, emergency stop, independent read-back, and private egress.                           | The model does not choose arbitrary endpoints or decide authorization. See [procedures](/procedures/), [controlled actions](/controlled-actions/), and [private egress](/private-egress/).                                                                                                                                         |
| Customer files            | Per-bot attachment setting, model-compatibility checks, size and file-signature checks, fail-closed ClamAV scanning, private storage, authorized downloads, and local OCR preview.                            | Scheduled deletion at the 30-day expiry is not wired yet; [issue #119](https://github.com/li4nee/Ailoom/issues/119) tracks it. See [customer uploads](/customer-uploads/).                                                                                                                                                         |
| Identity and privacy      | Workspace-scoped roles, TOTP MFA, OIDC, SAML, SCIM, redaction, retention jobs, contact erasure, workspace purge, and audit records.                                                                           | The browser suite covers MFA and SAML redirect construction; a full signed SAML assertion callback scenario remains a security test gap. See [enterprise authentication](/enterprise-auth/), [security](/security/), and the [release security review](https://github.com/li4nee/Ailoom/blob/main/docs/security-review-v0.2.0.md). |
| Integrations              | Contact paths for HubSpot, Salesforce, Dynamics 365, Zoho, Pipedrive, Zendesk, Intercom, and Freshdesk; signed webhooks, Slack handoff alerts, and opt-in Zendesk handoff tickets.                            | Provider readiness differs. Live CRM smoke tests, OAuth refresh coverage, and some provider setup guides remain open. Review the [provider matrix](https://github.com/li4nee/Ailoom/blob/main/docs/integrations/crm-provider-matrix.md).                                                                                           |

## Small improvements in the contributor backlog

These tasks are narrow additions to the existing product. Their issue descriptions are the source
for acceptance criteria and may change as contributors work on them.

### Integration and identity confidence

- Add a repeatable, opt-in live CRM sandbox smoke workflow ([#61](https://github.com/li4nee/Ailoom/issues/61)).
- Test OAuth token refresh and recovery from revoked or invalid credentials for each CRM provider
  ([#62](https://github.com/li4nee/Ailoom/issues/62)).
- Finish Freshdesk OAuth authorization and Zendesk handoff ticket creation
  ([#60](https://github.com/li4nee/Ailoom/issues/60), [#63](https://github.com/li4nee/Ailoom/issues/63)).
- Add a complete signed SAML assertion browser test, including invalid signature, wrong audience,
  expired assertion, mismatched request ID, and replay rejection. This is a documented test gap in
  the [security review](https://github.com/li4nee/Ailoom/blob/main/docs/security-review-v0.2.0.md).
- Expand widget interaction accessibility checks ([#65](https://github.com/li4nee/Ailoom/issues/65))
  and test more admin setup flows, including saved replies, session revocation, and visitor blocks
  ([#114](https://github.com/li4nee/Ailoom/issues/114), [#115](https://github.com/li4nee/Ailoom/issues/115), [#117](https://github.com/li4nee/Ailoom/issues/117)).

### Operator and knowledge quality

- Schedule and retry deletion of expired uploads ([#119](https://github.com/li4nee/Ailoom/issues/119)).
- Add bounded OCR for scanned PDFs ([#67](https://github.com/li4nee/Ailoom/issues/67)) and publish a
  safe first-procedure example ([#111](https://github.com/li4nee/Ailoom/issues/111)).
- Review the Spanish, French, German, Portuguese, and Hindi widget copy, then smoke-test the locales
  on mobile ([#104](https://github.com/li4nee/Ailoom/issues/104)–[#108](https://github.com/li4nee/Ailoom/issues/108), [#118](https://github.com/li4nee/Ailoom/issues/118)).
- Add mobile and install-flow polish for the widget snippet and default locale
  ([#116](https://github.com/li4nee/Ailoom/issues/116), [#121](https://github.com/li4nee/Ailoom/issues/121)).

### Inbox and integration polish

- Add safe saved-reply search that disables reorder while the result list is filtered
  ([#120](https://github.com/li4nee/Ailoom/issues/120)).
- Finish provider setup guides and sandbox coverage for Salesforce and Zendesk
  ([#55](https://github.com/li4nee/Ailoom/issues/55), [#58](https://github.com/li4nee/Ailoom/issues/58)).
- Make browser test ports and Compose project names configurable to avoid collisions
  ([#66](https://github.com/li4nee/Ailoom/issues/66)).

The remaining open issues include additional documentation and test coverage. Browse the complete
[live issue list](https://github.com/li4nee/Ailoom/issues) and the dated
[v0.2.0 roadmap snapshot](https://github.com/li4nee/Ailoom/blob/main/docs/roadmap-v0.2.0.md).

## Evidence before adding broader scope

For pilot readiness, collect permissioned customer stories with concrete before-and-after measures
such as first response time, verified self-service resolution, human escalation rate, and confirmed
action completion. Keep the sample size, time period, and definition beside every number. Do not
publish a customer name, logo, quote, or metric without that customer's approval.

The v0.2.0 review records 22 passing browser tests, a successful upgrade drill from v0.1.0, and
passing build, type, database, audit, and browser checks for the current release work. It also
records sandbox-restricted API unit failures and unresolved image findings; those are not described
as clean results. See the complete [security and release review](https://github.com/li4nee/Ailoom/blob/main/docs/security-review-v0.2.0.md).

## Longer-term directions

- **More inbound channels:** evaluate WhatsApp, email, and voice adapters that put conversations in
  the same inbox. Define identity mapping, threading, consent, attachments, retry behavior, and
  handoff before implementation. Current SMTP delivery, Slack notifications, signed webhooks, and
  Zendesk handoff tickets are integrations, not full inbound channels.
- **Hosted cloud and billing:** the product remains self-hosted. A hosted offering, plans, usage
  metering, and quotas would need customer, security, and operating-cost validation first.
- **A broader tool and integration catalog:** AiLoom already supports read-only HTTP/MCP lookups
  and fixed, admin-configured write actions. Future tools could add more native integrations and
  write-capable workflows. Keep scoped credentials, fixed schemas and destinations, configured
  approval, idempotency, and independent verification as requirements for write tools.

These directions have no release date. The [GitHub issue tracker](https://github.com/li4nee/Ailoom/issues)
and maintainer [roadmap file](https://github.com/li4nee/Ailoom/blob/main/docs/roadmap-v0.2.0.md)
show the current contributor work and decisions.
