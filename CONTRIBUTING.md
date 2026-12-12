# Contributing to ailoom

Thanks for helping. This guide covers setup, the workflow, and what makes a pull request mergeable. By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Prerequisites

- Node.js 24 (`.nvmrc` pins it)
- pnpm 12, installed through Corepack (`corepack enable`; the exact version is pinned in `package.json`)
- Docker, for the local database and the integration tests

## Setup

```bash
git clone https://github.com/li4nee/ailoom.git && cd ailoom
corepack enable && pnpm install
cp .env.example .env
pnpm secrets:generate             # paste the printed values into .env
# add the two local values below to .env here, before migrating
docker compose -f deploy/docker-compose.dev.yml up -d --wait
pnpm db:migrate && pnpm dev       # api on :3000 + admin dev server
pnpm --filter @app/api dev:worker  # background jobs, in a second terminal
```

### Fill in `.env` before the migration

`.env.example` leaves the uncommented values empty, and an empty value counts as unset, so the API
refuses to start and lists the problems. Add these two lines to `.env` before `pnpm db:migrate`:

```dotenv
PUBLIC_URL=http://localhost:3000
DATABASE_URL=postgres://app:app@localhost:55432/app
```

- Both values come from `deploy/docker-compose.dev.yml`. That stack publishes Postgres on host port
  55432, not 5432, so it does not clash with a Postgres already installed on your machine, and it
  creates the user, password and database `app`. Every port is bound to `127.0.0.1` only. These
  credentials are for local development; never reuse them elsewhere.
- `pnpm secrets:generate` prints `AUTH_SECRET`, `WIDGET_SECRET`, `CHALLENGE_SECRET` and
  `ENCRYPTION_KEYS`. Paste each printed value into the empty line with the same name.
- `up -d --wait` returns when the Postgres and Mailpit healthchecks pass, so the migration finds a
  ready database instead of failing after it starts.
- Mailpit is optional: its web UI is at `http://localhost:8025` and SMTP listens on
  `localhost:1025`, which `EMAIL_TRANSPORT=smtp` with `SMTP_HOST=localhost` and `SMTP_PORT=1025`
  uses. You only need it when you want to read outgoing mail.

Where each service listens locally: API on `http://localhost:3000` (the `PUBLIC_URL` above), admin
dev server on `http://localhost:5173` (Vite's default port), the worker in its own terminal, and
Mailpit on `http://localhost:8025`.

The repository is organized as a pnpm workspace. The commands below describe the current public
development setup; run them from the repository root. For the longer guides, see the
[README](README.md) and `apps/docs/src/content/docs/getting-started.md` for setup, and
`apps/docs/src/content/docs/configuration.md` for every variable.

## Repository tour

| Path                     | What it is                                    | License           |
| ------------------------ | --------------------------------------------- | ----------------- |
| `apps/api`               | NestJS API server and background worker       | AGPL-3.0-only     |
| `apps/admin`             | Admin single-page app                         | AGPL-3.0-only     |
| `apps/docs`              | Documentation site                            | content CC-BY-4.0 |
| `packages/widget`        | Embeddable chat widget                        | MIT               |
| `packages/shared`        | Zod schemas, API and event types, error codes | MIT               |
| `packages/eslint-config` | Shared ESLint config and custom rules         | MIT               |
| `packages/tsconfig`      | Shared TypeScript configs                     | MIT               |
| `docs/`                  | Specification, architecture, and ADRs         | AGPL-3.0-only     |

See [LICENSING.md](LICENSING.md) for why the licenses differ. MIT packages must never import from `apps/*`.

## Commits and sign-off

- Use [Conventional Commits](https://www.conventionalcommits.org): `feat(widget): offer handoff on intent phrases`. The scope is a package or module name.
- Sign every commit with `git commit -s`. This adds a `Signed-off-by` line and certifies the [Developer Certificate of Origin](https://developercertificate.org). There is no CLA.
- Branch names are `type/short-description`, for example `feat/widget-handoff-offer`. Work happens on short-lived branches off `main`, and pull requests are squash-merged. The pull request title must be a valid Conventional Commit.

## Running tests

| Command                                       | Runs                                                 |
| --------------------------------------------- | ---------------------------------------------------- |
| `pnpm --filter @app/api test:unit <path>`     | `*.spec.ts` (no database)                            |
| `pnpm --filter @app/api test:int <path>`      | `*.int.spec.ts` (Testcontainers Postgres)            |
| `pnpm --filter @app/api test:e2e <path>`      | `test/e2e/**/*.e2e.spec.ts` (Nest app and Postgres)  |
| `pnpm --filter @app/admin test <path>`        | admin unit and component tests                       |
| `pnpm --filter @app/widget test <path>`       | widget unit tests                                    |
| `pnpm --filter @app/eslint-config test`       | custom lint rule tests                               |
| `pnpm e2e`                                    | Playwright against the production-like compose stack |
| `pnpm --filter @app/e2e test:stack`           | E2E port and project settings (no Docker)            |
| `pnpm lint` · `pnpm typecheck` · `pnpm build` | whole repository via Turborepo                       |

Integration tests use a real Postgres through Testcontainers, so Docker must be running. Tests never touch the real network.

### Browser E2E ports

`pnpm e2e` starts its own Compose project and publishes four ports on your machine. If one of them is taken, or you want a second run beside the first, override them with environment variables. Give each run its own project name and its own ports, otherwise the second run's setup removes the first run's containers.

| Variable                  | Default                  | What it sets                                  |
| ------------------------- | ------------------------ | --------------------------------------------- |
| `AILOOM_E2E_PROJECT`      | `ailoom-e2e`             | Compose project name used by setup, teardown  |
| `AILOOM_E2E_BASE_URL`     | `http://localhost:18082` | Application URL; its port is the HTTP port    |
| `AILOOM_E2E_HTTPS_PORT`   | `18445`                  | HTTPS port                                    |
| `AILOOM_E2E_HOST_PORT`    | `8090`                   | Widget host pages (`http://shop.localhost:…`) |
| `AILOOM_E2E_MAILPIT_PORT` | `18025`                  | Mailpit API on `127.0.0.1`                    |

```sh
AILOOM_E2E_PROJECT=ailoom-e2e-second AILOOM_E2E_BASE_URL=http://localhost:28082 \
  AILOOM_E2E_HTTPS_PORT=28445 AILOOM_E2E_HOST_PORT=28090 AILOOM_E2E_MAILPIT_PORT=28025 pnpm e2e
```

The widget host pages in `e2e/host-pages` are templates. The E2E setup renders them for each run into `e2e/.host-pages/<project>/` (ignored by git), so the pages load `widget.js` from `AILOOM_E2E_BASE_URL` and the strict-CSP page allows exactly that origin.

A port out of range, an invalid project name, or two variables naming the same port stop the run before any container starts. With `E2E_REUSE_STACK=1`, use the same values the running stack was started with.

## Common changes

- **Add a migration:** generate it with `pnpm db:generate <Name>`, review the SQL, and keep one concern per migration. Migrations are forward-only in production. See [architecture §7.5](docs/architecture.md#75-database-and-migrations).
- **Add a provider:** provider code lives only under `apps/api/src/providers/`. See [architecture §4.8](docs/architecture.md#48-provider-layer).
- **Add an ADR:** copy `docs/adr/000-template.md` to the next number and propose it in a pull request. See [architecture §8.3](docs/architecture.md#83-decisions).

## What makes a pull request mergeable

- CI is green: lint, types, tests, build, license checks, and REUSE.
- New behavior has tests at the lowest layer that can prove it. A bug fix has a regression test.
- User-facing changes update the docs. Configuration changes update `.env.example`.
- An architectural change adds or updates an ADR.
- No secrets, personal data, or message content in logs.
- Commits follow Conventional Commits and are signed off.
- Each new runtime dependency is justified in the pull request description: what it is, why it is needed, its license, and its size.

The full coding standards are in [architecture §7](docs/architecture.md#7-coding-standards), and the contribution workflow and release process are in [architecture §8](docs/architecture.md#8-contribution-workflow-releases-governance).

## Reporting problems

Questions go to [Discussions](https://github.com/li4nee/ailoom/discussions), bugs to [issues](https://github.com/li4nee/ailoom/issues), and security problems to [SECURITY.md](SECURITY.md).

## Docs-only first-PR walkthrough

If you are updating documentation, such as a page under `apps/docs/src/content/docs/` or the Get involved guide, you can build and preview the docs without setting up a database, worker, `.env` secrets, or model-provider API keys.

1. **Fork and create a branch:** Fork the repository on GitHub and create a branch from `main`, such as `docs/first-pr-walkthrough`. Do not push directly to the upstream repository.
2. **Edit a docs page:** For example, add a cross-link or a short note to an existing Markdown page under `apps/docs/src/content/docs/`.
3. **Run the docs server and build:** From the repository root, with Node.js and the pinned `pnpm` dependencies installed, run:

   ```bash
   pnpm --filter @app/docs dev
   pnpm --filter @app/docs build
   ```

   The built site uses the `/Ailoom/` base path configured in `apps/docs/astro.config.mjs`.

4. **Run the docs checks:** From the repository root, run:

   ```bash
   pnpm --filter @app/docs build
   pnpm exec prettier --check CONTRIBUTING.md apps/docs/src/content/docs/contributing.md
   ```

   Repository-wide CI requirements still apply. Sign off commits with `git commit -s` and use a Conventional Commit title.

5. **Open a linked PR:** Push your branch to your fork, open a pull request against `main`, and include `Closes #<issue-number>` in its description.
