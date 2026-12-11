// SPDX-License-Identifier: AGPL-3.0-only
import { Link } from '@tanstack/react-router';
import { useState } from 'react';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { hasRole, useWorkspaceRole } from '@/components/role-gate';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/error-message';
import { strings } from '@/strings';
import type { ConversationDetail } from '@app/shared';

import { useDeleteContactData } from '../api';

const SENSITIVE_KEY = /secret|token|password|auth|phone|address|birth|ssn|credit|card/i;

export function ContactSidebar({
  workspaceId,
  contact,
  history,
  crmLinks,
  onErased,
}: {
  workspaceId: string;
  contact: ConversationDetail['contact'];
  history: ConversationDetail['contactHistory'];
  crmLinks: ConversationDetail['crmLinks'];
  onErased: () => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'success' | 'failure' | null>(null);
  const canErase = hasRole(useWorkspaceRole(), 'admin');
  const erase = useDeleteContactData(workspaceId, contact.id);

  const copyContactValue = async (value: string): Promise<void> => {
    setCopyStatus(null);
    try {
      const clipboard = (navigator as unknown as { clipboard?: Clipboard }).clipboard;
      if (clipboard === undefined) throw new Error('Clipboard unavailable');
      await clipboard.writeText(value);
      setCopyStatus('success');
    } catch {
      setCopyStatus('failure');
    }
  };

  return (
    <aside
      className="contact-context ledger-panel space-y-5 p-5 lg:sticky lg:top-32"
      aria-label={strings.conversations.contactContext}
    >
      <h2 className="ledger-heading">{strings.conversations.contactContext}</h2>
      <dl className="space-y-2 text-sm">
        <div>
          <dt className="text-muted-foreground">{strings.conversations.email}</dt>
          <dd className="flex flex-wrap items-center gap-2 break-all">
            {contact.email ?? strings.conversations.unknown}
            {contact.email === null ? null : (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void copyContactValue(contact.email ?? '')}
              >
                {strings.conversations.copy}
              </Button>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{strings.conversations.externalId}</dt>
          <dd className="flex flex-wrap items-center gap-2 break-all">
            {contact.externalId ?? strings.conversations.unknown}
            {contact.externalId === null ? null : (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void copyContactValue(contact.externalId ?? '')}
              >
                {strings.conversations.copy}
              </Button>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{strings.conversations.identityVerification}</dt>
          <dd>
            {contact.identityVerificationMethod === null
              ? strings.conversations.identityUnverified
              : `${contact.identityVerificationMethod === 'host_assertion' ? strings.conversations.hostAssertion : strings.conversations.emailCode} · ${contact.identityVerifiedAt === null ? strings.conversations.unknown : new Date(contact.identityVerifiedAt).toLocaleString()}`}
          </dd>
          {contact.identityAssertionExpiresAt === null ? null : (
            <dd className="text-xs text-muted-foreground">
              {strings.conversations.assertionExpiry(
                new Date(contact.identityAssertionExpiresAt).toLocaleString(),
              )}
            </dd>
          )}
        </div>
        {contact.identityVerifiedEmail === null ? null : (
          <div>
            <dt className="text-muted-foreground">{strings.conversations.verifiedEmail}</dt>
            <dd className="break-all">{contact.identityVerifiedEmail}</dd>
          </div>
        )}
        <div>
          <dt className="text-muted-foreground">{strings.conversations.firstSeen}</dt>
          <dd>{new Date(contact.firstSeenAt).toLocaleString()}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{strings.conversations.lastSeen}</dt>
          <dd>{new Date(contact.lastSeenAt).toLocaleString()}</dd>
        </div>
      </dl>
      {copyStatus === 'success' ? (
        <p role="status" className="text-sm text-muted-foreground">
          {strings.conversations.copySuccess}
        </p>
      ) : copyStatus === 'failure' ? (
        <p role="status" className="text-sm text-muted-foreground">
          {strings.conversations.copyFailed}
        </p>
      ) : null}

      <section className="space-y-3 border-t border-border pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium">{strings.conversations.attributes}</h3>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setRevealed((value) => !value);
            }}
          >
            {revealed ? strings.conversations.maskSensitive : strings.conversations.revealSensitive}
          </Button>
        </div>
        {Object.keys(contact.attributes).length === 0 ? (
          <p className="text-sm text-muted-foreground">{strings.conversations.noAttributes}</p>
        ) : (
          <dl className="space-y-2 text-sm">
            {Object.entries(contact.attributes).map(([key, value]) => (
              <div key={key} className="break-words">
                <dt className="text-muted-foreground">{key}</dt>
                <dd>
                  {SENSITIVE_KEY.test(key) && !revealed
                    ? '••••••••'
                    : typeof value === 'string'
                      ? value
                      : JSON.stringify(value)}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <section
        className="space-y-3 border-t border-border pt-4"
        aria-label={strings.conversations.crmRecords}
      >
        <h3 className="text-sm font-medium">{strings.conversations.crmRecords}</h3>
        {crmLinks.length === 0 ? (
          <p className="text-sm text-muted-foreground">{strings.conversations.noCrmRecords}</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {crmLinks.map((link) => (
              <li key={link.integrationId + link.externalObjectId}>
                {link.url === null ? (
                  <span>
                    {link.integrationName}: {link.externalObjectId}
                  </span>
                ) : (
                  <a
                    className="underline underline-offset-2"
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {link.integrationName}: {link.objectType}
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {canErase ? (
        <section className="space-y-3 border-t border-border pt-4">
          <h3 className="text-sm font-medium">{strings.conversations.detail.privacy}</h3>
          <p className="text-xs text-muted-foreground">
            {strings.conversations.detail.eraseContactHint}
          </p>
          <ConfirmDialog
            trigger={
              <Button variant="destructive">{strings.conversations.detail.eraseContact}</Button>
            }
            title={strings.conversations.detail.eraseContact}
            description={strings.conversations.detail.confirmEraseContact}
            confirmLabel={
              erase.isPending
                ? strings.conversations.detail.erasingContact
                : strings.conversations.detail.eraseContact
            }
            error={
              erase.error === null
                ? null
                : (errorMessage(erase.error) ?? strings.conversations.detail.eraseFailed)
            }
            pending={erase.isPending}
            onConfirm={(close) => {
              erase.mutate(undefined, {
                onSuccess: () => {
                  close();
                  onErased();
                },
              });
            }}
          />
        </section>
      ) : null}

      <section className="space-y-3 border-t border-border pt-4">
        <h3 className="text-sm font-medium">{strings.conversations.history}</h3>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">{strings.conversations.noHistory}</p>
        ) : (
          <ul className="divide-y divide-border">
            {history.map((item) => (
              <li key={item.id} className="space-y-1 py-3 text-sm first:pt-0 last:pb-0">
                <Link
                  className="font-medium underline underline-offset-2"
                  to="/w/$workspaceId/conversations/$conversationId"
                  params={{ workspaceId, conversationId: item.id }}
                >
                  {item.botName} · {strings.conversations.statuses[item.status]}
                </Link>
                <p className="text-muted-foreground">{item.lastMessagePreview}</p>
                <time dateTime={item.lastMessageAt} className="text-xs text-muted-foreground">
                  {new Date(item.lastMessageAt).toLocaleString()}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}
