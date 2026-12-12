// SPDX-License-Identifier: AGPL-3.0-only
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The files in `host-pages/` are templates: wherever they need the platform's origin (the
 * widget script URL, the strict page's Content-Security-Policy) they carry this placeholder.
 */
export const PLATFORM_ORIGIN_PLACEHOLDER = '__AILOOM_PLATFORM_ORIGIN__';

/** The origin the host pages load `widget.js` from: the application under test. */
export function platformOrigin(baseUrl: string): string {
  return new URL(baseUrl).origin;
}

/** One host page with the configured platform origin filled in. */
export function renderHostPage(template: string, baseUrl: string): string {
  return template.replaceAll(PLATFORM_ORIGIN_PLACEHOLDER, platformOrigin(baseUrl));
}

/**
 * Writes the host pages for one run into `targetDirectory`, which the `host` service serves.
 * Each Compose project gets its own directory, so two runs never share rendered pages.
 */
export function writeHostPages(
  templateDirectory: string,
  targetDirectory: string,
  baseUrl: string,
): void {
  rmSync(targetDirectory, { recursive: true, force: true });
  mkdirSync(targetDirectory, { recursive: true });
  for (const name of readdirSync(templateDirectory)) {
    const template = readFileSync(join(templateDirectory, name), 'utf8');
    writeFileSync(join(targetDirectory, name), renderHostPage(template, baseUrl));
  }
}
