// SPDX-License-Identifier: AGPL-3.0-only
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { writeHostPages } from './host-pages';
import { composeArguments, composeEnvironment, resolveStackSettings } from './stack-settings';

const root = fileURLToPath(new URL('..', import.meta.url));

// eslint-disable-next-line local/no-process-env -- E2E process settings; see stack-settings.ts
const inheritedEnvironment = process.env;
const settings = resolveStackSettings(inheritedEnvironment);

export const BASE_URL = settings.baseUrl;
export const MAILPIT_URL = settings.mailpitUrl;
/** The widget host pages (`e2e/host-pages`), the origin the test bots allow. */
export const HOST_URL = settings.hostUrl;
/** The same pages on the loopback address: an origin no test bot allows. */
export const HOST_LOOPBACK_URL = settings.hostLoopbackUrl;

/**
 * Renders `e2e/host-pages` for this run, so the pages load the widget from `BASE_URL` and the
 * strict-CSP page allows exactly that origin.
 */
export function renderHostPages(): void {
  writeHostPages(
    fileURLToPath(new URL('host-pages', import.meta.url)),
    fileURLToPath(new URL(`../${settings.hostPagesDirectory}`, import.meta.url)),
    BASE_URL,
  );
}

/** The compose command for the throwaway e2e project; never touches a real stack. */
export function compose(...args: string[]): void {
  execFileSync('docker', composeArguments(settings, args), {
    cwd: root,
    stdio: 'inherit',
    env: { ...inheritedEnvironment, ...composeEnvironment(settings, root) },
  });
}
