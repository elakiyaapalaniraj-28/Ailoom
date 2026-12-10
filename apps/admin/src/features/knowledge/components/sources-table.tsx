// SPDX-License-Identifier: AGPL-3.0-only
import { Link } from '@tanstack/react-router';
import { useState } from 'react';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormAlert } from '@/components/form-alert';
import { NativeSelect } from '@/components/native-select';
import { hasRole, useWorkspaceRole } from '@/components/role-gate';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { errorMessage } from '@/lib/error-message';
import { strings } from '@/strings';
import type { SourceDto } from '@app/shared';

import { useDeleteSource, useResync, useSources } from '../api';
import { SourceStatus } from './source-status';

function SourceActions({
  workspaceId,
  botId,
  source,
}: {
  workspaceId: string;
  botId: string;
  source: SourceDto;
}) {
  const resync = useResync(workspaceId, botId, source.id);
  const remove = useDeleteSource(workspaceId, botId, source.id);
  const busy = source.status === 'deleting';

  return (
    <div className="flex items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        disabled={busy || resync.isPending}
        onClick={() => {
          resync.mutate();
        }}
      >
        {strings.knowledge.resync}
      </Button>
      <ConfirmDialog
        trigger={
          <Button variant="outline" size="sm" disabled={busy}>
            {strings.knowledge.delete}
          </Button>
        }
        title={strings.knowledge.deleteTitle}
        description={strings.knowledge.deleteIntro}
        confirmLabel={strings.knowledge.delete}
        error={remove.isError ? errorMessage(remove.error) : null}
        pending={remove.isPending}
        onConfirm={(close) => {
          remove.mutate(undefined, { onSuccess: close });
        }}
      />
    </div>
  );
}

export function SourcesTable({ workspaceId, botId }: { workspaceId: string; botId: string }) {
  const isAdmin = hasRole(useWorkspaceRole(), 'admin');
  const sources = useSources(workspaceId, botId);
  const [status, setStatus] = useState('');

  if (sources.isError) return <FormAlert message={errorMessage(sources.error)} />;
  if (sources.isPending) return <Skeleton className="h-32 w-full" />;
  if (sources.data.length === 0) {
    return <p className="empty-state text-sm text-muted-foreground">{strings.knowledge.empty}</p>;
  }

  const visibleSources =
    status === '' ? sources.data : sources.data.filter((source) => source.status === status);

  return (
    <div className="space-y-3">
      <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
        {strings.knowledge.status}
        <NativeSelect
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
          }}
        >
          <option value="">{strings.knowledge.allStatuses}</option>
          {Object.entries(strings.knowledge.statuses).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </label>
      {visibleSources.length === 0 ? (
        <div className="empty-state space-y-2 text-sm text-muted-foreground">
          <p role="status">{strings.knowledge.noMatches}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setStatus('');
            }}
          >
            {strings.knowledge.resetFilter}
          </Button>
        </div>
      ) : (
        <SourceList
          workspaceId={workspaceId}
          botId={botId}
          sources={visibleSources}
          isAdmin={isAdmin}
        />
      )}
      {isAdmin ? null : (
        <p className="text-sm text-muted-foreground">{strings.knowledge.agentsReadOnly}</p>
      )}
    </div>
  );
}

function SourceList({
  workspaceId,
  botId,
  sources,
  isAdmin,
}: {
  workspaceId: string;
  botId: string;
  sources: SourceDto[];
  isAdmin: boolean;
}) {
  return (
    <>
      <ul className="space-y-3 md:hidden">
        {sources.map((source) => (
          <li key={source.id} className="ledger-panel min-w-0 space-y-3 p-4">
            <div className="min-w-0 space-y-2">
              <Link
                to="/w/$workspaceId/bots/$botId/knowledge/$sourceId"
                params={{ workspaceId, botId, sourceId: source.id }}
                className="block break-words font-semibold underline-offset-4 hover:underline"
              >
                {source.title}
              </Link>
              <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <span>{strings.knowledge.types[source.type]}</span>
                <SourceStatus
                  status={source.status}
                  pagesDone={source.pagesDone}
                  pagesTotal={source.pagesTotal}
                />
              </div>
            </div>
            {source.error === null ? null : (
              <p className="break-words text-sm text-destructive">{source.error}</p>
            )}
            {source.warningCount > 0 ? (
              <p className="text-xs text-[var(--color-warning)]">
                {strings.knowledge.warningCount(source.warningCount)}
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              {source.lastSyncedAt === null ? '—' : new Date(source.lastSyncedAt).toLocaleString()}
            </p>
            {isAdmin ? (
              <SourceActions workspaceId={workspaceId} botId={botId} source={source} />
            ) : null}
          </li>
        ))}
      </ul>
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{strings.knowledge.sources}</TableHead>
              <TableHead>{strings.knowledge.type}</TableHead>
              <TableHead>{strings.knowledge.status}</TableHead>
              <TableHead>{strings.knowledge.lastSynced}</TableHead>
              {isAdmin ? <TableHead>{strings.knowledge.addSource}</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sources.map((source) => (
              <TableRow key={source.id}>
                <TableCell>
                  <Link
                    to="/w/$workspaceId/bots/$botId/knowledge/$sourceId"
                    params={{ workspaceId, botId, sourceId: source.id }}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {source.title}
                  </Link>
                  {source.error === null ? null : (
                    <p className="text-xs text-destructive">{source.error}</p>
                  )}
                </TableCell>
                <TableCell>{strings.knowledge.types[source.type]}</TableCell>
                <TableCell>
                  <SourceStatus
                    status={source.status}
                    pagesDone={source.pagesDone}
                    pagesTotal={source.pagesTotal}
                  />
                  {source.warningCount > 0 ? (
                    <p className="mt-1 text-xs text-[var(--color-warning)]">
                      {strings.knowledge.warningCount(source.warningCount)}
                    </p>
                  ) : null}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {source.lastSyncedAt === null
                    ? '—'
                    : new Date(source.lastSyncedAt).toLocaleString()}
                </TableCell>
                {isAdmin ? (
                  <TableCell>
                    <SourceActions workspaceId={workspaceId} botId={botId} source={source} />
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
