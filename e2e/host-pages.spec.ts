// SPDX-License-Identifier: AGPL-3.0-only
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, assert, test } from 'vitest';

import {
  PLATFORM_ORIGIN_PLACEHOLDER,
  platformOrigin,
  renderHostPage,
  writeHostPages,
} from './host-pages';
import { resolveStackSettings } from './stack-settings';

const templates = fileURLToPath(new URL('host-pages', import.meta.url));
const template = (name: string) => readFileSync(join(templates, name), 'utf8');
const SECOND_STACK = 'http://localhost:28082';

const temporaryDirectories: string[] = [];
afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('the loader takes the widget script from a custom base URL', () => {
  const script = renderHostPage(template('boot.js'), SECOND_STACK);

  assert.include(script, "script.src = 'http://localhost:28082/widget.js';");
  assert.notInclude(script, PLATFORM_ORIGIN_PLACEHOLDER);
  assert.notInclude(script, '18080');
  assert.notInclude(script, '18082');
});

test('the strict-CSP page allows the custom base URL and no other platform origin', () => {
  const page = renderHostPage(template('strict-csp.html'), SECOND_STACK);

  assert.include(page, `content="script-src 'self' http://localhost:28082; style-src 'self';`);
  assert.notInclude(page, PLATFORM_ORIGIN_PLACEHOLDER);
  assert.notInclude(page, '18080');
  assert.notInclude(page, '18082');
});

test('the default base URL gives the origin the default stack serves', () => {
  const { baseUrl } = resolveStackSettings({});

  assert.include(
    renderHostPage(template('boot.js'), baseUrl),
    "script.src = 'http://localhost:18082/widget.js';",
  );
  assert.include(
    renderHostPage(template('strict-csp.html'), baseUrl),
    "script-src 'self' http://localhost:18082;",
  );
});

test('uses only the origin of a base URL with a path or a default port', () => {
  assert.equal(platformOrigin('http://localhost:28082/app/'), 'http://localhost:28082');
  assert.equal(platformOrigin('https://e2e.localhost:443'), 'https://e2e.localhost');
});

test('writes every host page for the run and leaves no placeholder behind', () => {
  const target = join(temporaryDirectory(), 'ailoom-e2e-second');

  writeHostPages(templates, target, SECOND_STACK);

  assert.deepEqual(readdirSync(target).sort(), readdirSync(templates).sort());
  for (const name of readdirSync(target)) {
    assert.notInclude(readFileSync(join(target, name), 'utf8'), PLATFORM_ORIGIN_PLACEHOLDER);
  }
  assert.include(readFileSync(join(target, 'boot.js'), 'utf8'), 'http://localhost:28082/widget.js');
});

test('rendering again replaces what an earlier run with other settings left', () => {
  const target = join(temporaryDirectory(), 'ailoom-e2e');
  writeHostPages(templates, target, SECOND_STACK);
  writeFileSync(join(target, 'stale.html'), 'left over');

  writeHostPages(templates, target, 'http://localhost:18082');

  assert.deepEqual(readdirSync(target).sort(), readdirSync(templates).sort());
  assert.include(readFileSync(join(target, 'boot.js'), 'utf8'), 'http://localhost:18082/widget.js');
});

function temporaryDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'ailoom-host-pages-'));
  temporaryDirectories.push(directory);
  return directory;
}
