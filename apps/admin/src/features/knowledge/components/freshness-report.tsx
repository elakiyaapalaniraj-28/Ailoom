// SPDX-License-Identifier: AGPL-3.0-only
import { Link } from '@tanstack/react-router';

import { FormAlert } from '@/components/form-alert';
import { NativeSelect } from '@/components/native-select';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useBots } from '@/features/bots/api';
import { errorMessage } from '@/lib/error-message';
import { strings } from '@/strings';
import type { FreshnessQuery } from '@app/shared';

import { useFreshness } from '../api';

export function FreshnessReport({
  workspaceId,
  filters,
  onChange,
}: {
  workspaceId: string;
  filters: FreshnessQuery;
  onChange: (filters: FreshnessQuery) => void;
}) {
  const bots = useBots(workspaceId);
  const report = useFreshness(workspaceId, filters);
  if (report.isError)
    return (
      <section className="space-y-3">
        <FormAlert message={errorMessage(report.error)} />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={report.isFetching}
          onClick={() => {
            void report.refetch();
          }}
        >
          {strings.knowledge.freshness.retry}
        </Button>
      </section>
    );
  if (report.isPending) return <Skeleton className="h-40 w-full" />;
  const items = report.data.pages.flatMap((page) => page.data);
  return (
    <section className="space-y-4">
      <div className="grid gap-4 border-b pb-5 sm:grid-cols-2 lg:max-w-4xl lg:grid-cols-3">
        <label className="grid gap-2 text-sm font-medium">
          {strings.knowledge.freshness.days}
          <NativeSelect
            className="w-full"
            value={filters.days}
            onChange={(event) => {
              onChange({ ...filters, days: Number(event.currentTarget.value) });
            }}
          >
            {[7, 30, 90, 180, 365].map((days) => (
              <option key={days} value={days}>
                {days}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="grid gap-2 text-sm font-medium">
          {strings.knowledge.freshness.bot}
          <NativeSelect
            className="w-full"
            value={filters.botId ?? ''}
            onChange={(event) => {
              const botId = event.currentTarget.value;
              onChange({
                days: filters.days,
                status: filters.status,
                ...(botId === '' ? {} : { botId }),
              });
            }}
          >
            <option value="">{strings.knowledge.freshness.allBots}</option>
            {bots.data?.map((bot) => (
              <option key={bot.id} value={bot.id}>
                {bot.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="grid gap-2 text-sm font-medium">
          {strings.knowledge.freshness.status}
          <NativeSelect
            className="w-full"
            value={filters.status}
            onChange={(event) => {
              onChange({
                ...filters,
                status: event.currentTarget.value as FreshnessQuery['status'],
              });
            }}
          >
            <option value="all">{strings.knowledge.freshness.allStatuses}</option>
            <option value="stale">{strings.knowledge.freshness.staleOnly}</option>
            <option value="unreachable">{strings.knowledge.freshness.unreachableOnly}</option>
            <option value="removed">{strings.knowledge.freshness.removedOnly}</option>
          </NativeSelect>
        </label>
      </div>
      {bots.isError ? <FormAlert message={errorMessage(bots.error)} /> : null}
      {items.length === 0 ? (
        <p className="empty-state text-sm text-muted-foreground">
          {filters.status === 'all'
            ? strings.knowledge.freshness.empty
            : strings.knowledge.freshness.noMatches}
        </p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {items.map((item) => (
            <li
              key={item.documentId}
              className="grid min-w-0 gap-4 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto]"
            >
              <div className="min-w-0">
                <Link
                  to="/w/$workspaceId/bots/$botId/knowledge/documents/$documentId"
                  params={{ workspaceId, botId: item.botId, documentId: item.documentId }}
                  className="font-medium underline"
                >
                  {item.title ?? item.url ?? strings.knowledge.document.title}
                </Link>
                <p className="break-all text-xs text-muted-foreground">
                  {item.url ?? strings.knowledge.types.text}
                </p>
              </div>
              <div className="space-y-1 text-sm text-muted-foreground sm:text-right">
                <p>
                  {item.status === 'unreachable'
                    ? strings.knowledge.unreachable
                    : item.status === 'removed'
                      ? strings.knowledge.removed
                      : strings.knowledge.freshness.stale}
                </p>
                <p>
                  {strings.knowledge.freshness.checked}:{' '}
                  {item.lastCheckedAt === null
                    ? strings.knowledge.freshness.never
                    : new Date(item.lastCheckedAt).toLocaleDateString()}
                </p>
                <p>
                  {strings.knowledge.freshness.changed}:{' '}
                  {item.lastChangedAt === null
                    ? strings.knowledge.freshness.never
                    : new Date(item.lastChangedAt).toLocaleDateString()}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {report.hasNextPage ? (
        <button
          type="button"
          className="rounded-md border px-3 py-2 text-sm"
          disabled={report.isFetchingNextPage}
          onClick={() => void report.fetchNextPage()}
        >
          {report.isFetchingNextPage
            ? strings.knowledge.freshness.loadingMore
            : strings.knowledge.freshness.loadMore}
        </button>
      ) : null}
    </section>
  );
}
