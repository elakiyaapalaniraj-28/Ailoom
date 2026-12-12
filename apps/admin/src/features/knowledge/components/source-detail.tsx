// SPDX-License-Identifier: AGPL-3.0-only
import { Link } from '@tanstack/react-router';

import { FormAlert } from '@/components/form-alert';
import { NativeSelect } from '@/components/native-select';
import { hasRole, useWorkspaceRole } from '@/components/role-gate';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { errorMessage } from '@/lib/error-message';
import { strings } from '@/strings';

import { useSource, useUpdateSource } from '../api';
import { SourceStatus } from './source-status';

/** The source's page: status, metadata and one page of its documents. */
export function SourceDetail({
  workspaceId,
  botId,
  sourceId,
}: {
  workspaceId: string;
  botId: string;
  sourceId: string;
}) {
  const isAdmin = hasRole(useWorkspaceRole(), 'admin');
  const source = useSource(workspaceId, botId, sourceId);
  const update = useUpdateSource(workspaceId, botId, sourceId);

  const detail = source.data?.pages[0];
  if (detail === undefined) {
    return source.isError ? (
      <FormAlert message={errorMessage(source.error)} />
    ) : (
      <Skeleton className="h-48 w-full" />
    );
  }
  const documents = source.data?.pages.flatMap((page) => page.documents) ?? [];

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="page-heading break-words">{detail.title}</h1>
        <SourceStatus
          status={detail.status}
          pagesDone={detail.pagesDone}
          pagesTotal={detail.pagesTotal}
        />
        {detail.sourceUrl === null ? null : (
          <a
            className="break-all text-sm text-highlight underline"
            href={detail.sourceUrl}
            rel="noreferrer"
          >
            {detail.sourceUrl}
          </a>
        )}
        {detail.error === null ? null : <FormAlert message={detail.error} />}
        {detail.type === 'url' || detail.type === 'sitemap' ? (
          <label className="flex flex-wrap items-center gap-2 text-sm">
            <span>{strings.knowledge.recrawlInterval}</span>
            <NativeSelect
              aria-label={strings.knowledge.recrawlInterval}
              className="w-full sm:w-auto"
              disabled={!isAdmin || update.isPending}
              value={detail.recrawlInterval ?? ''}
              onChange={(event) => {
                const value = event.currentTarget.value;
                update.mutate(value === '' ? null : (value as '1 day' | '7 days' | '30 days'));
              }}
            >
              <option value="">{strings.knowledge.recrawlOff}</option>
              <option value="1 day">{strings.knowledge.recrawlDaily}</option>
              <option value="7 days">{strings.knowledge.recrawlWeekly}</option>
              <option value="30 days">{strings.knowledge.recrawlMonthly}</option>
            </NativeSelect>
          </label>
        ) : null}
        {update.isError ? <FormAlert message={errorMessage(update.error)} /> : null}
        {isAdmin ? null : (
          <p className="text-sm text-muted-foreground">{strings.knowledge.agentsReadOnly}</p>
        )}
      </header>

      <section className="space-y-3">
        <h2 className="font-semibold">{strings.knowledge.documents}</h2>
        {documents.length === 0 ? (
          <p className="empty-state text-sm text-muted-foreground">
            {strings.knowledge.noDocuments}
          </p>
        ) : (
          <ul className="divide-y rounded-lg border bg-card">
            {documents.map((document) => (
              <li
                key={document.id}
                className="flex min-w-0 flex-wrap items-center justify-between gap-4 px-5 py-4"
              >
                <Link
                  to="/w/$workspaceId/bots/$botId/knowledge/documents/$documentId"
                  params={{ workspaceId, botId, documentId: document.id }}
                  className="min-w-0 break-all font-medium underline-offset-4 hover:underline"
                >
                  {document.title ?? document.url ?? document.id}
                </Link>
                <span className="text-xs text-muted-foreground">
                  {strings.knowledge.chunks(document.chunkCount)}
                </span>
                {document.status === 'unreachable' ? (
                  <span
                    className="rounded border border-destructive/50 px-2 py-1 text-xs"
                    title={strings.knowledge.unreachableHint}
                  >
                    {strings.knowledge.unreachable}
                  </span>
                ) : null}
                {document.status === 'removed' ? (
                  <span
                    className="rounded border px-2 py-1 text-xs"
                    title={strings.knowledge.removedHint}
                  >
                    {strings.knowledge.removed}
                  </span>
                ) : null}
                {document.lastCheckedAt === null ? null : (
                  <span
                    className="text-xs text-muted-foreground"
                    title={strings.knowledge.lastChecked}
                  >
                    {new Date(document.lastCheckedAt).toLocaleDateString()}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {source.isFetchNextPageError || source.hasNextPage ? (
          <div className="space-y-2">
            {source.isFetchNextPageError ? (
              <FormAlert message={errorMessage(source.error)} />
            ) : null}
            {source.hasNextPage ? (
              <Button
                type="button"
                variant="outline"
                disabled={source.isFetchingNextPage}
                onClick={() => void source.fetchNextPage()}
              >
                {source.isFetchingNextPage
                  ? strings.knowledge.loadingMore
                  : source.isFetchNextPageError
                    ? strings.knowledge.retry
                    : strings.knowledge.loadMore}
              </Button>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
