// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormAlert } from '@/components/form-alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { errorMessage } from '@/lib/error-message';
import { strings } from '@/strings';
import { INTEGRATION_EVENT_TYPES, type WebhookDestination, type WebhookDto } from '@app/shared';

import {
  useCreateWebhook,
  useDeleteWebhook,
  useReplayWebhookDelivery,
  useSetWebhookStatus,
  useTestWebhook,
  useWebhookDeliveries,
} from '../api';

export function WebhooksSection({
  workspaceId,
  webhooks,
}: {
  workspaceId: string;
  webhooks: WebhookDto[];
}) {
  const [url, setUrl] = useState('');
  const [destination, setDestination] = useState<WebhookDestination>('signed');
  const [events, setEvents] = useState<string[]>(['handoff.requested']);
  const [newSecret, setNewSecret] = useState<string | null>(null);
  const create = useCreateWebhook(workspaceId);

  return (
    <section aria-labelledby="webhooks-title" className="space-y-4">
      <div>
        <h2 id="webhooks-title" className="text-lg font-medium">
          {strings.webhooks.title}
        </h2>
        <p className="text-sm text-muted-foreground">{strings.webhooks.intro}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{strings.webhooks.add}</CardTitle>
          <CardDescription>{strings.webhooks.addIntro}</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate(
                {
                  destination,
                  url,
                  events:
                    destination === 'slack'
                      ? ['handoff.requested']
                      : (events as (typeof INTEGRATION_EVENT_TYPES)[number][]),
                },
                {
                  onSuccess: (created) => {
                    setUrl('');
                    setEvents(['handoff.requested']);
                    setNewSecret(created.secret ?? null);
                  },
                },
              );
            }}
          >
            <label className="block space-y-1 text-sm">
              <span>{strings.webhooks.destination}</span>
              <select
                aria-label={strings.webhooks.destination}
                className="h-10 w-full rounded-md border bg-background px-3"
                value={destination}
                onChange={(event) => {
                  setDestination(event.target.value as WebhookDestination);
                  setNewSecret(null);
                }}
              >
                <option value="signed">{strings.webhooks.destinations.signed}</option>
                <option value="slack">{strings.webhooks.destinations.slack}</option>
              </select>
            </label>
            <label className="block space-y-1 text-sm">
              <span>{strings.webhooks.url}</span>
              <Input
                type="url"
                required
                placeholder={
                  destination === 'slack'
                    ? 'https://hooks.slack.com/services/…'
                    : 'https://example.com/ailoom'
                }
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                }}
              />
            </label>
            {destination === 'slack' ? (
              <p className="text-sm text-muted-foreground">{strings.webhooks.slackHint}</p>
            ) : (
              <fieldset className="space-y-2">
                <legend className="text-sm">{strings.webhooks.events}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {INTEGRATION_EVENT_TYPES.map((eventType) => (
                    <label key={eventType} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={events.includes(eventType)}
                        onChange={(event) => {
                          setEvents((current) =>
                            event.target.checked
                              ? [...current, eventType]
                              : current.filter((item) => item !== eventType),
                          );
                        }}
                      />
                      {eventType}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <FormAlert message={create.isError ? errorMessage(create.error) : null} />
            <Button
              type="submit"
              disabled={create.isPending || (destination === 'signed' && events.length === 0)}
            >
              {create.isPending ? strings.webhooks.creating : strings.webhooks.create}
            </Button>
          </form>
          {newSecret ? (
            <div className="warning-panel mt-4 rounded-md border p-3 text-sm">
              <p className="font-medium">{strings.webhooks.secretTitle}</p>
              <code className="break-all">{newSecret}</code>
              <p className="mt-1 text-xs text-muted-foreground">{strings.webhooks.secretHint}</p>
            </div>
          ) : null}
        </CardContent>
      </Card>
      <div className="space-y-4">
        {webhooks.map((webhook) => (
          <WebhookCard key={webhook.id} workspaceId={workspaceId} webhook={webhook} />
        ))}
      </div>
    </section>
  );
}

export function WebhookCard({
  workspaceId,
  webhook,
}: {
  workspaceId: string;
  webhook: WebhookDto;
}) {
  const status = useSetWebhookStatus(workspaceId);
  const remove = useDeleteWebhook(workspaceId);
  const test = useTestWebhook(workspaceId);
  const deliveries = useWebhookDeliveries(workspaceId, webhook.id);
  const replay = useReplayWebhookDelivery(workspaceId, webhook.id);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle className="break-all text-base">
              {webhook.destination === 'slack' ? strings.webhooks.slackCardTitle : webhook.url}
            </CardTitle>
            <CardDescription>{webhook.events.join(', ')}</CardDescription>
          </div>
          <Badge variant={webhook.status === 'active' ? 'default' : 'secondary'}>
            {strings.webhooks.statuses[webhook.status]}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {webhook.lastError ? <p className="text-sm text-destructive">{webhook.lastError}</p> : null}
        {test.data ? (
          <p
            className={test.data.ok ? 'text-sm text-muted-foreground' : 'text-sm text-destructive'}
          >
            {test.data.ok
              ? strings.webhooks.testOk
              : strings.webhooks.testFailed(test.data.statusCode)}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={test.isPending}
            onClick={() => {
              test.mutate(webhook.id);
            }}
          >
            {test.isPending ? strings.webhooks.testing : strings.webhooks.test}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={status.isPending}
            onClick={() => {
              status.mutate({
                webhookId: webhook.id,
                status: webhook.status === 'active' ? 'pause' : 'resume',
              });
            }}
          >
            {webhook.status === 'active' ? strings.webhooks.pause : strings.webhooks.resume}
          </Button>
          <ConfirmDialog
            trigger={
              <Button variant="ghost" size="sm">
                {strings.webhooks.delete}
              </Button>
            }
            title={strings.webhooks.deleteTitle}
            description={strings.webhooks.deleteIntro}
            confirmLabel={strings.webhooks.delete}
            error={remove.isError ? errorMessage(remove.error) : null}
            pending={remove.isPending}
            onConfirm={(close) => {
              remove.mutate(webhook.id, { onSuccess: close });
            }}
          />
        </div>
        <div className="border-t pt-4">
          <h3 className="text-sm font-medium">{strings.webhooks.deliveries}</h3>
          {deliveries.isPending ? <Skeleton className="mt-3 h-10 w-full" /> : null}
          {deliveries.isError ? <FormAlert message={errorMessage(deliveries.error)} /> : null}
          {replay.isError ? (
            <div className="mt-2">
              <FormAlert message={strings.webhooks.replayFailed(errorMessage(replay.error))} />
            </div>
          ) : null}
          {deliveries.data?.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">{strings.webhooks.noDeliveries}</p>
          ) : (
            <div className="mt-2 space-y-2">
              {deliveries.data?.map((delivery) => (
                <div
                  key={delivery.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm"
                >
                  <span>
                    <span className="font-medium">{delivery.eventType}</span>{' '}
                    <span className="text-muted-foreground">
                      {strings.webhooks.deliveryStatus[delivery.status]} · {delivery.attemptCount}{' '}
                      {strings.webhooks.attempts}
                    </span>
                  </span>
                  {delivery.status === 'failed' ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={replay.isPending}
                      onClick={() => {
                        replay.mutate(delivery.id);
                      }}
                    >
                      {strings.webhooks.replay}
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
