// SPDX-License-Identifier: AGPL-3.0-only
import { useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';

import { FormAlert } from '@/components/form-alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useMe } from '@/features/auth/api';
import { errorMessage } from '@/lib/error-message';
import { strings } from '@/strings';
import type { ConversationListItem } from '@app/shared';

import {
  conversationExportUrl,
  type InboxFilters as Filters,
  useBulkConversationAction,
  useConversations,
} from '../api';
import { ConversationList } from './conversation-list';
import { InboxFilters } from './inbox-filters';
import { NotificationToggle } from './notification-toggle';

type BulkActionInput =
  | { action: 'close'; conversations: Pick<ConversationListItem, 'id' | 'workflowVersion'>[] }
  | {
      action: 'assign';
      conversations: Pick<ConversationListItem, 'id' | 'workflowVersion'>[];
      assignedUserId: string;
    };

const EMPTY_ROWS: ConversationListItem[] = [];

/** The live inbox page body; filters are owned by the route and stored in the URL. */
export function Inbox({
  workspaceId,
  filters,
  onFiltersChange,
}: {
  workspaceId: string;
  filters: Filters;
  onFiltersChange: (next: Filters) => void;
}) {
  const conversations = useConversations(workspaceId, filters);
  const me = useMe();
  const navigate = useNavigate();
  const bulk = useBulkConversationAction(workspaceId);
  const { mutate: mutateBulk, isPending: bulkPending, error: bulkError } = bulk;
  const filterKey = JSON.stringify([
    filters.botId,
    filters.status,
    filters.assignedTo,
    filters.priority,
    filters.tag,
    filters.hasAttachments,
    filters.q,
    filters.cursor,
  ]);
  const [selection, setSelection] = useState<{ filterKey: string; ids: string[] }>({
    filterKey,
    ids: [],
  });
  const [focus, setFocus] = useState<{ filterKey: string; conversationId: string | null }>({
    filterKey,
    conversationId: null,
  });
  const [bulkResultState, setBulkResultState] = useState<{
    filterKey: string;
    message: string;
  } | null>(null);
  const rows = conversations.data?.data ?? EMPTY_ROWS;
  const selectedIds = selection.filterKey === filterKey ? selection.ids : [];
  const focusedConversationId = focus.filterKey === filterKey ? focus.conversationId : null;
  const bulkResult = bulkResultState?.filterKey === filterKey ? bulkResultState.message : null;
  const selectedRows = rows.filter((row) => selectedIds.includes(row.id));
  const setSelectedIds = useCallback(
    (update: string[] | ((current: string[]) => string[])) => {
      setSelection((previous) => {
        const current = previous.filterKey === filterKey ? previous.ids : [];
        return {
          filterKey,
          ids: typeof update === 'function' ? update(current) : update,
        };
      });
    },
    [filterKey],
  );
  const setFocusedConversationId = useCallback(
    (conversationId: string | null) => {
      setFocus({ filterKey, conversationId });
    },
    [filterKey],
  );

  const runBulkAction = useCallback(
    (input: BulkActionInput) => {
      setBulkResultState(null);
      mutateBulk(input, {
        onSuccess: (result) => {
          setSelectedIds(result.failedIds);
          setBulkResultState({
            filterKey,
            message: strings.conversations.bulkResult(
              result.updatedIds.length,
              result.failedIds.length,
            ),
          });
        },
      });
    },
    [filterKey, mutateBulk, setSelectedIds],
  );

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      ) {
        return;
      }
      if (event.key === '/') {
        event.preventDefault();
        document.getElementById('inbox-search')?.focus();
        return;
      }
      if (event.key === 'j' || event.key === 'k') {
        if (rows.length === 0) return;
        event.preventDefault();
        const currentIndex = rows.findIndex((row) => row.id === focusedConversationId);
        const nextIndex =
          event.key === 'j'
            ? currentIndex < 0
              ? 0
              : (currentIndex + 1) % rows.length
            : currentIndex < 0
              ? rows.length - 1
              : (currentIndex - 1 + rows.length) % rows.length;
        const next = rows[nextIndex];
        if (next !== undefined) setFocusedConversationId(next.id);
        return;
      }
      if (focusedConversationId === null) return;
      const focused = rows.find((row) => row.id === focusedConversationId);
      if (focused === undefined) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        void navigate({
          to: '/w/$workspaceId/conversations/$conversationId',
          params: { workspaceId, conversationId: focused.id },
        });
      } else if (event.key.toLowerCase() === 'e' && focused.status !== 'closed') {
        event.preventDefault();
        runBulkAction({ action: 'close', conversations: [focused] });
      } else if (event.key.toLowerCase() === 'a' && me.data?.id !== undefined) {
        event.preventDefault();
        runBulkAction({
          action: 'assign',
          conversations: [focused],
          assignedUserId: me.data.id,
        });
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    focusedConversationId,
    me.data?.id,
    navigate,
    rows,
    runBulkAction,
    setFocusedConversationId,
    workspaceId,
  ]);

  return (
    <div className="inbox-workbench space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="page-heading">{strings.conversations.title}</h1>
          <p className="page-description">{strings.conversations.intro}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline">
            <a href={conversationExportUrl(workspaceId, filters)} download>
              {strings.conversations.exportCsv}
            </a>
          </Button>
          <NotificationToggle />
        </div>
      </header>

      <p className="text-xs text-muted-foreground">{strings.conversations.keyboardHint}</p>

      <InboxFilters workspaceId={workspaceId} filters={filters} onChange={onFiltersChange} />
      <FormAlert message={errorMessage(conversations.error)} />
      {selectedRows.length === 0 ? null : (
        <section
          aria-label={strings.conversations.bulkActions}
          className="ledger-panel flex flex-wrap items-center gap-2 p-3"
        >
          <span className="mr-auto text-sm font-medium">
            {strings.conversations.bulkSelected(selectedRows.length)}
          </span>
          <Button
            disabled={bulkPending}
            onClick={() => {
              runBulkAction({ action: 'close', conversations: selectedRows });
            }}
            size="sm"
            variant="outline"
          >
            {strings.conversations.bulkClose}
          </Button>
          <Button
            disabled={bulkPending || me.data?.id === undefined}
            onClick={() => {
              if (me.data?.id !== undefined) {
                runBulkAction({
                  action: 'assign',
                  conversations: selectedRows,
                  assignedUserId: me.data.id,
                });
              }
            }}
            size="sm"
          >
            {strings.conversations.bulkAssignToMe}
          </Button>
          <Button
            disabled={bulkPending}
            onClick={() => {
              setSelectedIds([]);
            }}
            size="sm"
            variant="ghost"
          >
            {strings.conversations.clearSelection}
          </Button>
          {bulkResult === null ? null : (
            <p className="basis-full text-sm text-muted-foreground" role="status">
              {bulkResult}
            </p>
          )}
          <FormAlert message={errorMessage(bulkError)} />
        </section>
      )}

      {conversations.isLoading ? (
        <div
          className="ledger-panel overflow-hidden"
          role="status"
          aria-label={strings.app.loading}
        >
          <div className="flex min-h-11 items-center border-b border-border bg-secondary px-4 text-xs font-medium text-muted-foreground">
            {strings.app.loading}
          </div>
          <div className="space-y-4 p-4">
            {Array.from({ length: 5 }, (_, index) => (
              <div
                key={index}
                className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] items-center gap-4"
              >
                <Skeleton className="h-10 w-full max-w-56" />
                <Skeleton className="h-10 w-full" />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <ConversationList
            workspaceId={workspaceId}
            conversations={conversations.data?.data ?? []}
            filters={filters}
            selectedIds={selectedIds}
            focusedConversationId={focusedConversationId}
            onToggleSelection={(id, selected) => {
              setSelectedIds((current) =>
                selected
                  ? current.includes(id)
                    ? current
                    : [...current, id]
                  : current.filter((selectedId) => selectedId !== id),
              );
            }}
          />
          {conversations.data?.nextCursor !== null &&
          conversations.data?.nextCursor !== undefined ? (
            <Button
              variant="outline"
              onClick={() => {
                onFiltersChange({ ...filters, cursor: conversations.data?.nextCursor ?? '' });
              }}
            >
              {strings.app.nextPage}
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}
