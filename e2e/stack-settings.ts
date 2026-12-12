// SPDX-License-Identifier: AGPL-3.0-only

/** Everything a browser E2E run publishes on the machine, plus the URLs derived from it. */
export interface StackSettings {
  /** Compose project name; setup and teardown only ever touch this project. */
  project: string;
  baseUrl: string;
  httpPort: string;
  httpsPort: string;
  hostPort: string;
  mailpitPort: string;
  /** The widget host pages, on a name that is not the platform's own. */
  hostUrl: string;
  /** The same host pages on the loopback address, for origins that are not allow-listed. */
  hostLoopbackUrl: string;
  mailpitUrl: string;
  /** Where this run's rendered host pages go, relative to the repository root. */
  hostPagesDirectory: string;
}

type Environment = Readonly<Record<string, string | undefined>>;

const DEFAULT_PROJECT = 'ailoom-e2e';
// Keep E2E beside the CRM smoke stack, which occupies port 18080.
const DEFAULT_BASE_URL = 'http://localhost:18082';
const DEFAULT_HTTPS_PORT = '18445';
const DEFAULT_HOST_PORT = '8090';
const DEFAULT_MAILPIT_PORT = '18025';

/** Compose's own rule for project names. */
const PROJECT_NAME = /^[a-z0-9][a-z0-9_-]*$/;

/**
 * Reads the `AILOOM_E2E_*` overrides. Unset or empty variables keep the defaults CI uses.
 * Throws on a value Compose would reject or that would make two published ports collide,
 * so a typo fails before any container starts.
 */
export function resolveStackSettings(env: Environment): StackSettings {
  const project = read(env, 'AILOOM_E2E_PROJECT') ?? DEFAULT_PROJECT;
  if (!PROJECT_NAME.test(project)) {
    throw new Error(
      `AILOOM_E2E_PROJECT must start with a lowercase letter or digit and contain only lowercase letters, digits, "-" and "_"; got "${project}"`,
    );
  }

  const baseUrl = read(env, 'AILOOM_E2E_BASE_URL') ?? DEFAULT_BASE_URL;
  const parsedBaseUrl = parseBaseUrl(baseUrl);
  const httpPort =
    parsedBaseUrl.port === ''
      ? parsedBaseUrl.protocol === 'https:'
        ? '443'
        : '80'
      : validPort('AILOOM_E2E_BASE_URL', parsedBaseUrl.port, baseUrl);
  const httpsPort = port(env, 'AILOOM_E2E_HTTPS_PORT', DEFAULT_HTTPS_PORT);
  const hostPort = port(env, 'AILOOM_E2E_HOST_PORT', DEFAULT_HOST_PORT);
  const mailpitPort = port(env, 'AILOOM_E2E_MAILPIT_PORT', DEFAULT_MAILPIT_PORT);

  const published = [
    ['AILOOM_E2E_BASE_URL', httpPort],
    ['AILOOM_E2E_HTTPS_PORT', httpsPort],
    ['AILOOM_E2E_HOST_PORT', hostPort],
    ['AILOOM_E2E_MAILPIT_PORT', mailpitPort],
  ] as const;
  for (const [index, [name, value]] of published.entries()) {
    const earlier = published.slice(0, index).find(([, other]) => other === value);
    if (earlier !== undefined) {
      throw new Error(`${earlier[0]} and ${name} both use port ${value}`);
    }
  }

  return {
    project,
    baseUrl,
    httpPort,
    httpsPort,
    hostPort,
    mailpitPort,
    hostUrl: `http://shop.localhost:${hostPort}`,
    hostLoopbackUrl: `http://127.0.0.1:${hostPort}`,
    mailpitUrl: `http://127.0.0.1:${mailpitPort}`,
    hostPagesDirectory: `e2e/.host-pages/${project}`,
  };
}

/** The `docker` arguments for one Compose command against the selected project only. */
export function composeArguments(settings: StackSettings, args: readonly string[]): string[] {
  return [
    'compose',
    '-p',
    settings.project,
    '-f',
    'deploy/docker-compose.yml',
    '-f',
    'deploy/docker-compose.e2e.yml',
    '--env-file',
    '.env.e2e',
    ...args,
  ];
}

/**
 * The variables the Compose files interpolate for the published ports, the public URL and the
 * rendered host pages. `root` is the repository root, so the bind mount gets an absolute path.
 */
export function composeEnvironment(settings: StackSettings, root: string): Record<string, string> {
  return {
    HTTP_PORT: settings.httpPort,
    HTTPS_PORT: settings.httpsPort,
    PUBLIC_URL: settings.baseUrl,
    AILOOM_E2E_HOST_PORT: settings.hostPort,
    AILOOM_E2E_MAILPIT_PORT: settings.mailpitPort,
    AILOOM_E2E_HOST_PAGES_DIR: `${root.replace(/[\\/]+$/, '')}/${settings.hostPagesDirectory}`,
  };
}

function read(env: Environment, name: string): string | undefined {
  const value = env[name]?.trim();
  return value === undefined || value === '' ? undefined : value;
}

function port(env: Environment, name: string, fallback: string): string {
  const value = read(env, name) ?? fallback;
  return validPort(name, value, value);
}

/** `shown` is what the error quotes: the whole base URL when the port came from it. */
function validPort(name: string, value: string, shown: string): string {
  const parsed = Number(value);
  if (!/^\d+$/.test(value) || parsed < 1 || parsed > 65_535) {
    const subject = shown === value ? name : `The port in ${name}`;
    throw new Error(`${subject} must be a port between 1 and 65535; got "${shown}"`);
  }
  return String(parsed);
}

function parseBaseUrl(value: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`AILOOM_E2E_BASE_URL must be an absolute URL; got "${value}"`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`AILOOM_E2E_BASE_URL must be an http or https URL; got "${value}"`);
  }
  return parsed;
}
