# AiLoom

[![CI](https://github.com/li4nee/ailoom/actions/workflows/ci.yml/badge.svg)](https://github.com/li4nee/ailoom/actions/workflows/ci.yml)
[![License: AGPL-3.0-only](https://img.shields.io/badge/license-AGPL--3.0--only-blue)](LICENSE)
[![Packages: MIT](https://img.shields.io/badge/packages-MIT-green)](LICENSING.md)
[![Docs: CC-BY-4.0](https://img.shields.io/badge/docs-CC--BY--4.0-lightgrey)](LICENSING.md)
[![Status: public beta](https://img.shields.io/badge/status-public--beta-orange)](#status)

**Self-hosted AI customer support with a shared human inbox and controlled actions.** AiLoom answers from your support knowledge, shows its sources, completes approved customer tasks through reviewed APIs, and hands conversations to your team when a person is needed.

[Get started](https://li4nee.github.io/Ailoom/getting-started/) · [Documentation](https://li4nee.github.io/Ailoom/) · [Contribute](CONTRIBUTING.md)

## Watch the core product demo

[![AiLoom core product demo: hosting, bring your own model key, knowledge, widget, human handoff, read-only tools, CRM, and operating limits](docs/assets/full-product-demo-poster.jpg)](https://youtu.be/rStF1bNelOM)

[Watch the 8–9 minute narrated demo on YouTube](https://youtu.be/rStF1bNelOM) · [Download MP4](videos/ailoom-tour/full-demo/renders/full-product-demo.mp4) · [English captions](videos/ailoom-tour/full-demo/full-product-demo.en.vtt) · [Watch the 80-second overview](videos/ailoom-tour/renders/ailoom-product-tour.mp4) · [Browse each workflow](https://li4nee.github.io/Ailoom/#explore-the-product)

This recording covers the core inbox and read-only lookup workflows. It predates controlled actions,
private egress, enterprise sign-in, and customer attachments; the current guides below describe
those capabilities.

<details>
<summary>Browse all 16 chapters</summary>

- [00:00 — Keep the whole conversation](https://youtu.be/rStF1bNelOM?t=0)
- [00:20 — One support workflow](https://youtu.be/rStF1bNelOM?t=20)
- [00:47 — Host it on one machine](https://youtu.be/rStF1bNelOM?t=47)
- [01:15 — From source to first chat](https://youtu.be/rStF1bNelOM?t=75)
- [01:41 — Bring your own model key](https://youtu.be/rStF1bNelOM?t=101)
- [02:17 — Prepare knowledge and test evidence](https://youtu.be/rStF1bNelOM?t=137)
- [02:53 — Shape the visitor experience](https://youtu.be/rStF1bNelOM?t=173)
- [03:20 — Hand off without a reset](https://youtu.be/rStF1bNelOM?t=200)
- [03:43 — Route work to available agents](https://youtu.be/rStF1bNelOM?t=223)
- [04:07 — Keep tools inside admin limits](https://youtu.be/rStF1bNelOM?t=247)
- [04:45 — Connect CRM contacts deliberately](https://youtu.be/rStF1bNelOM?t=285)
- [05:39 — Choose exactly what CRM receives](https://youtu.be/rStF1bNelOM?t=339)
- [06:18 — Learn from every support outcome](https://youtu.be/rStF1bNelOM?t=378)
- [06:51 — Know what data moves](https://youtu.be/rStF1bNelOM?t=411)
- [07:31 — A capable public beta](https://youtu.be/rStF1bNelOM?t=451)
- [08:16 — Grounded answers. Human support. Your control.](https://youtu.be/rStF1bNelOM?t=496)

</details>

## What AiLoom does

- **Grounded support:** index help pages, files, and text; test retrieval; inspect answer sources and traces.
- **A complete support flow:** embed a branded widget with citations, handoff, feedback, cards, carousels, quick replies, and bounded forms.
- **A team inbox:** route work with agent presence, capacity limits, and response or resolution targets.
- **Controlled customer tasks:** let a bot start a reviewed API action with validated inputs, customer confirmation, optional agent approval, idempotency, and read-back verification. Use a private egress agent when the customer API is reachable only inside a private network.
- **Customer attachments:** accept scoped visitor uploads after malware scanning, with local OCR for visitor-reviewed image text. Store files locally, in Cloudinary, or in AWS S3 and compatible object storage such as Cloudflare R2 and MinIO.
- **Enterprise staff access:** support authenticator MFA, OIDC or SAML sign-in, and SCIM provisioning with workspace-scoped role mapping.
- **Operational visibility:** review knowledge gaps, model use, cost, latency, prompt releases, and retrieval evaluations.
- **Privacy controls:** choose whether email, phone, payment-card, and credential values are redacted from new transcripts and before AI or tool requests.
- **Self-hosted by design:** run on PostgreSQL with pgvector and connect a supported hosted or local model provider.

## Feature walkthroughs

Six separate, narrated tours cover the setup and the main customer, agent, and admin workflows. Each is about a minute long, uses the same voice, and includes English captions. Select a poster to play a video.

| Set up and integrate                                                                                                                                                          | Configure the customer experience                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![Set up AiLoom, add the widget, and connect integrations](docs/assets/workflow-setup-integrations-poster.jpg)](videos/ailoom-tour/renders/workflows/setup-integrations.mp4) | [![Configure cards, quick replies, and a support form](docs/assets/workflow-widget-experience-poster.jpg)](videos/ailoom-tour/renders/workflows/widget-experience.mp4) |
| [Play setup and integration](videos/ailoom-tour/renders/workflows/setup-integrations.mp4)                                                                                     | [Play the widget walkthrough](videos/ailoom-tour/renders/workflows/widget-experience.mp4)                                                                              |

| Ground answers in knowledge                                                                                                                                                  | Bring a person into the conversation                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [![Add knowledge, test retrieval, and inspect answer evidence](docs/assets/workflow-grounded-answers-poster.jpg)](videos/ailoom-tour/renders/workflows/grounded-answers.mp4) | [![Route a customer handoff to an agent](docs/assets/workflow-human-handoff-poster.jpg)](videos/ailoom-tour/renders/workflows/human-handoff.mp4) |
| [Play the knowledge walkthrough](videos/ailoom-tour/renders/workflows/grounded-answers.mp4)                                                                                  | [Play the handoff walkthrough](videos/ailoom-tour/renders/workflows/human-handoff.mp4)                                                           |

| Keep tools inside admin limits                                                                                                                                              | Measure and improve answer quality                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [![Review bounded API and MCP tools and privacy controls](docs/assets/workflow-safe-tools-privacy-poster.jpg)](videos/ailoom-tour/renders/workflows/safe-tools-privacy.mp4) | [![Inspect traces, evaluations, prompt releases, and knowledge gaps](docs/assets/workflow-answer-quality-poster.jpg)](videos/ailoom-tour/renders/workflows/answer-quality.mp4) |
| [Play the tools and privacy walkthrough](videos/ailoom-tour/renders/workflows/safe-tools-privacy.mp4)                                                                       | [Play the answer quality walkthrough](videos/ailoom-tour/renders/workflows/answer-quality.mp4)                                                                                 |

The demos use synthetic Northwind Outfitters data and a mock AI provider in a local workspace. The answer trace is seeded with retrieved evidence; no shared public sandbox is available.

### Admin and agent screens

These labeled screenshots show the controls and inbox details at a glance.

| Widget interactions                                                                                                                                    | Routing and service targets                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![Admin-configured bounded support form](docs/assets/screenshot-showcase-interaction-form.png)](docs/assets/screenshot-showcase-interaction-form.png) | [![Agent presence, least-loaded assignment, and capacity](docs/assets/screenshot-showcase-operations.png)](docs/assets/screenshot-showcase-operations.png) |
| [![Customer quick reply in the widget](docs/assets/screenshot-showcase-quick-reply.png)](docs/assets/screenshot-showcase-quick-reply.png)              | [![Response and resolution targets for handoffs](docs/assets/screenshot-showcase-sla.png)](docs/assets/screenshot-showcase-sla.png)                        |
| [![Visitor handoff request in the team inbox](docs/assets/screenshot-showcase-inbox.png)](docs/assets/screenshot-showcase-inbox.png)                   | [![Agent reply in the shared conversation](docs/assets/screenshot-showcase-agent-reply.png)](docs/assets/screenshot-showcase-agent-reply.png)              |
| [![Support volume, feedback, tokens, and cost](docs/assets/screenshot-showcase-usage.png)](docs/assets/screenshot-showcase-usage.png)                  | [![Repeated unanswered questions to improve source coverage](docs/assets/screenshot-showcase-insights.png)](docs/assets/screenshot-showcase-insights.png)  |
| [![Choose categories to redact before provider requests](docs/assets/screenshot-showcase-privacy.png)](docs/assets/screenshot-showcase-privacy.png)    | [![Review tool inputs, scope, and output fields](docs/assets/screenshot-showcase-tools.png)](docs/assets/screenshot-showcase-tools.png)                    |

To run the seeded demo after starting the local development stack:

```bash
pnpm --filter @app/api fetch-model
pnpm --filter @app/api db:seed
```

Sign in at `http://localhost:5173` with `dev@example.com` / `devpassword`. The seed is for a local development database only; do not use it in production.

## How it works

![AiLoom deployment architecture: the widget and admin app connect through Caddy to the API, worker, and PostgreSQL; outbound provider requests are guarded](docs/assets/system-overview.svg)

The Docker Compose deployment uses Caddy, a NestJS API, a background worker, and PostgreSQL with pgvector. PostgreSQL also stores background jobs and powers live inbox updates, so a separate Redis or vector database is not required. See the [architecture guide](https://li4nee.github.io/Ailoom/architecture/) for the system and request-flow diagrams.

### Read-only tools and controlled actions

Read-only HTTP and remote MCP tools use fixed destinations, bounded inputs, output-field allowlists,
timeouts, and per-answer call limits. The model cannot choose their destination or turn them into
write requests. AiLoom is an outbound MCP client; it does not expose an MCP server.

Controlled actions are a separate, admin-reviewed workflow for specific customer changes. Actions
use pinned endpoints and schemas, check eligibility and resource ownership, require customer
confirmation, can require agent approval, and verify the result before returning a receipt. They
fail closed on ambiguous results rather than retrying a write. Public actions use approved HTTPS
destinations; [private egress](https://li4nee.github.io/Ailoom/private-egress/) routes a pinned
customer API through a registered agent. See [read-only tools](https://li4nee.github.io/Ailoom/tool-calling/)
and [controlled actions](https://li4nee.github.io/Ailoom/controlled-actions/) for the boundaries
and setup steps.

## Run locally

Requirements: Docker Compose, Node.js 24, and pnpm 12.

```bash
git clone https://github.com/li4nee/ailoom.git
cd ailoom
cp .env.example .env
pnpm install --frozen-lockfile
pnpm secrets:generate
```

Paste the generated secrets into `.env`. For local HTTP, set:

```dotenv
PUBLIC_URL=http://localhost:8080
HTTP_PORT=8080
POSTGRES_USER=ailoom
POSTGRES_PASSWORD=replace-with-a-long-url-safe-password
POSTGRES_DB=ailoom
```

Start the stack:

```bash
docker compose -f deploy/docker-compose.yml --env-file .env up -d --build --wait
```

Open `http://localhost:8080` and create an account. The first signup becomes the instance admin. Create a workspace, add a bot and model credential, index a knowledge source, then test a question in the bot playground. See [self-hosting](https://li4nee.github.io/Ailoom/self-hosting/) before exposing an instance to the internet.

## Develop locally

```bash
pnpm install
cp .env.example .env
pnpm secrets:generate
docker compose -f deploy/docker-compose.dev.yml up -d
pnpm db:migrate
pnpm dev
```

Set `PUBLIC_URL=http://localhost:3000` and `DATABASE_URL=postgres://app:app@localhost:55432/app` in `.env`. Start the worker in another terminal with `pnpm --filter @app/api dev:worker`. Fetch the local embedding model with `pnpm --filter @app/api fetch-model` before integration tests that use it. The dev stack includes Mailpit at `http://localhost:8025`.

| Command          | Purpose                        |
| ---------------- | ------------------------------ |
| `pnpm lint`      | Lint the workspace             |
| `pnpm typecheck` | Type-check the workspace       |
| `pnpm test`      | Run unit and integration tests |
| `pnpm build`     | Build packages and apps        |
| `pnpm e2e`       | Run browser end-to-end tests   |

See [Contributing](CONTRIBUTING.md) for development and review guidelines.

## Documentation

- **Install and operate:** [Getting started](https://li4nee.github.io/Ailoom/getting-started/), [self-hosting](https://li4nee.github.io/Ailoom/self-hosting/), [configuration](https://li4nee.github.io/Ailoom/configuration/), [backups](https://li4nee.github.io/Ailoom/backups/), and [upgrades](https://li4nee.github.io/Ailoom/upgrades/).
- **Build your support workflow:** [Widget](https://li4nee.github.io/Ailoom/widget/), [customer uploads](https://li4nee.github.io/Ailoom/customer-uploads/), [controlled actions](https://li4nee.github.io/Ailoom/controlled-actions/), [private egress](https://li4nee.github.io/Ailoom/private-egress/), [agent productivity](https://li4nee.github.io/Ailoom/agent-productivity/), [analytics](https://li4nee.github.io/Ailoom/analytics/), and [knowledge freshness](https://li4nee.github.io/Ailoom/knowledge-freshness/).
- **Review AI behavior:** [Evaluation suite](https://li4nee.github.io/Ailoom/eval-suite/), [answer verification](https://li4nee.github.io/Ailoom/answer-verification/), and [tool calling](https://li4nee.github.io/Ailoom/tool-calling/).
- **Understand trust and integrations:** [Data handling](https://li4nee.github.io/Ailoom/data-handling/), [security](https://li4nee.github.io/Ailoom/security/), [staff MFA](https://li4nee.github.io/Ailoom/security/staff-authentication/), [enterprise authentication and SCIM](https://li4nee.github.io/Ailoom/enterprise-auth/), [providers](https://li4nee.github.io/Ailoom/providers/), and [integrations](https://li4nee.github.io/Ailoom/integrations/).
- **Technical references:** [Maintainer documentation index](docs/README.md), [current v0.2.0 product and architecture overview](docs/project-overview-v0.2.0.md), [open-work roadmap](docs/roadmap-v0.2.0.md), [architecture decisions](docs/adr/README.md), [historical system specification](docs/spec.md), and [historical architecture baseline](docs/architecture.md).

## Status

The latest release is `v0.2.0`. AiLoom is in public beta and remains on `0.x`; APIs, configuration, and database schema may change between releases. AiLoom is self-hosted, not a managed service. Operators manage their infrastructure, access controls, backups, and model-provider terms. Read the [upgrade notes](https://li4nee.github.io/Ailoom/upgrades/) before upgrading. See the [current product overview](docs/project-overview-v0.2.0.md) and [open-work roadmap](docs/roadmap-v0.2.0.md) for shipped scope, architecture, known limits, and remaining work.

## License

The API and admin app are **AGPL-3.0-only**. The widget and shared packages are **MIT**. Documentation is **CC-BY-4.0**. See [LICENSING.md](LICENSING.md) for details.
