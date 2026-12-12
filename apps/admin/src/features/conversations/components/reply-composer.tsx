// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, useState } from 'react';

import { FormAlert } from '@/components/form-alert';
import { NativeSelect } from '@/components/native-select';
import { Button } from '@/components/ui/button';
import { useSavedReplies } from '@/features/saved-replies/api';
import { errorMessage } from '@/lib/error-message';
import { strings } from '@/strings';
import { AGENT_MESSAGE_MAX_LENGTH, agentMessageRequestSchema } from '@app/shared';
import type { ConversationStatus } from '@app/shared';
import type { SuggestedReplyArtifact } from '@app/shared';

import {
  useSendAgentMessage,
  useSetAgentTyping,
  useSuggestReply,
  useUploadAgentFile,
} from '../api';

export function ReplyComposer({
  workspaceId,
  conversationId,
  status,
  currentUserName,
  latestMessageId,
  suggestedRepliesEnabled,
  existingSuggestion,
}: {
  workspaceId: string;
  conversationId: string;
  status: ConversationStatus;
  currentUserName: string;
  latestMessageId: string | null;
  suggestedRepliesEnabled: boolean;
  existingSuggestion: SuggestedReplyArtifact | null;
}) {
  const [content, setContent] = useState('');
  const trimmedLength = content.trim().length;
  const tooLong = trimmedLength > AGENT_MESSAGE_MAX_LENGTH;
  const replyLengthText = strings.conversations.detail.replyLength(
    trimmedLength,
    AGENT_MESSAGE_MAX_LENGTH,
  );
  let tooLongMessage: string | null = null;
  if (tooLong) {
    tooLongMessage = strings.conversations.detail.replyTooLong(
      trimmedLength,
      AGENT_MESSAGE_MAX_LENGTH,
    );
  }
  const send = useSendAgentMessage(workspaceId, conversationId);
  const typing = useSetAgentTyping(workspaceId, conversationId);
  const upload = useUploadAgentFile(workspaceId, conversationId);
  const savedReplies = useSavedReplies(workspaceId);
  const suggestion = useSuggestReply(workspaceId, conversationId);
  const [savedReplyId, setSavedReplyId] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  const typingActive = useRef(false);
  const lastTypingSentAt = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendTyping = useRef(typing.mutate);
  const suggested = suggestion.data ?? existingSuggestion;
  const stale = suggested !== null && suggested.sourceThroughMessageId !== latestMessageId;

  const stopTyping = (): void => {
    if (typingTimer.current !== null) {
      clearTimeout(typingTimer.current);
      typingTimer.current = null;
    }
    if (!typingActive.current) return;
    typingActive.current = false;
    lastTypingSentAt.current = 0;
    sendTyping.current(false);
  };

  const noteTyping = (value: string): void => {
    if (value.trim() === '') {
      stopTyping();
      return;
    }
    const now = Date.now();
    if (!typingActive.current || now - lastTypingSentAt.current >= 4_000) {
      typingActive.current = true;
      lastTypingSentAt.current = now;
      sendTyping.current(true);
    }
    if (typingTimer.current !== null) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(stopTyping, 2_500);
  };

  useEffect(() => {
    sendTyping.current = typing.mutate;
  }, [typing.mutate]);

  useEffect(
    () => () => {
      if (typingTimer.current !== null) clearTimeout(typingTimer.current);
      if (typingActive.current) sendTyping.current(false);
    },
    [],
  );

  const submit = (): void => {
    if (send.isPending) return;
    const result = agentMessageRequestSchema.safeParse({ content });
    if (!result.success) return;
    stopTyping();
    send.mutate(result.data.content, {
      onSuccess: () => {
        setContent('');
        input.current?.focus();
      },
    });
  };

  return (
    <form
      className="reply-composer space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {status === 'closed' ? (
        <p className="text-xs text-muted-foreground">{strings.conversations.detail.closed}</p>
      ) : status === 'human' ? null : (
        <p className="text-xs text-muted-foreground">
          {strings.conversations.detail.sendingAs(currentUserName)}
        </p>
      )}
      <label className="sr-only" htmlFor="reply-content">
        {strings.conversations.detail.composer}
      </label>
      <textarea
        id="reply-content"
        ref={input}
        value={content}
        rows={3}
        placeholder={strings.conversations.detail.composerPlaceholder}
        className="min-h-32 w-full resize-y rounded-lg border border-input bg-card px-4 py-3 text-sm leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        onChange={(event) => {
          const value = event.target.value;
          setContent(value);
          noteTyping(value);
        }}
        onBlur={stopTyping}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            submit();
          }
        }}
      />
      <p className="text-xs text-muted-foreground">{replyLengthText}</p>
      <div className="composer-toolbar flex flex-wrap items-center gap-2">
        <label className="text-sm">
          Attach file
          <input
            aria-label="Attach file"
            className="ml-2 max-w-56 text-xs"
            type="file"
            accept=".pdf,.docx,.txt,.md,.markdown,.html,.htm,.png,.jpg,.jpeg,.gif,.webp"
            disabled={upload.isPending || send.isPending}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file !== undefined) {
                upload.mutate(file, {
                  onSuccess: () => {
                    event.target.value = '';
                  },
                });
              }
            }}
          />
        </label>
        {upload.isPending ? <span role="status">Scanning and uploading…</span> : null}
        <FormAlert message={errorMessage(upload.error)} />
        {suggestedRepliesEnabled ? (
          <Button
            type="button"
            variant="outline"
            disabled={suggestion.isPending || latestMessageId === null}
            onClick={() => {
              suggestion.mutate();
            }}
          >
            {suggestion.isPending
              ? strings.conversations.detail.suggesting
              : strings.conversations.detail.suggestReply}
          </Button>
        ) : null}
        <NativeSelect
          aria-label={strings.conversations.detail.savedReplies}
          value={savedReplyId}
          onChange={(event) => {
            setSavedReplyId(event.target.value);
          }}
        >
          <option value="">{strings.conversations.detail.chooseSavedReply}</option>
          {(savedReplies.data ?? []).map((reply) => (
            <option key={reply.id} value={reply.id}>
              {reply.title}
            </option>
          ))}
        </NativeSelect>
        <Button
          type="button"
          variant="outline"
          disabled={savedReplyId === ''}
          onClick={() => {
            const reply = savedReplies.data?.find((candidate) => candidate.id === savedReplyId);
            if (reply === undefined) return;
            if (content.trim() !== '' && !window.confirm(strings.conversations.detail.replaceDraft))
              return;
            setContent(reply.body);
            input.current?.focus();
          }}
        >
          {strings.conversations.detail.insertSavedReply}
        </Button>
        <Button type="submit" disabled={send.isPending || trimmedLength === 0 || tooLong}>
          {strings.conversations.detail.send}
        </Button>
        <FormAlert message={errorMessage(send.error)} />
        <FormAlert message={tooLongMessage} />
      </div>
      {suggestion.error ? <FormAlert message={errorMessage(suggestion.error)} /> : null}
      {suggested?.state === 'running' ? (
        <p role="status">{strings.conversations.detail.suggestionRunning}</p>
      ) : null}
      {suggested?.state === 'failed' ? (
        <p role="status">{strings.conversations.detail.suggestionFailed}</p>
      ) : null}
      {suggested?.state === 'ready' && suggested.content !== null ? (
        <section
          className="space-y-2 rounded-md border p-3"
          aria-label={strings.conversations.detail.suggestedReply}
        >
          {stale ? <p role="status">{strings.conversations.detail.suggestionStale}</p> : null}
          {suggested.content.insufficientContext ? (
            <p role="status">{strings.conversations.detail.suggestionInsufficient}</p>
          ) : (
            <>
              <p className="whitespace-pre-wrap text-sm">{suggested.content.draft}</p>
              {suggested.content.citations.length > 0 ? (
                <ul className="list-inside list-disc text-xs">
                  {suggested.content.citations.map((citation) => (
                    <li key={citation.chunkId}>
                      {citation.url === null || !isSafeSourceUrl(citation.url) ? (
                        citation.title
                      ) : (
                        <a
                          className="underline"
                          href={citation.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {citation.title}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}
              <Button
                type="button"
                variant="outline"
                disabled={suggested.content.draft === ''}
                onClick={() => {
                  if (stale && !window.confirm(strings.conversations.detail.confirmStaleSuggestion))
                    return;
                  if (
                    !stale &&
                    content.trim() !== '' &&
                    !window.confirm(strings.conversations.detail.replaceDraft)
                  )
                    return;
                  setContent(suggested.content?.draft ?? '');
                  input.current?.focus();
                }}
              >
                {stale
                  ? strings.conversations.detail.useStaleSuggestion
                  : strings.conversations.detail.insertSuggestion}
              </Button>
            </>
          )}
        </section>
      ) : null}
    </form>
  );
}

function isSafeSourceUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}
