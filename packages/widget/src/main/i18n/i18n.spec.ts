// SPDX-License-Identifier: MIT
import { afterEach, describe, expect, it, vi } from 'vitest';

import de from './de.json';
import en from './en.json';
import es from './es.json';
import fr from './fr.json';
import hi from './hi.json';
import { availableLocales, DEFAULT_LOCALE, loadLocale, pickLocale, t } from './index';
import pt from './pt.json';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('pickLocale', () => {
  it('prefers an exact data-locale match', () => {
    expect(pickLocale('de', ['fr-FR'], ['en', 'de'])).toBe('de');
  });

  it('falls back to the base language of a browser locale', () => {
    expect(pickLocale(null, ['de-AT'], ['en', 'de'])).toBe('de');
  });

  it('matches a regional tag to a shipped base language', () => {
    expect(pickLocale('es-MX', ['fr-FR'], availableLocales())).toBe('es');
  });

  it('falls back to English for an unknown language', () => {
    expect(pickLocale('ja', ['ja-JP'], ['en', 'de'])).toBe(DEFAULT_LOCALE);
  });
});

describe('loadLocale and t', () => {
  it('ships a complete message file for every supported locale', () => {
    const files = { en, es, fr, de, pt, hi };
    const englishKeys = Object.keys(en).sort();
    const variables = (message: string) =>
      [...message.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

    expect(availableLocales()).toEqual(Object.keys(files));
    for (const messages of Object.values(files)) {
      expect(Object.keys(messages).sort()).toEqual(englishKeys);
      for (const key of englishKeys) {
        expect(variables(messages[key as keyof typeof en])).toEqual(
          variables(en[key as keyof typeof en]),
        );
      }
    }
  });

  it('merges a fetched locale over English, so missing keys stay English', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify({ send: 'Senden' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        ),
      ),
    );

    await loadLocale('de', 'https://chat.example.com');

    expect(fetch).toHaveBeenCalledWith('https://chat.example.com/widget/0.1.0/i18n/de.json');
    expect(t('send')).toBe('Senden');
    expect(t('privacy')).toBe('Privacy');
  });

  it('returns the key itself when no locale has it', () => {
    expect(t('doesNotExist')).toBe('doesNotExist');
  });

  it('resets to English when a later locale load fails', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ send: 'Senden' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    fetchMock.mockResolvedValueOnce(new Response('', { status: 404 }));

    await loadLocale('de', 'https://chat.example.com');
    expect(t('send')).toBe('Senden');

    await loadLocale('pt', 'https://chat.example.com');
    expect(t('send')).toBe('Send');
    expect(t('privacy')).toBe('Privacy');
  });

  it('resets to English when the locale fetch rejects', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ send: 'Senden' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    fetchMock.mockRejectedValueOnce(new TypeError('network down'));

    await loadLocale('de', 'https://chat.example.com');
    expect(t('send')).toBe('Senden');

    await loadLocale('fr', 'https://chat.example.com');
    expect(t('send')).toBe('Send');
  });

  it('resets to English when the fetched file is not a string dictionary', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify({ send: 42, privacy: 'Privacy' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        ),
      ),
    );

    await loadLocale('de', 'https://chat.example.com');

    expect(t('send')).toBe('Send');
  });
});
