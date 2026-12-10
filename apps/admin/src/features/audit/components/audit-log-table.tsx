// SPDX-License-Identifier: AGPL-3.0-only
import { FormAlert } from '@/components/form-alert';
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

import { useAuditLog } from '../api';

export function AuditLogTable({ workspaceId }: { workspaceId: string }) {
  const log = useAuditLog(workspaceId);

  if (log.data === undefined) {
    if (log.isError) return <FormAlert message={errorMessage(log.error)} />;
    return <Skeleton className="h-32 w-full" />;
  }

  const entries = log.data.pages.flatMap((page) => page.data);
  if (entries.length === 0) return <p>{strings.audit.empty}</p>;

  return (
    <div className="space-y-4">
      <ul className="space-y-3 md:hidden">
        {entries.map((entry) => (
          <li key={entry.id} className="ledger-panel min-w-0 space-y-2 p-4">
            <p className="text-sm text-muted-foreground">
              {new Date(entry.createdAt).toLocaleString()}
            </p>
            <p className="break-all font-mono text-sm">{entry.action}</p>
            <dl className="grid gap-2 border-t border-border pt-2 text-sm">
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">{strings.audit.actor}</dt>
                <dd className="break-all">{entry.actorUserId ?? '—'}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">{strings.audit.target}</dt>
                <dd className="break-all">
                  {entry.targetType === null ? '—' : `${entry.targetType} ${entry.targetId ?? ''}`}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{strings.audit.when}</TableHead>
              <TableHead>{strings.audit.action}</TableHead>
              <TableHead>{strings.audit.actor}</TableHead>
              <TableHead>{strings.audit.target}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell>{new Date(entry.createdAt).toLocaleString()}</TableCell>
                <TableCell>
                  <code>{entry.action}</code>
                </TableCell>
                <TableCell>{entry.actorUserId ?? ''}</TableCell>
                <TableCell>
                  {entry.targetType === null ? '' : `${entry.targetType} ${entry.targetId ?? ''}`}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {log.isFetchNextPageError || log.hasNextPage ? (
        <div className="space-y-2">
          {log.isFetchNextPageError ? <FormAlert message={errorMessage(log.error)} /> : null}
          {log.hasNextPage ? (
            <Button
              variant="outline"
              disabled={log.isFetchingNextPage}
              onClick={() => void log.fetchNextPage()}
            >
              {log.isFetchingNextPage
                ? strings.audit.loadingMore
                : log.isFetchNextPageError
                  ? strings.audit.retry
                  : strings.audit.loadMore}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
