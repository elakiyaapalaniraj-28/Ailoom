---
title: Get involved with AiLoom
description: Try AiLoom with your support team, contribute an improvement, or help maintain the project.
---

AiLoom is a self-hosted support platform in public beta. We want business owners, support agents,
first-time contributors, experienced developers, and potential maintainers to help shape it. Bring
your real support workflows and product feedback, or help improve and maintain the code.

## Business owners and support teams

We are looking for SaaS and ecommerce teams who can evaluate AiLoom against real support work.
AiLoom is self-hosted: your team runs the application and database and configures its own model,
email, file-storage, and scanner services. Start with a staging instance or test contacts while you
assess the workflow and data policies.

Try setting up knowledge-backed answers, the shared inbox, human handoff, and a low-risk configured
task. Feedback that helps most includes:

- Where setup or connecting your knowledge gets confusing.
- Which support workflow or integration you cannot complete yet.
- Whether agents can understand why an answer was given and when a task needs approval.
- How handoff, assignment, and saved replies fit into an agent's day.
- The measures you use to judge value, such as response time, verified self-service resolution,
  escalation rate, or confirmed task completion.

To discuss a pilot, open a topic in
[GitHub Discussions](https://github.com/li4nee/Ailoom/discussions) with your team type, current
support setup, and what you would like to evaluate. Keep customer names, conversations, and
credentials out of public posts. Start with [Getting Started](/getting-started/) and review
[Data handling](/data-handling/) and [Security](/security/) before connecting services.

## Agents and people testing the widget

Agents and support leads can help by trying the inbox, routing, handoff, internal notes, saved
replies, agent attachments, and AI drafts. Tell us which steps are hard to find, confusing, or
slower than your current workflow. If your team invites visitors to test a widget, collect their
feedback through your own support process; AiLoom does not send visitor conversations or product
telemetry to the project.

Share product feedback in [GitHub Discussions](https://github.com/li4nee/Ailoom/discussions). If
you can reproduce a defect, search the [open issues](https://github.com/li4nee/Ailoom/issues) first
and open or comment on the relevant issue without including private customer data.

## Your first contribution

If this is your first open-source contribution, start with the live list of
[open issues labeled `good first issue`](https://github.com/li4nee/Ailoom/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22).
The label is useful for finding a narrow task; still read the issue and check that nobody is already
working on it.

Some current examples are:

- Add safe search to the saved-reply manager, with reordering disabled while results are filtered
  ([#120](https://github.com/li4nee/Ailoom/issues/120)).
- Add a default widget locale to the install screen ([#121](https://github.com/li4nee/Ailoom/issues/121)).
- Improve the contributor guidance for widget locales ([#109](https://github.com/li4nee/Ailoom/issues/109)).
- Add focused admin tests for the widget snippet and visitor block controls
  ([#116](https://github.com/li4nee/Ailoom/issues/116), [#117](https://github.com/li4nee/Ailoom/issues/117)).
- Review one widget translation or test a locale on mobile
  ([#104](https://github.com/li4nee/Ailoom/issues/104)–[#108](https://github.com/li4nee/Ailoom/issues/108), [#118](https://github.com/li4nee/Ailoom/issues/118)).

Before starting, leave a short comment on the issue describing your approach. If the task is no
longer available, choose another open issue or ask in [GitHub Discussions](https://github.com/li4nee/Ailoom/discussions).

## Experienced developers

If you have experience with backend systems, identity, integrations, browser automation, security,
or production operations, these open tasks need deeper ownership:

- Add opt-in live CRM sandbox checks and cover OAuth token refresh for each provider
  ([#61](https://github.com/li4nee/Ailoom/issues/61), [#62](https://github.com/li4nee/Ailoom/issues/62)).
- Complete Freshdesk OAuth setup and Zendesk handoff-ticket creation
  ([#60](https://github.com/li4nee/Ailoom/issues/60), [#63](https://github.com/li4nee/Ailoom/issues/63)).
- Add bounded OCR for scanned PDFs and cleanup for expired uploads
  ([#67](https://github.com/li4nee/Ailoom/issues/67), [#119](https://github.com/li4nee/Ailoom/issues/119)).
- Improve widget accessibility coverage and browser-stack isolation
  ([#65](https://github.com/li4nee/Ailoom/issues/65), [#66](https://github.com/li4nee/Ailoom/issues/66)).
- Complete test coverage for session revocation ([#115](https://github.com/li4nee/Ailoom/issues/115)).

AiLoom also needs a full signed SAML assertion browser test. The
[release security review](https://github.com/li4nee/Ailoom/blob/main/docs/security-review-v0.2.0.md)
describes the current gap. Broader future directions include multi-channel support and a larger
catalog of guarded tools; see [Product status and roadmap](/product-status/) before proposing a new
provider or tool.

## Interested in maintaining an area?

We are looking for regular contributors who can help review work and potential maintainers willing
to take responsibility for an area over time. Useful areas include:

- API modules, tenant isolation, and the action/procedure runtime.
- OIDC, SAML, SCIM, CRM authentication, and integration reliability.
- Admin and widget usability, accessibility, and browser tests.
- Self-hosting, database upgrades, release checks, and security review.
- Documentation and contributor support.

You do not need to take on the whole project. A good way to start is to complete one issue, review a
related pull request, and then discuss an area you would like to help maintain. If you are
interested, open a topic in [GitHub Discussions](https://github.com/li4nee/Ailoom/discussions) with
the area you know, the kind of work you can take on, and your approximate availability. Please do
not include private credentials or customer data.

## How to contribute

1. Read the repository's [contribution guide](https://github.com/li4nee/Ailoom/blob/main/CONTRIBUTING.md)
   and [Code of Conduct](https://github.com/li4nee/Ailoom/blob/main/CODE_OF_CONDUCT.md).
2. For feature work, comment on the issue first and agree on the acceptance criteria. For a small
   typo or obvious documentation correction, you can open a pull request directly.
3. Keep changes focused. Add or update the tests that prove behavior, update the relevant public
   guide, and add an ADR when changing an architectural decision.
4. Use a Conventional Commit title and sign off commits with `git commit -s` for the Developer
   Certificate of Origin.
5. Open a pull request with the issue link, implementation summary, and verification results.
6. For a docs-only change without database or API setup, see the [docs-only first-PR walkthrough](https://github.com/li4nee/Ailoom/blob/main/CONTRIBUTING.md#docs-only-first-pr-walkthrough).

### Widget locale contributions

Widget locale JSON files live in `packages/widget/src/main/i18n/`. English (`en.json`) is the
source of truth; the shipped locales are `en`, `de`, `es`, `fr`, `hi`, and `pt`. When adding a
locale, copy the English file, translate every message, add its code to `AVAILABLE_LOCALES` in
`index.ts`, and import the JSON file and add it to the `files` map in `i18n.spec.ts`. The test
checks that the registry matches the test's imported files and that each locale has the same keys
and interpolation placeholders as English.

Keep message keys unchanged and preserve placeholders exactly, including their braces (for
example, `{score}`). Write concise labels and button text that fit the widget's compact layout.
The configured widget locale is tried before browser language preferences; exact language tags
and their base language are matched, then English is used. English is bundled, other locales are
loaded from the versioned widget assets, and a missing or invalid locale file falls back to English.

Run the focused check from the repository root:

```sh
pnpm --filter @app/widget test src/main/i18n/i18n.spec.ts
```

For a new security concern, follow the private process in
[SECURITY.md](https://github.com/li4nee/Ailoom/blob/main/SECURITY.md); do not post exploit details
in a public issue or discussion.

## Explore the code and current work

- [Product status and roadmap](/product-status/) — shipped scope, known limits, and future directions.
- [Architecture](/architecture/) — runtime, data flows, and trust boundaries.
- [Architecture decisions](/architecture-decisions/) — all 15 accepted ADR summaries and full records.
- [Open GitHub issues](https://github.com/li4nee/Ailoom/issues) — live contributor backlog.
- [Repository](https://github.com/li4nee/Ailoom) and [Discussions](https://github.com/li4nee/Ailoom/discussions).
