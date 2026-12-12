// SPDX-License-Identifier: AGPL-3.0-only
import { useMemo, useState } from 'react';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormAlert } from '@/components/form-alert';
import { hasRole, useWorkspaceRole } from '@/components/role-gate';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { errorMessage } from '@/lib/error-message';
import { strings } from '@/strings';
import { createProcedureConfigSchema } from '@app/shared';

import {
  useBotProcedures,
  useCreateProcedure,
  useProcedure,
  useProcedureControl,
  useProcedureDiff,
  usePublishProcedure,
  useSimulateProcedure,
  useRestoreProcedureVersion,
  useSaveProcedureDraft,
  useSetProcedureControl,
  useSetProcedureEnabled,
} from '../api';

const procedureStrings = strings.procedures;

function format(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function publishedConfig(detail: NonNullable<ReturnType<typeof useProcedure>['data']>) {
  if (detail.publishedVersion === null) return null;
  return (
    detail.versions.find((version) => version.version === detail.publishedVersion)?.config ?? null
  );
}

export function BotProcedures({ workspaceId, botId }: { workspaceId: string; botId: string }) {
  const isAdmin = hasRole(useWorkspaceRole(), 'admin');
  const list = useBotProcedures(workspaceId, botId);
  const control = useProcedureControl(workspaceId, botId);
  const setControl = useSetProcedureControl(workspaceId, botId);
  const create = useCreateProcedure(workspaceId, botId);
  const saveDraft = useSaveProcedureDraft(workspaceId, botId);
  const publish = usePublishProcedure(workspaceId, botId);
  const simulate = useSimulateProcedure(workspaceId, botId);
  const restore = useRestoreProcedureVersion(workspaceId, botId);
  const setEnabled = useSetProcedureEnabled(workspaceId, botId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [definitionOverride, setDefinitionOverride] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fromVersion, setFromVersion] = useState<number | null>(null);
  const [toVersion, setToVersion] = useState<number | null>(null);
  const detail = useProcedure(workspaceId, botId, selectedId);
  const savedConfig =
    detail.data?.draft?.config ?? (detail.data === undefined ? null : publishedConfig(detail.data));
  const savedText = savedConfig === null ? null : format(savedConfig);
  const definitionText =
    definitionOverride ??
    (selectedId === null
      ? format(procedureStrings.configSample)
      : (savedText ?? format(procedureStrings.configSample)));
  const parsed = useMemo(() => {
    try {
      return createProcedureConfigSchema.safeParse(JSON.parse(definitionText));
    } catch {
      return null;
    }
  }, [definitionText]);
  const dirty =
    selectedId === null
      ? definitionText !== format(procedureStrings.configSample)
      : savedText !== definitionText;
  const diff = useProcedureDiff(workspaceId, botId, selectedId, fromVersion, toVersion);

  if (list.isError) return <FormAlert message={errorMessage(list.error)} />;
  if (control.isError) return <FormAlert message={errorMessage(control.error)} />;
  if (list.isPending || control.isPending) return <Skeleton className="h-40 w-full" />;
  if (detail.isError) return <FormAlert message={errorMessage(detail.error)} />;

  const reset = () => {
    setSelectedId(null);
    setDefinitionOverride(null);
    setFormError(null);
    setFromVersion(null);
    setToVersion(null);
  };
  const choose = (id: string) => {
    setSelectedId(id);
    setDefinitionOverride(null);
    setFormError(null);
    setFromVersion(null);
    setToVersion(null);
  };
  const save = async (event: React.SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    if (parsed?.success !== true) {
      setFormError(procedureStrings.invalidJson);
      return;
    }
    try {
      const result =
        selectedId === null
          ? await create.mutateAsync(parsed.data)
          : await saveDraft.mutateAsync({
              procedureId: selectedId,
              config: parsed.data,
            });
      setSelectedId(result.id);
      setDefinitionOverride(format(parsed.data));
      simulate.reset();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : procedureStrings.saveFailure);
    }
  };
  const detailData = detail.data;
  const busy =
    create.isPending ||
    saveDraft.isPending ||
    publish.isPending ||
    restore.isPending ||
    simulate.isPending;

  return (
    <div className="grid items-start gap-8 2xl:grid-cols-[minmax(14rem,0.65fr)_minmax(0,1.65fr)]">
      <aside className="min-w-0 space-y-4 2xl:sticky 2xl:top-36">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="form-section-heading">{procedureStrings.title}</h2>
            <p className="text-sm text-muted-foreground">{procedureStrings.intro}</p>
          </div>
          <Button type="button" variant="outline" size="sm" disabled={!isAdmin} onClick={reset}>
            {procedureStrings.new}
          </Button>
        </div>
        <section className="rounded-md border p-4">
          <label className="flex items-start gap-3 text-sm font-medium">
            <input
              aria-label={procedureStrings.workspaceSwitch}
              className="mt-1 size-4 accent-primary"
              type="checkbox"
              checked={control.data.enabled}
              disabled={!isAdmin || setControl.isPending}
              onChange={(event) => {
                setControl.mutate(event.target.checked);
              }}
            />
            <span>
              {procedureStrings.workspaceSwitch}
              <span className="mt-1 block text-xs font-normal text-muted-foreground">
                {procedureStrings.workspaceHelp}
              </span>
            </span>
          </label>
          <FormAlert message={setControl.error === null ? null : errorMessage(setControl.error)} />
        </section>
        {list.data.length === 0 ? (
          <p className="empty-state text-sm text-muted-foreground">{procedureStrings.empty}</p>
        ) : (
          <ul className="space-y-2">
            {list.data.map((procedure) => (
              <li key={procedure.id}>
                <button
                  type="button"
                  onClick={() => {
                    choose(procedure.id);
                  }}
                  className={
                    'w-full rounded-md border p-3 text-left ' +
                    (selectedId === procedure.id ? 'border-ring bg-secondary' : 'hover:bg-muted/50')
                  }
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="break-all text-sm font-medium">{procedure.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {procedure.publishedVersion === null
                        ? procedureStrings.draft
                        : procedureStrings.version(procedure.publishedVersion)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <form className="min-w-0 space-y-6" onSubmit={(event) => void save(event)}>
        <FormAlert message={formError} />
        <FormAlert message={create.error === null ? null : errorMessage(create.error)} />
        <FormAlert message={saveDraft.error === null ? null : errorMessage(saveDraft.error)} />
        <FormAlert message={publish.error === null ? null : errorMessage(publish.error)} />
        <FormAlert message={simulate.error === null ? null : errorMessage(simulate.error)} />
        {selectedId !== null && detail.isPending ? <Skeleton className="h-40 w-full" /> : null}
        <section className="space-y-3">
          <h3 className="form-section-heading">{procedureStrings.definition}</h3>
          <p className="text-sm text-muted-foreground">{procedureStrings.definitionHelp}</p>
          <Label htmlFor="procedure-definition">{procedureStrings.definition}</Label>
          <textarea
            id="procedure-definition"
            aria-label={procedureStrings.definition}
            className="min-h-[30rem] w-full rounded-md border border-input bg-card p-3 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            spellCheck={false}
            value={definitionText}
            disabled={!isAdmin || (selectedId !== null && detail.isPending)}
            onChange={(event) => {
              setDefinitionOverride(event.target.value);
            }}
          />
          {detailData === undefined ? null : (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  aria-label={procedureStrings.enable}
                  className="size-4 accent-primary"
                  type="checkbox"
                  checked={detailData.enabled}
                  disabled={
                    !isAdmin ||
                    setEnabled.isPending ||
                    detailData.publishedVersion === null ||
                    dirty
                  }
                  onChange={(event) => {
                    setEnabled.mutate({
                      procedureId: detailData.id,
                      enabled: event.target.checked,
                    });
                  }}
                />
                {procedureStrings.enable}
              </label>
              <span className="text-xs text-muted-foreground">
                {detailData.publishedVersion === null
                  ? procedureStrings.draft
                  : procedureStrings.version(detailData.publishedVersion)}
                {detailData.draft === null
                  ? ''
                  : ' · ' +
                    procedureStrings.version(detailData.draft.version) +
                    ' ' +
                    procedureStrings.draft}
              </span>
            </div>
          )}
          <FormAlert message={setEnabled.error === null ? null : errorMessage(setEnabled.error)} />
        </section>

        <div className="flex flex-wrap gap-2 border-t pt-6">
          <Button type="submit" disabled={!isAdmin || busy || parsed?.success !== true}>
            {procedureStrings.save}
          </Button>
          {detailData?.draft === null || detailData === undefined ? null : (
            <Button
              type="button"
              variant="outline"
              disabled={!isAdmin || busy || dirty}
              onClick={() => {
                simulate.mutate(detailData.id);
              }}
            >
              {simulate.isPending ? procedureStrings.simulating : procedureStrings.runSimulations}
            </Button>
          )}
          {detailData?.draft === null || detailData === undefined ? null : (
            <ConfirmDialog
              trigger={
                <Button type="button" variant="outline" disabled={!isAdmin || busy || dirty}>
                  {publish.isPending ? procedureStrings.publishing : procedureStrings.publish}
                </Button>
              }
              title={procedureStrings.publishTitle(detailData.name)}
              description={procedureStrings.publishDescription}
              confirmLabel={procedureStrings.confirmPublish}
              error={null}
              pending={publish.isPending}
              onConfirm={(close) => {
                publish.mutate(detailData.id, { onSuccess: close });
              }}
            />
          )}
        </div>

        {simulate.data === undefined ? null : (
          <section aria-live="polite" className="space-y-2 border-t pt-6">
            <h3 className="form-section-heading">{procedureStrings.simulationReport}</h3>
            <p className="text-sm text-muted-foreground">
              {simulate.data.passed
                ? procedureStrings.simulationPassed
                : procedureStrings.simulationFailed}
            </p>
            <pre className="max-h-96 overflow-auto rounded-md border bg-muted/30 p-3 text-xs">
              {format(simulate.data)}
            </pre>
          </section>
        )}

        {detailData === undefined || detailData.versions.length === 0 ? null : (
          <section className="space-y-4 border-t pt-6">
            <h3 className="form-section-heading">{procedureStrings.versions}</h3>
            <ul className="space-y-2">
              {detailData.versions.map((version) => (
                <li
                  key={version.version}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
                >
                  <span className="text-sm">
                    {procedureStrings.version(version.version)} ·{' '}
                    {new Date(version.createdAt).toLocaleString()}
                  </span>
                  {version.version === detailData.publishedVersion ? null : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!isAdmin || busy}
                      onClick={() => {
                        restore.mutate({ procedureId: detailData.id, version: version.version });
                      }}
                    >
                      {procedureStrings.restore(version.version)}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="procedure-diff-from">{procedureStrings.diff} · from</Label>
                <select
                  id="procedure-diff-from"
                  className="min-h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
                  value={fromVersion ?? ''}
                  onChange={(event) => {
                    setFromVersion(event.target.value === '' ? null : Number(event.target.value));
                  }}
                >
                  <option value="">—</option>
                  {detailData.versions.map((version) => (
                    <option key={version.version} value={version.version}>
                      {procedureStrings.version(version.version)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="procedure-diff-to">{procedureStrings.diff} · to</Label>
                <select
                  id="procedure-diff-to"
                  className="min-h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
                  value={toVersion ?? ''}
                  onChange={(event) => {
                    setToVersion(event.target.value === '' ? null : Number(event.target.value));
                  }}
                >
                  <option value="">—</option>
                  {detailData.versions.map((version) => (
                    <option key={version.version} value={version.version}>
                      {procedureStrings.version(version.version)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {diff.data === undefined ? null : diff.data.changes.length === 0 ? (
              <p className="text-sm text-muted-foreground">{procedureStrings.noChanges}</p>
            ) : (
              <pre className="max-h-72 overflow-auto rounded-md border bg-muted/30 p-3 text-xs">
                {format(diff.data.changes)}
              </pre>
            )}
          </section>
        )}
      </form>
    </div>
  );
}
