// SPDX-License-Identifier: AGPL-3.0-only
import { assert, test } from 'vitest';

import { composeArguments, composeEnvironment, resolveStackSettings } from './stack-settings';

test('keeps the ports and project name CI uses when nothing is overridden', () => {
  const settings = resolveStackSettings({});

  assert.equal(settings.project, 'ailoom-e2e');
  assert.equal(settings.baseUrl, 'http://localhost:18082');
  assert.equal(settings.hostUrl, 'http://shop.localhost:8090');
  assert.equal(settings.hostLoopbackUrl, 'http://127.0.0.1:8090');
  assert.equal(settings.mailpitUrl, 'http://127.0.0.1:18025');
  assert.deepEqual(composeEnvironment(settings, '/repo/'), {
    HTTP_PORT: '18082',
    HTTPS_PORT: '18445',
    PUBLIC_URL: 'http://localhost:18082',
    AILOOM_E2E_HOST_PORT: '8090',
    AILOOM_E2E_MAILPIT_PORT: '18025',
    AILOOM_E2E_HOST_PAGES_DIR: '/repo/e2e/.host-pages/ailoom-e2e',
  });
});

test('treats empty variables as unset', () => {
  const settings = resolveStackSettings({
    AILOOM_E2E_PROJECT: '',
    AILOOM_E2E_HOST_PORT: ' ',
    AILOOM_E2E_MAILPIT_PORT: '',
  });

  assert.deepEqual(settings, resolveStackSettings({}));
});

test('derives the test URLs and Compose variables from the overrides', () => {
  const settings = resolveStackSettings({
    AILOOM_E2E_PROJECT: 'ailoom-e2e-second',
    AILOOM_E2E_BASE_URL: 'http://localhost:28082',
    AILOOM_E2E_HTTPS_PORT: '28445',
    AILOOM_E2E_HOST_PORT: '28090',
    AILOOM_E2E_MAILPIT_PORT: '28025',
  });

  assert.equal(settings.hostUrl, 'http://shop.localhost:28090');
  assert.equal(settings.hostLoopbackUrl, 'http://127.0.0.1:28090');
  assert.equal(settings.mailpitUrl, 'http://127.0.0.1:28025');
  assert.deepEqual(composeEnvironment(settings, '/repo/'), {
    HTTP_PORT: '28082',
    HTTPS_PORT: '28445',
    PUBLIC_URL: 'http://localhost:28082',
    AILOOM_E2E_HOST_PORT: '28090',
    AILOOM_E2E_MAILPIT_PORT: '28025',
    AILOOM_E2E_HOST_PAGES_DIR: '/repo/e2e/.host-pages/ailoom-e2e-second',
  });
});

test('two runs with different settings share no project name and no published port', () => {
  const first = resolveStackSettings({});
  const second = resolveStackSettings({
    AILOOM_E2E_PROJECT: 'ailoom-e2e-second',
    AILOOM_E2E_BASE_URL: 'http://localhost:28082',
    AILOOM_E2E_HTTPS_PORT: '28445',
    AILOOM_E2E_HOST_PORT: '28090',
    AILOOM_E2E_MAILPIT_PORT: '28025',
  });
  const ports = (settings: typeof first) => [
    settings.httpPort,
    settings.httpsPort,
    settings.hostPort,
    settings.mailpitPort,
  ];

  assert.notEqual(first.project, second.project);
  assert.notEqual(first.hostPagesDirectory, second.hostPagesDirectory);
  assert.deepEqual(
    ports(first).filter((port) => ports(second).includes(port)),
    [],
  );
});

test('scopes every Compose command to the selected project', () => {
  const settings = resolveStackSettings({ AILOOM_E2E_PROJECT: 'ailoom-e2e-second' });

  assert.deepEqual(composeArguments(settings, ['down', '-v', '--remove-orphans']), [
    'compose',
    '-p',
    'ailoom-e2e-second',
    '-f',
    'deploy/docker-compose.yml',
    '-f',
    'deploy/docker-compose.e2e.yml',
    '--env-file',
    '.env.e2e',
    'down',
    '-v',
    '--remove-orphans',
  ]);
});

test('uses the scheme default when the base URL names no port', () => {
  assert.equal(resolveStackSettings({ AILOOM_E2E_BASE_URL: 'http://localhost' }).httpPort, '80');
  assert.equal(
    resolveStackSettings({ AILOOM_E2E_BASE_URL: 'https://e2e.localhost' }).httpPort,
    '443',
  );
});

test('rejects a port that is not a number in range', () => {
  for (const value of ['0', '65536', '80a', '-1', '8090:80']) {
    assert.throws(
      () => resolveStackSettings({ AILOOM_E2E_HOST_PORT: value }),
      /AILOOM_E2E_HOST_PORT must be a port/,
    );
  }
});

test('rejects port 0 in the base URL', () => {
  assert.throws(
    () => resolveStackSettings({ AILOOM_E2E_BASE_URL: 'http://localhost:0' }),
    /The port in AILOOM_E2E_BASE_URL must be a port between 1 and 65535; got "http:\/\/localhost:0"/,
  );
  assert.throws(
    () => resolveStackSettings({ AILOOM_E2E_BASE_URL: 'https://e2e.localhost:0' }),
    /The port in AILOOM_E2E_BASE_URL must be a port/,
  );
});

test('rejects a project name Compose would refuse', () => {
  for (const value of ['Ailoom', '-e2e', 'ailoom e2e', 'ailoom/e2e']) {
    assert.throws(
      () => resolveStackSettings({ AILOOM_E2E_PROJECT: value }),
      /AILOOM_E2E_PROJECT must start with/,
    );
  }
});

test('rejects two published ports with the same number', () => {
  assert.throws(
    () => resolveStackSettings({ AILOOM_E2E_MAILPIT_PORT: '8090' }),
    /AILOOM_E2E_HOST_PORT and AILOOM_E2E_MAILPIT_PORT both use port 8090/,
  );
  assert.throws(
    () => resolveStackSettings({ AILOOM_E2E_HOST_PORT: '18082' }),
    /AILOOM_E2E_BASE_URL and AILOOM_E2E_HOST_PORT both use port 18082/,
  );
});

test('rejects a base URL that is not http or https', () => {
  assert.throws(
    () => resolveStackSettings({ AILOOM_E2E_BASE_URL: 'localhost:18082' }),
    /AILOOM_E2E_BASE_URL must be an http or https URL/,
  );
  assert.throws(
    () => resolveStackSettings({ AILOOM_E2E_BASE_URL: 'not a url' }),
    /AILOOM_E2E_BASE_URL must be an absolute URL/,
  );
});
