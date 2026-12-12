# Architecture Decision Records

Accepted decisions and active proposals for AiLoom are recorded here. Each ADR captures the
context, chosen approach, consequences, and alternatives considered. New architectural changes
should update an existing record or add the next numbered ADR using
[`000-template.md`](000-template.md).

| ADR                                       | Status   | Date       | Decision                                                                                           |
| ----------------------------------------- | -------- | ---------- | -------------------------------------------------------------------------------------------------- |
| [001](001-typeorm.md)                     | Accepted | 2026-11-09 | Use TypeORM with disciplined migrations and raw SQL only where needed.                             |
| [002](002-pg-boss.md)                     | Accepted | 2026-11-09 | Use PostgreSQL-backed pg-boss rather than adding Redis for jobs.                                   |
| [003](003-vercel-ai-sdk.md)               | Accepted | 2026-11-09 | Use the Vercel AI SDK behind one internal model service; do not add LangChain/LangGraph initially. |
| [004](004-single-origin.md)               | Accepted | 2026-11-09 | Serve admin, API, and widget through one public origin using Caddy.                                |
| [005](005-sse-over-websockets.md)         | Accepted | 2026-11-09 | Use Server-Sent Events for server-to-client streaming and live updates.                            |
| [006](006-vector-storage.md)              | Accepted | 2026-11-09 | Store vectors in pgvector with dimension-specific partial indexes.                                 |
| [007](007-jwt-auth.md)                    | Accepted | 2026-11-09 | Keep access JWTs short-lived and identity-only; check authorization in PostgreSQL.                 |
| [008](008-admin-spa.md)                   | Accepted | 2026-11-09 | Build the admin as a static Vite single-page application.                                          |
| [009](009-split-licensing.md)             | Accepted | 2026-11-09 | License server/admin as AGPL-3.0-only and widget/shared packages as MIT.                           |
| [010](010-local-embeddings.md)            | Accepted | 2026-11-09 | Ship pinned local embedding models in the API image.                                               |
| [011](011-action-idempotency.md)          | Accepted | 2026-12-08 | Persist action idempotency and reconcile ambiguous writes by read-back; never blindly retry.       |
| [012](012-procedure-state-machine.md)     | Accepted | 2026-12-08 | Persist version-pinned procedure runs with guarded, resumable state transitions.                   |
| [013](013-controlled-egress.md)           | Accepted | 2026-12-08 | Route outbound HTTP through one policy-enforcing boundary and fixed private-egress connections.    |
| [014](014-upload-storage-and-scanning.md) | Accepted | 2026-12-08 | Process private uploads behind storage and malware-scanner interfaces.                             |
| [015](015-saml-library.md)                | Accepted | 2026-12-08 | Use Node-SAML directly while keeping tenant, replay, callback, and login policy in AiLoom.         |
| [016](016-inbound-channel-adapter.md)     | Proposed | 2026-12-11 | Normalize inbound channel messages; recommend email as the first channel after provider review.    |

ADRs 001–015 are accepted. ADR-016 is a proposal and does not authorize implementation or a
production channel connection; it records the adapter contract and first-channel recommendation
for review. The earliest ADRs document foundational choices; ADRs 011–015 capture later decisions
for customer actions, persisted procedures, outbound egress, uploads, and SAML.
