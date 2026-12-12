// SPDX-License-Identifier: AGPL-3.0-only
/* global window, document */
// The host pages are static, so the bot's public key arrives in `?key=`. Keeping the loader in
// this file (rather than an inline script) lets the strict-CSP page allow only `'self'` and the
// platform origin.
const key = new URLSearchParams(window.location.search).get('key');
if (key !== null && key !== '') {
  const params = new URLSearchParams(window.location.search);
  const script = document.createElement('script');
  // Filled in for each run by e2e/host-pages.ts with the application origin under test.
  script.src = '__AILOOM_PLATFORM_ORIGIN__/widget.js';
  script.async = true;
  script.dataset['key'] = key;
  const locale = params.get('locale');
  if (locale !== null) script.dataset['locale'] = locale;
  document.head.append(script);
}
