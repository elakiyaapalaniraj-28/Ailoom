// SPDX-License-Identifier: AGPL-3.0-only
import { useState, type SyntheticEvent } from 'react';

import { FormAlert } from '@/components/form-alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { errorMessage } from '@/lib/error-message';
import { strings } from '@/strings';

import { useDisableMfa, useEnableMfa, useMfaStatus, useStartMfaSetup } from '../api';

export function MfaSettings() {
  const status = useMfaStatus();
  const start = useStartMfaSetup();
  const enable = useEnableMfa();
  const disable = useDisableMfa();
  const [currentPassword, setCurrentPassword] = useState('');
  const [code, setCode] = useState('');
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [setup, setSetup] = useState<{
    secret: string;
    otpauthUri: string;
    expiresAt: string;
  } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const copyRecoveryCodes = async (codes: readonly string[]): Promise<void> => {
    // Clipboard access is unavailable outside secure contexts and may be refused by the browser.
    // The codes stay on screen either way, so a failure only asks for a manual copy.
    const clipboard = (navigator as { clipboard?: Clipboard }).clipboard;
    setCopyState('idle');
    try {
      if (clipboard === undefined) throw new Error('Clipboard unavailable');
      await clipboard.writeText(codes.join('\n'));
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  const begin = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    start.mutate(
      { currentPassword },
      {
        onSuccess: (value) => {
          setSetup(value);
          setCurrentPassword('');
          setCode('');
        },
      },
    );
  };

  const verify = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    enable.mutate(code, {
      onSuccess: (value) => {
        setRecoveryCodes(value.recoveryCodes);
        setCopyState('idle');
        setSetup(null);
        setCode('');
      },
    });
  };

  const turnOff = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    disable.mutate(
      useRecoveryCode ? { currentPassword, recoveryCode: code } : { currentPassword, code },
      {
        onSuccess: () => {
          window.location.assign('/login');
        },
      },
    );
  };

  return (
    <section className="form-section max-w-2xl space-y-5">
      <div>
        <h2 className="text-lg font-semibold">{strings.account.mfaTitle}</h2>
        <p className="text-sm text-muted-foreground">
          {status.data?.enabled ? strings.account.mfaEnabled : strings.account.mfaDisabled}
        </p>
      </div>

      {recoveryCodes !== null ? (
        <div className="space-y-3 rounded-md border border-warning/40 bg-warning/10 p-4">
          <h3 className="font-medium">{strings.account.mfaRecoveryTitle}</h3>
          <p className="text-sm">{strings.account.mfaRecoveryHint}</p>
          <div className="grid gap-2 font-mono text-sm sm:grid-cols-2">
            {recoveryCodes.map((recoveryCode) => (
              <code key={recoveryCode}>{recoveryCode}</code>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void copyRecoveryCodes(recoveryCodes);
            }}
          >
            {strings.account.mfaCopy}
          </Button>
          {copyState === 'copied' ? (
            <p role="status" className="text-sm">
              {strings.account.mfaCopied}
            </p>
          ) : null}
          {copyState === 'failed' ? (
            <p role="status" className="text-sm text-muted-foreground">
              {strings.account.mfaCopyFailed}
            </p>
          ) : null}
          <Button
            type="button"
            onClick={() => {
              setRecoveryCodes(null);
            }}
          >
            {strings.auth.continue}
          </Button>
        </div>
      ) : null}

      <FormAlert
        message={
          errorMessage(start.error) ?? errorMessage(enable.error) ?? errorMessage(disable.error)
        }
      />

      {status.data?.enabled ? (
        <form className="space-y-4" onSubmit={turnOff}>
          <p className="text-sm text-muted-foreground">{strings.account.mfaDisableHint}</p>
          <Input
            type="password"
            autoComplete="current-password"
            aria-label={strings.account.currentPassword}
            value={currentPassword}
            onChange={(event) => {
              setCurrentPassword(event.target.value);
            }}
            required
          />
          <Input
            autoComplete="one-time-code"
            inputMode={useRecoveryCode ? 'text' : 'numeric'}
            aria-label={
              useRecoveryCode ? strings.auth.recoveryCode : strings.auth.authenticatorCode
            }
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
            }}
            required
          />
          <button
            type="button"
            className="text-sm underline"
            onClick={() => {
              setUseRecoveryCode((previous) => !previous);
              setCode('');
            }}
          >
            {useRecoveryCode ? strings.auth.useAuthenticator : strings.auth.useRecoveryCode}
          </button>
          <Button type="submit" variant="destructive" disabled={disable.isPending}>
            {strings.account.mfaDisable}
          </Button>
        </form>
      ) : setup === null ? (
        <form className="space-y-4" onSubmit={begin}>
          <p className="text-sm text-muted-foreground">{strings.account.mfaStartHint}</p>
          <Input
            type="password"
            autoComplete="current-password"
            aria-label={strings.account.currentPassword}
            value={currentPassword}
            onChange={(event) => {
              setCurrentPassword(event.target.value);
            }}
            required
          />
          <Button type="submit" disabled={start.isPending || status.isLoading}>
            {strings.account.mfaStart}
          </Button>
        </form>
      ) : (
        <form className="space-y-4" onSubmit={verify}>
          <div className="space-y-2">
            <p className="text-sm">{strings.account.mfaSecret}</p>
            <code className="block break-all rounded-md bg-muted p-3">{setup.secret}</code>
            <p className="text-xs text-muted-foreground">{setup.otpauthUri}</p>
            <p className="text-xs text-muted-foreground">
              {new Date(setup.expiresAt).toLocaleTimeString()}
            </p>
          </div>
          <Input
            autoComplete="one-time-code"
            inputMode="numeric"
            aria-label={strings.auth.authenticatorCode}
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
            }}
            required
          />
          <Button type="submit" disabled={enable.isPending}>
            {strings.account.mfaVerify}
          </Button>
        </form>
      )}
    </section>
  );
}
