// SPDX-License-Identifier: AGPL-3.0-only
import { Link } from '@tanstack/react-router';
import { ArrowUpRight, Bot, Cpu, KeyRound } from 'lucide-react';
import { useState } from 'react';

import { FormAlert } from '@/components/form-alert';
import { hasRole, useWorkspaceRole } from '@/components/role-gate';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { errorMessage } from '@/lib/error-message';
import { strings } from '@/strings';

import { useBots } from '../api';

export function BotsList({ workspaceId }: { workspaceId: string }) {
  const isAdmin = hasRole(useWorkspaceRole(), 'admin');
  const bots = useBots(workspaceId);
  const [query, setQuery] = useState('');

  if (bots.isError) return <FormAlert message={errorMessage(bots.error)} />;
  if (bots.isPending) return <Skeleton className="h-32 w-full" />;
  const rows = bots.data;
  // Filters the list already loaded: typing never sends a request.
  const needle = query.trim().toLocaleLowerCase();
  const matches =
    needle === '' ? rows : rows.filter((bot) => bot.name.toLocaleLowerCase().includes(needle));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="page-heading">{strings.bots.title}</h1>
          <p className="text-sm text-muted-foreground">{strings.bots.intro}</p>
        </div>
        {isAdmin ? (
          <Button asChild>
            <Link to="/w/$workspaceId/bots/new" params={{ workspaceId }}>
              {strings.bots.newBot}
            </Link>
          </Button>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <section className="ledger-panel flex flex-col items-start gap-3 p-6">
          <span className="grid size-10 place-items-center rounded-lg bg-secondary text-muted-foreground">
            <Bot aria-hidden="true" className="size-5" />
          </span>
          <div className="space-y-1">
            <h2 className="font-semibold">{strings.bots.empty}</h2>
            <p className="text-sm text-muted-foreground">{strings.bots.intro}</p>
          </div>
          {isAdmin ? (
            <Button asChild>
              <Link to="/w/$workspaceId/bots/new" params={{ workspaceId }}>
                {strings.bots.newBot}
              </Link>
            </Button>
          ) : null}
        </section>
      ) : (
        <>
          <div className="max-w-sm space-y-2">
            <Label htmlFor="bots-search">{strings.bots.search}</Label>
            <Input
              id="bots-search"
              type="search"
              value={query}
              placeholder={strings.bots.searchPlaceholder}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
            />
          </div>
          {matches.length === 0 ? (
            <section className="ledger-panel flex flex-col items-start gap-3 p-6">
              <p role="status" className="text-sm">
                {strings.bots.noSearchMatches}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setQuery('');
                }}
              >
                {strings.bots.clearSearch}
              </Button>
            </section>
          ) : (
            <ul className="divide-y rounded-xl border bg-card">
              {matches.map((bot) => (
                <li key={bot.id}>
                  <Link
                    to="/w/$workspaceId/bots/$botId/general"
                    params={{ workspaceId, botId: bot.id }}
                    className="group grid min-w-0 gap-5 rounded-lg p-5 transition-colors hover:bg-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 xl:grid-cols-[minmax(12rem,0.7fr)_minmax(0,2fr)]"
                  >
                    <div className="flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-foreground">
                        <Bot aria-hidden="true" className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate font-semibold">{bot.name}</h2>
                        <p className="mt-1 text-xs text-muted-foreground">{strings.bots.name}</p>
                      </div>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground"
                      />
                    </div>
                    <dl className="grid gap-4 border-t border-border pt-4 text-sm sm:grid-cols-3 xl:border-t-0 xl:pt-0">
                      <div className="flex min-w-0 items-start gap-2">
                        <Cpu
                          aria-hidden="true"
                          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                        />
                        <div className="min-w-0">
                          <dt className="text-xs text-muted-foreground">
                            {strings.bots.chatModel}
                          </dt>
                          <dd className="truncate font-medium">{bot.chatModel}</dd>
                        </div>
                      </div>
                      <div className="flex min-w-0 items-start gap-2">
                        <Cpu
                          aria-hidden="true"
                          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                        />
                        <div className="min-w-0">
                          <dt className="text-xs text-muted-foreground">
                            {strings.bots.embeddingModel}
                          </dt>
                          <dd className="truncate font-medium">{bot.embeddingModel}</dd>
                        </div>
                      </div>
                      <div className="flex min-w-0 items-start gap-2">
                        <KeyRound
                          aria-hidden="true"
                          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                        />
                        <div className="min-w-0">
                          <dt className="text-xs text-muted-foreground">
                            {strings.bots.publicKey}
                          </dt>
                          <dd className="truncate font-mono text-xs">{bot.publicKey}</dd>
                        </div>
                      </div>
                    </dl>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
