// SPDX-License-Identifier: AGPL-3.0-only
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { strings } from '@/strings';
import { mockApi } from '@/test/fetch';
import { renderWithQuery } from '@/test/render';

import { MfaSettings } from './components/mfa-settings';

describe('MfaSettings', () => {
  it('allows disabling MFA with either the authenticator or a recovery code', async () => {
    mockApi({ 'GET /api/v1/auth/mfa': [200, { enabled: true }] });
    renderWithQuery(<MfaSettings />);

    expect(await screen.findByLabelText(strings.auth.authenticatorCode)).toHaveAttribute(
      'inputmode',
      'numeric',
    );
    await userEvent.click(screen.getByRole('button', { name: strings.auth.useRecoveryCode }));

    expect(screen.getByLabelText(strings.auth.recoveryCode)).toHaveAttribute('inputmode', 'text');
    expect(screen.getByRole('button', { name: strings.auth.useAuthenticator })).toBeInTheDocument();
  });

  describe('copying recovery codes', () => {
    // Synthetic codes: the enable response requires exactly ten.
    const CODES = Array.from(
      { length: 10 },
      (_, index) => `test-code-${String(index).padStart(2, '0')}`,
    );

    function setClipboard(clipboard: { writeText: (text: string) => Promise<void> } | undefined) {
      Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
    }

    afterEach(() => {
      setClipboard(undefined);
    });

    async function showRecoveryCodes(): Promise<void> {
      mockApi({
        'GET /api/v1/auth/mfa': [200, { enabled: false }],
        'POST /api/v1/auth/mfa/setup': [
          200,
          {
            secret: 'TESTSECRET',
            otpauthUri: 'otpauth://totp/test',
            expiresAt: '2030-01-01T00:00:00.000Z',
          },
        ],
        'POST /api/v1/auth/mfa/enable': [200, { recoveryCodes: CODES }],
      });
      renderWithQuery(<MfaSettings />);
      await userEvent.type(
        await screen.findByLabelText(strings.account.currentPassword),
        'synthetic-password',
      );
      await userEvent.click(screen.getByRole('button', { name: strings.account.mfaStart }));
      await userEvent.type(await screen.findByLabelText(strings.auth.authenticatorCode), '123456');
      await userEvent.click(screen.getByRole('button', { name: strings.account.mfaVerify }));
      expect(await screen.findByText(strings.account.mfaRecoveryTitle)).toBeInTheDocument();
    }

    // fireEvent, not userEvent: userEvent installs its own clipboard on every interaction.
    function clickCopy(): void {
      fireEvent.click(screen.getByRole('button', { name: strings.account.mfaCopy }));
    }

    it('writes every code, one per line, and announces success', async () => {
      await showRecoveryCodes();
      const writeText = vi.fn(() => Promise.resolve());
      setClipboard({ writeText });
      clickCopy();

      expect(await screen.findByRole('status')).toHaveTextContent(strings.account.mfaCopied);
      expect(writeText).toHaveBeenCalledWith(CODES.join('\n'));
    });

    it('asks for a manual copy when the browser refuses, and clears it on a successful retry', async () => {
      await showRecoveryCodes();
      const writeText = vi.fn((): Promise<void> =>
        Promise.reject(new DOMException('Denied', 'NotAllowedError')),
      );
      setClipboard({ writeText });
      clickCopy();

      expect(await screen.findByRole('status')).toHaveTextContent(strings.account.mfaCopyFailed);
      expect(screen.getByRole('status')).not.toHaveTextContent(CODES[0] ?? '');
      for (const code of CODES) expect(screen.getByText(code)).toBeInTheDocument();

      writeText.mockImplementation(() => Promise.resolve());
      clickCopy();
      expect(await screen.findByText(strings.account.mfaCopied)).toBeInTheDocument();
      expect(screen.queryByText(strings.account.mfaCopyFailed)).not.toBeInTheDocument();
    });

    it('asks for a manual copy when the Clipboard API is missing', async () => {
      await showRecoveryCodes();
      setClipboard(undefined);
      clickCopy();

      expect(await screen.findByRole('status')).toHaveTextContent(strings.account.mfaCopyFailed);
      for (const code of CODES) expect(screen.getByText(code)).toBeInTheDocument();
    });
  });
});
