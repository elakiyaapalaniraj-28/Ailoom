// SPDX-License-Identifier: AGPL-3.0-only
import { QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

// The components link through the router; tests render them outside a router, so `Link`
// becomes a plain anchor.
vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>();
  return {
    ...actual,
    Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
      <a href={to}>{children}</a>
    ),
  };
});

import { WorkspaceRoleProvider } from '@/components/role-gate';
import { strings } from '@/strings';
import { apiError, mockApi } from '@/test/fetch';
import { renderWithQuery } from '@/test/render';
import {
  type BotDto,
  type DocumentViewDto,
  type FreshnessItemDto,
  type FreshnessQuery,
  type Role,
  type SourceDetailDto,
  type SourceDto,
} from '@app/shared';

import { AddSourceDialog } from './components/add-source-dialog';
import { DocumentViewer } from './components/document-viewer';
import { FreshnessReport } from './components/freshness-report';
import { SourceStatus } from './components/source-status';
import { SourcesTable } from './components/sources-table';
import { WarningList } from './components/warning-list';

const WS = 'w1';
const BOT = 'b1';

const SOURCE: SourceDto = {
  id: 's1',
  botId: BOT,
  type: 'sitemap',
  title: 'Docs site',
  sourceUrl: 'https://docs.test',
  status: 'pending',
  error: null,
  pagesTotal: 10,
  pagesDone: 3,
  pagesFailed: 0,
  warningCount: 0,
  lastSyncedAt: null,
  recrawlInterval: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const DETAIL: SourceDetailDto = {
  ...SOURCE,
  documents: [
    {
      id: 'd1',
      url: null,
      title: 'Refund policy',
      status: 'active',
      warnings: ['truncated'],
      chunkCount: 2,
      lastSyncedAt: '2026-01-02T00:00:00.000Z',
      lastCheckedAt: null,
      unreachableSince: null,
    },
  ],
  nextCursor: null,
};

const DOCUMENT: DocumentViewDto = {
  document: {
    id: 'd1',
    botId: BOT,
    sourceId: 's1',
    url: null,
    title: 'Refund policy',
    status: 'active',
    lastCheckedAt: null,
    unreachableSince: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  currentVersion: {
    id: 'v1',
    content: '# Refunds',
    warnings: ['truncated'],
    createdAt: '2026-01-02T00:00:00.000Z',
  },
  chunks: [
    { ordinal: 1, headingPath: '# Refunds', content: 'Thirty days.', tokenCount: 12, metadata: {} },
    {
      ordinal: 2,
      headingPath: '# Refunds > Returns',
      content: 'Bring a receipt.',
      tokenCount: 9,
      metadata: {},
    },
  ],
};

function asRole(role: Role, ui: React.ReactElement): React.ReactElement {
  return <WorkspaceRoleProvider role={role}>{ui}</WorkspaceRoleProvider>;
}

describe('knowledge status', () => {
  it('shows a label per status and the page progress', () => {
    for (const [status, label] of Object.entries(strings.knowledge.statuses)) {
      const { unmount } = renderWithQuery(
        <SourceStatus status={status as SourceDto['status']} pagesDone={3} pagesTotal={10} />,
      );
      expect(screen.getByText(label)).toBeInTheDocument();
      unmount();
    }

    renderWithQuery(<SourceStatus status="processing" pagesDone={3} pagesTotal={10} />);
    expect(screen.getByText('3 of 10 pages')).toBeInTheDocument();
  });
});

describe('knowledge warnings', () => {
  it('renders every warning with its explanation and suggested fix', () => {
    renderWithQuery(<WarningList warnings={['js_rendered_suspected', 'pdf_no_text_layer']} />);
    expect(
      screen.getByText(strings.knowledge.warnings.js_rendered_suspected.title),
    ).toBeInTheDocument();
    expect(
      screen.getByText(strings.knowledge.warnings.js_rendered_suspected.fix),
    ).toBeInTheDocument();
    expect(
      screen.getByText(strings.knowledge.warnings.pdf_no_text_layer.title),
    ).toBeInTheDocument();
    expect(screen.getByText(strings.knowledge.warnings.pdf_no_text_layer.fix)).toBeInTheDocument();
  });
});

describe('sources table', () => {
  const sourcesPath = `GET /api/v1/workspaces/${WS}/bots/${BOT}/sources`;

  it('filters both layouts locally and preserves the original order', async () => {
    const statuses: SourceDto['status'][] = [
      'ready',
      'processing',
      'pending',
      'failed',
      'deleting',
    ];
    const sources = statuses.map((status) => ({ ...SOURCE, id: status, title: status, status }));
    const calls = mockApi({ [sourcesPath]: [200, sources] });
    renderWithQuery(asRole('agent', <SourcesTable workspaceId={WS} botId={BOT} />));

    const filter = await screen.findByRole('combobox', { name: strings.knowledge.status });
    const titles = (role: 'list' | 'table') =>
      within(screen.getByRole(role))
        .getAllByRole('link')
        .map((link) => link.textContent);
    expect(filter).toHaveDisplayValue(strings.knowledge.allStatuses);
    expect(titles('list')).toEqual(statuses);
    expect(titles('table')).toEqual(statuses);

    for (const status of statuses) {
      await userEvent.selectOptions(filter, strings.knowledge.statuses[status]);
      expect(titles('list')).toEqual([status]);
      expect(titles('table')).toEqual([status]);
    }
    expect(calls).toHaveLength(1);
    expect(screen.queryByRole('button', { name: strings.knowledge.delete })).toBeNull();
  });

  it('resets an unmatched filter without fetching again', async () => {
    const calls = mockApi({ [sourcesPath]: [200, [SOURCE]] });
    renderWithQuery(asRole('admin', <SourcesTable workspaceId={WS} botId={BOT} />));
    const filter = await screen.findByRole('combobox');
    await userEvent.selectOptions(filter, 'failed');
    expect(screen.getByText(strings.knowledge.noMatches)).toBeInTheDocument();
    expect(screen.queryByText(strings.knowledge.empty)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: strings.knowledge.resetFilter }));
    expect(filter).toHaveDisplayValue(strings.knowledge.allStatuses);
    expect(screen.getAllByRole('link', { name: SOURCE.title })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: strings.knowledge.resync })).toHaveLength(2);
    expect(calls).toHaveLength(1);
  });

  it('keeps the original empty state when there are no sources', async () => {
    mockApi({ [sourcesPath]: [200, []] });
    renderWithQuery(asRole('admin', <SourcesTable workspaceId={WS} botId={BOT} />));
    expect(await screen.findByText(strings.knowledge.empty)).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('lets an admin resync and delete, with a confirmation', async () => {
    mockApi({ [sourcesPath]: [200, [SOURCE]] });
    renderWithQuery(asRole('admin', <SourcesTable workspaceId={WS} botId={BOT} />));

    expect(await screen.findAllByText('Docs site')).toHaveLength(2);
    await userEvent.click(screen.getAllByRole('button', { name: strings.knowledge.delete })[0]!);
    expect(await screen.findByText(strings.knowledge.deleteTitle)).toBeInTheDocument();
  });

  it('shows agents the list without change controls', async () => {
    mockApi({ [sourcesPath]: [200, [SOURCE]] });
    renderWithQuery(asRole('agent', <SourcesTable workspaceId={WS} botId={BOT} />));

    expect(await screen.findAllByText('Docs site')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: strings.knowledge.delete })).toBeNull();
    expect(screen.queryByRole('button', { name: strings.knowledge.resync })).toBeNull();
    expect(screen.getByText(strings.knowledge.agentsReadOnly)).toBeInTheDocument();
  });

  it('refreshes a row when the workspace event invalidates its query', async () => {
    let calls = 0;
    mockApi({
      [sourcesPath]: () => {
        calls += 1;
        return [200, [calls === 1 ? SOURCE : { ...SOURCE, status: 'ready', pagesDone: 10 }]];
      },
    });
    const { queryClient } = renderWithQuery(
      asRole('admin', <SourcesTable workspaceId={WS} botId={BOT} />),
    );

    const filter = await screen.findByRole('combobox');
    await userEvent.selectOptions(filter, 'ready');
    expect(screen.getByText(strings.knowledge.noMatches)).toBeInTheDocument();
    // What `connectWorkspaceEvents` does for a `source.updated` event.
    await queryClient.invalidateQueries({ queryKey: ['workspaces', WS, 'sources', BOT] });
    await waitFor(() => {
      expect(screen.getAllByRole('link', { name: SOURCE.title })).toHaveLength(2);
      expect(filter).toHaveValue('ready');
      expect(
        within(screen.getByRole('table')).getByText(strings.knowledge.statuses.ready),
      ).toBeInTheDocument();
    });
  });
});

describe('add source dialog', () => {
  const sourcesPath = `GET /api/v1/workspaces/${WS}/bots/${BOT}/sources`;

  it('rejects a non-http URL before sending anything', async () => {
    const calls = mockApi({ [sourcesPath]: [200, [SOURCE]] });
    renderWithQuery(asRole('admin', <AddSourceDialog workspaceId={WS} botId={BOT} />));

    await userEvent.click(screen.getByRole('button', { name: strings.knowledge.addSource }));
    await userEvent.type(screen.getByLabelText(strings.knowledge.urlLabel), 'ftp://docs.test');
    await userEvent.click(screen.getByRole('button', { name: strings.knowledge.addSourceAction }));

    expect(await screen.findByText(strings.knowledge.urlInvalid)).toBeInTheDocument();
    expect(calls.filter((call) => call.method === 'POST')).toEqual([]);
  });

  it('rejects text over 200 KB client-side', async () => {
    const calls = mockApi({ [sourcesPath]: [200, [SOURCE]] });
    renderWithQuery(asRole('admin', <AddSourceDialog workspaceId={WS} botId={BOT} />));

    await userEvent.click(screen.getByRole('button', { name: strings.knowledge.addSource }));
    await userEvent.selectOptions(screen.getByLabelText(strings.knowledge.mode), 'text');
    await userEvent.type(screen.getByLabelText(strings.knowledge.titleLabel), 'Huge');
    await userEvent.click(screen.getByLabelText(strings.knowledge.textLabel));
    await userEvent.paste('a'.repeat(200 * 1024 + 1));
    await userEvent.click(screen.getByRole('button', { name: strings.knowledge.addSourceAction }));

    expect(await screen.findByText(strings.knowledge.textTooLarge)).toBeInTheDocument();
    expect(calls.filter((call) => call.method === 'POST')).toEqual([]);
  });

  it('rejects a file over the upload limit before sending', async () => {
    const calls = mockApi({ [sourcesPath]: [200, [SOURCE]] });
    renderWithQuery(asRole('admin', <AddSourceDialog workspaceId={WS} botId={BOT} />));

    await userEvent.click(screen.getByRole('button', { name: strings.knowledge.addSource }));
    await userEvent.selectOptions(screen.getByLabelText(strings.knowledge.mode), 'file');
    const file = new File(['x'], 'manual.pdf', { type: 'application/pdf' });
    Object.defineProperty(file, 'size', { value: 21 * 1024 * 1024 });
    await userEvent.upload(screen.getByLabelText(strings.knowledge.fileLabel), file);
    await userEvent.click(screen.getByRole('button', { name: strings.knowledge.addSourceAction }));

    expect(await screen.findByText(/Files are limited to 20 MB/)).toBeInTheDocument();
    expect(calls.filter((call) => call.method === 'POST')).toEqual([]);
  });
});

describe('document viewer', () => {
  it('shows heading paths and token counts for every chunk', async () => {
    mockApi({
      [`GET /api/v1/workspaces/${WS}/bots/${BOT}/documents/d1`]: [200, DOCUMENT],
    });
    renderWithQuery(
      asRole('agent', <DocumentViewer workspaceId={WS} botId={BOT} documentId="d1" />),
    );

    expect(await screen.findByText('Thirty days.')).toBeInTheDocument();
    const first = screen.getByText('Thirty days.').closest('li');
    expect(first).not.toBeNull();
    expect(within(first as HTMLElement).getByText(/Heading: # Refunds/)).toBeInTheDocument();
    expect(within(first as HTMLElement).getByText('12 tokens')).toBeInTheDocument();
    expect(screen.getByText('Bring a receipt.')).toBeInTheDocument();
    expect(screen.getByText(strings.knowledge.warnings.truncated.title)).toBeInTheDocument();
  });
});

describe('source detail', () => {
  const sourcePath = `GET /api/v1/workspaces/${WS}/bots/${BOT}/sources/s1`;

  it('links each document to its viewer', async () => {
    mockApi({
      [sourcePath]: [200, DETAIL],
    });
    const { SourceDetail } = await import('./components/source-detail');
    renderWithQuery(asRole('agent', <SourceDetail workspaceId={WS} botId={BOT} sourceId="s1" />));

    expect(await screen.findByText('Refund policy')).toBeInTheDocument();
    expect(screen.getByText('2 chunks')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.knowledge.loadMore })).toBeNull();
  });

  it('paginates documents with Load more and hides the button at end of list', async () => {
    const baseDoc = DETAIL.documents[0] ?? {
      id: 'd1',
      url: null,
      title: 'Refund policy',
      status: 'active' as const,
      warnings: [],
      chunkCount: 2,
      lastSyncedAt: '2026-01-02T00:00:00.000Z',
      lastCheckedAt: null,
      unreachableSince: null,
    };
    const page1: SourceDetailDto = {
      ...DETAIL,
      documents: [
        { ...baseDoc, id: 'd1', title: 'Doc page 1-A' },
        { ...baseDoc, id: 'd2', title: 'Doc page 1-B' },
      ],
      nextCursor: 'cursor-1',
    };
    const page2: SourceDetailDto = {
      ...DETAIL,
      documents: [{ ...baseDoc, id: 'd3', title: 'Doc page 2-A' }],
      nextCursor: null,
    };
    const calls = mockApi({
      [sourcePath]: (call) => (call.url.includes('cursor=cursor-1') ? [200, page2] : [200, page1]),
    });
    const { SourceDetail } = await import('./components/source-detail');
    renderWithQuery(asRole('agent', <SourceDetail workspaceId={WS} botId={BOT} sourceId="s1" />));

    expect(await screen.findByText('Doc page 1-A')).toBeInTheDocument();
    expect(screen.getByText('Doc page 1-B')).toBeInTheDocument();

    const loadMore = screen.getByRole('button', { name: strings.knowledge.loadMore });
    await userEvent.click(loadMore);

    expect(await screen.findByText('Doc page 2-A')).toBeInTheDocument();
    const links = within(screen.getByRole('list'))
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(links).toEqual(['Doc page 1-A', 'Doc page 1-B', 'Doc page 2-A']);
    expect(screen.queryByRole('button', { name: strings.knowledge.loadMore })).toBeNull();
    expect(calls.map((c) => c.url)).toEqual([
      `/api/v1/workspaces/${WS}/bots/${BOT}/sources/s1`,
      `/api/v1/workspaces/${WS}/bots/${BOT}/sources/s1?cursor=cursor-1`,
    ]);
  });

  it('keeps rendered documents visible on page error and retries', async () => {
    const baseDoc = DETAIL.documents[0] ?? {
      id: 'd1',
      url: null,
      title: 'Refund policy',
      status: 'active' as const,
      warnings: [],
      chunkCount: 2,
      lastSyncedAt: '2026-01-02T00:00:00.000Z',
      lastCheckedAt: null,
      unreachableSince: null,
    };
    const page1: SourceDetailDto = {
      ...DETAIL,
      documents: [{ ...baseDoc, id: 'd1', title: 'Doc page 1' }],
      nextCursor: 'cursor-1',
    };
    const page2: SourceDetailDto = {
      ...DETAIL,
      documents: [{ ...baseDoc, id: 'd2', title: 'Doc page 2' }],
      nextCursor: null,
    };
    let nextAttempts = 0;
    mockApi({
      [sourcePath]: (call) => {
        if (!call.url.includes('cursor=cursor-1')) return [200, page1];
        nextAttempts += 1;
        return nextAttempts === 1 ? [500, apiError('internal_error')] : [200, page2];
      },
    });
    const { SourceDetail } = await import('./components/source-detail');
    renderWithQuery(asRole('agent', <SourceDetail workspaceId={WS} botId={BOT} sourceId="s1" />));

    expect(await screen.findByText('Doc page 1')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings.knowledge.loadMore }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Doc page 1')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: strings.knowledge.retry }));
    expect(await screen.findByText('Doc page 2')).toBeInTheDocument();
    expect(screen.getByText('Doc page 1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.knowledge.retry })).toBeNull();
  });

  it('does not append results from a previous source or workspace when props change', async () => {
    const baseDoc = DETAIL.documents[0] ?? {
      id: 'd1',
      url: null,
      title: 'Refund policy',
      status: 'active' as const,
      warnings: [],
      chunkCount: 2,
      lastSyncedAt: '2026-01-02T00:00:00.000Z',
      lastCheckedAt: null,
      unreachableSince: null,
    };
    const s1Page1: SourceDetailDto = {
      ...DETAIL,
      id: 's1',
      title: 'Source One',
      documents: [{ ...baseDoc, id: 'd1', title: 'Source One Doc' }],
      nextCursor: 'cursor-s1',
    };
    const s2Page1: SourceDetailDto = {
      ...DETAIL,
      id: 's2',
      title: 'Source Two',
      documents: [{ ...baseDoc, id: 'd2', title: 'Source Two Doc' }],
      nextCursor: null,
    };
    mockApi({
      [`GET /api/v1/workspaces/${WS}/bots/${BOT}/sources/s1`]: [200, s1Page1],
      [`GET /api/v1/workspaces/${WS}/bots/${BOT}/sources/s2`]: [200, s2Page1],
    });
    const { SourceDetail } = await import('./components/source-detail');
    const { rerender, queryClient } = renderWithQuery(
      asRole('agent', <SourceDetail workspaceId={WS} botId={BOT} sourceId="s1" />),
    );

    expect(await screen.findByText('Source One Doc')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings.knowledge.loadMore })).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        {asRole('agent', <SourceDetail workspaceId={WS} botId={BOT} sourceId="s2" />)}
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Source Two Doc')).toBeInTheDocument();
    expect(screen.queryByText('Source One Doc')).toBeNull();
    expect(screen.queryByRole('button', { name: strings.knowledge.loadMore })).toBeNull();
  });
});

describe('freshness report', () => {
  const botsPath = `GET /api/v1/workspaces/${WS}/bots`;
  const freshnessPath = `GET /api/v1/workspaces/${WS}/knowledge/freshness`;
  const BOT_UUID_1 = '11111111-1111-4111-8111-111111111111';
  const BOT_UUID_2 = '22222222-2222-4222-8222-222222222222';
  const SOURCE_UUID = '33333333-3333-4333-8333-333333333333';

  const makeBot = (id: string, name: string): BotDto => ({
    id,
    name,
    publicKey: `pk_test_${id.slice(0, 4)}`,
    allowedOrigins: [],
    allowAttachments: false,
    chatCredentialId: 'c1',
    chatModel: 'mock-chat',
    fallbackChatCredentialId: null,
    fallbackChatModel: null,
    embeddingCredentialId: 'c2',
    embeddingModel: 'mock-embed',
    embeddingDim: 384,
    pendingEmbeddingModel: null,
    lastError: null,
    activePromptVersionId: 'v1',
    evalGate: null,
    retrievalThreshold: 0.35,
    retrievalMode: 'vector',
    rerankingEnabled: false,
    queryRewritingEnabled: false,
    answerVerificationEnabled: false,
    piiRedactionCategories: [],
    noAnswerBehavior: 'offer_handoff',
    handoffEnabled: true,
    csatEnabled: true,
    automaticHandoffSummaries: false,
    suggestedRepliesEnabled: false,
    agentAssistEnabled: false,
    temperature: 0.2,
    maxOutputTokens: 600,
    monthlySpendCapUsd: null,
    requireChallenge: false,
    allowedLinkDomains: [],
    handoffPhrases: null,
    fallbackMessage: 'No answer.',
    handoffMessage: 'We will reply.',
    appearance: {
      displayName: name,
      themeColor: '#2563eb',
      position: 'right',
      welcomeMessage: 'Hi',
      avatarUrl: null,
      privacyUrl: null,
    },
    widgetInteractions: { cards: [], quickReplies: [], form: null },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });

  const makeItem = (
    id: string,
    title: string,
    botId = BOT_UUID_1,
    status: FreshnessItemDto['status'] = 'active',
  ): FreshnessItemDto => ({
    documentId: id,
    sourceId: SOURCE_UUID,
    botId,
    title,
    url: `https://docs.test/${id}`,
    status,
    lastCheckedAt: '2026-01-02T00:00:00.000Z',
    lastChangedAt: null,
    unreachableSince: null,
  });

  it('reports combined age and bot filter values to the parent', async () => {
    const onChange = vi.fn();
    mockApi({
      [botsPath]: [200, [makeBot(BOT_UUID_1, 'Support Bot'), makeBot(BOT_UUID_2, 'Sales Bot')]],
      [freshnessPath]: [200, { data: [], nextCursor: null }],
    });

    const { rerender, queryClient } = renderWithQuery(
      <FreshnessReport
        workspaceId={WS}
        filters={{ days: 90, status: 'all' }}
        onChange={onChange}
      />,
    );

    const daysSelect = await screen.findByRole('combobox', {
      name: strings.knowledge.freshness.days,
    });

    expect(screen.getByText(strings.knowledge.freshness.empty)).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();

    await userEvent.selectOptions(daysSelect, '30');
    expect(onChange).toHaveBeenLastCalledWith({ days: 30, status: 'all' });

    rerender(
      <QueryClientProvider client={queryClient}>
        <FreshnessReport
          workspaceId={WS}
          filters={{ days: 30, status: 'all' }}
          onChange={onChange}
        />
      </QueryClientProvider>,
    );

    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: strings.knowledge.freshness.bot }),
      BOT_UUID_2,
    );
    expect(onChange).toHaveBeenLastCalledWith({ days: 30, status: 'all', botId: BOT_UUID_2 });

    rerender(
      <QueryClientProvider client={queryClient}>
        <FreshnessReport
          workspaceId={WS}
          filters={{ days: 30, status: 'all', botId: BOT_UUID_2 }}
          onChange={onChange}
        />
      </QueryClientProvider>,
    );
    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: strings.knowledge.freshness.bot }),
      '',
    );
    expect(onChange).toHaveBeenLastCalledWith({ days: 30, status: 'all' });

    rerender(
      <QueryClientProvider client={queryClient}>
        <FreshnessReport
          workspaceId={WS}
          filters={{ days: 30, status: 'all' }}
          onChange={onChange}
        />
      </QueryClientProvider>,
    );

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: strings.knowledge.freshness.status }),
      'removed',
    );
    expect(onChange).toHaveBeenLastCalledWith({ days: 30, status: 'removed' });
  });

  it('shows a filter-specific empty message when a status has no matches', async () => {
    mockApi({
      [botsPath]: [200, [makeBot(BOT_UUID_1, 'Support Bot')]],
      [freshnessPath]: [200, { data: [], nextCursor: null }],
    });

    renderWithQuery(
      <FreshnessReport
        workspaceId={WS}
        filters={{ days: 90, status: 'removed' }}
        onChange={vi.fn()}
      />,
    );

    expect(await screen.findByText(strings.knowledge.freshness.noMatches)).toBeInTheDocument();
    expect(screen.queryByText(strings.knowledge.freshness.empty)).not.toBeInTheDocument();
  });

  it('paginates with cursor, disables button while fetching, and hides it at end of list', async () => {
    const doc1 = makeItem('44444444-4444-4444-8444-444444444441', 'Stale doc one');
    const doc2 = makeItem('44444444-4444-4444-8444-444444444442', 'Stale doc two');
    const requestedUrls: string[] = [];
    let resolveSecondPage: ((response: Response) => void) | undefined;

    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        requestedUrls.push(url);
        if (url.endsWith(`/bots`)) {
          return Promise.resolve(
            new Response(JSON.stringify([makeBot(BOT_UUID_1, 'Support Bot')]), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        if (url.includes('cursor=next-cursor-1')) {
          return new Promise<Response>((resolve) => {
            resolveSecondPage = resolve;
          });
        }
        return Promise.resolve(
          new Response(JSON.stringify({ data: [doc1], nextCursor: 'next-cursor-1' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }),
    );

    renderWithQuery(
      <FreshnessReport workspaceId={WS} filters={{ days: 90, status: 'all' }} onChange={vi.fn()} />,
    );

    expect(await screen.findByText('Stale doc one')).toBeInTheDocument();
    expect(screen.queryByText(strings.knowledge.freshness.empty)).toBeNull();

    const loadMore = screen.getByRole('button', { name: strings.knowledge.freshness.loadMore });
    await userEvent.click(loadMore);

    await waitFor(() => {
      const loadingBtn = screen.getByRole('button', {
        name: strings.knowledge.freshness.loadingMore,
      });
      expect(loadingBtn).toBeDisabled();
    });

    resolveSecondPage?.(
      new Response(JSON.stringify({ data: [doc2], nextCursor: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    expect(await screen.findByText('Stale doc two')).toBeInTheDocument();
    expect(screen.getByText('Stale doc one')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.knowledge.freshness.loadMore })).toBeNull();
    expect(
      screen.queryByRole('button', { name: strings.knowledge.freshness.loadingMore }),
    ).toBeNull();
    expect(requestedUrls.filter((u) => u.includes('/knowledge/freshness'))).toEqual([
      `/api/v1/workspaces/${WS}/knowledge/freshness?days=90&status=all`,
      `/api/v1/workspaces/${WS}/knowledge/freshness?days=90&status=all&cursor=next-cursor-1`,
    ]);
  });

  it('starts a fresh first page when status changes after loading another page', async () => {
    const firstPageItem = makeItem(
      '44444444-4444-4444-8444-444444444451',
      'All status page one',
      BOT_UUID_1,
      'unreachable',
    );
    const secondPageItem = makeItem(
      '44444444-4444-4444-8444-444444444452',
      'All status page two',
      BOT_UUID_1,
      'removed',
    );
    const staleItem = makeItem(
      '44444444-4444-4444-8444-444444444453',
      'Stale filter result',
      BOT_UUID_1,
      'active',
    );
    const requestedUrls: string[] = [];
    let currentFilters: FreshnessQuery = { days: 90, status: 'all' };
    const onChange = vi.fn((filters: FreshnessQuery) => {
      currentFilters = filters;
    });

    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        requestedUrls.push(url);
        if (url.endsWith(`/bots`)) {
          return Promise.resolve(
            new Response(JSON.stringify([makeBot(BOT_UUID_1, 'Support Bot')]), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }

        const requestUrl = new URL(url, 'http://localhost');
        const status = requestUrl.searchParams.get('status');
        if (status === 'stale') {
          return Promise.resolve(
            new Response(JSON.stringify({ data: [staleItem], nextCursor: null }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        if (requestUrl.searchParams.has('cursor')) {
          return Promise.resolve(
            new Response(JSON.stringify({ data: [secondPageItem], nextCursor: null }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify({ data: [firstPageItem], nextCursor: 'all-page-two' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }),
    );

    const { rerender, queryClient } = renderWithQuery(
      <FreshnessReport workspaceId={WS} filters={currentFilters} onChange={onChange} />,
    );

    expect(await screen.findByText('All status page one')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: strings.knowledge.freshness.loadMore }),
    );
    expect(await screen.findByText('All status page two')).toBeInTheDocument();

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: strings.knowledge.freshness.status }),
      'stale',
    );
    expect(onChange).toHaveBeenLastCalledWith({ days: 90, status: 'stale' });

    rerender(
      <QueryClientProvider client={queryClient}>
        <FreshnessReport workspaceId={WS} filters={currentFilters} onChange={onChange} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Stale filter result')).toBeInTheDocument();
    expect(screen.queryByText('All status page one')).not.toBeInTheDocument();
    expect(screen.queryByText('All status page two')).not.toBeInTheDocument();
    expect(requestedUrls.filter((url) => url.includes('/knowledge/freshness'))).toEqual([
      `/api/v1/workspaces/${WS}/knowledge/freshness?days=90&status=all`,
      `/api/v1/workspaces/${WS}/knowledge/freshness?days=90&status=all&cursor=all-page-two`,
      `/api/v1/workspaces/${WS}/knowledge/freshness?days=90&status=stale`,
    ]);
  });
});

describe('freshness report retry', () => {
  const FRESHNESS_ITEM = {
    documentId: '11111111-1111-4111-8111-111111111111',
    sourceId: '22222222-2222-4222-8222-222222222222',
    botId: '33333333-3333-4333-8333-333333333333',
    title: 'Refund policy',
    url: null,
    status: 'active',
    lastCheckedAt: '2026-01-02T00:00:00.000Z',
    lastChangedAt: '2026-01-03T00:00:00.000Z',
    unreachableSince: null,
  };

  it('keeps retry available after repeated failures and recovers', async () => {
    let attempts = 0;
    const calls = mockApi({
      [`GET /api/v1/workspaces/${WS}/bots`]: [200, []],
      [`GET /api/v1/workspaces/${WS}/knowledge/freshness`]: () => {
        attempts += 1;
        if (attempts < 3) return [503, apiError('freshness_failed')];
        return [200, { data: [FRESHNESS_ITEM], nextCursor: null }];
      },
    });
    renderWithQuery(
      <FreshnessReport
        workspaceId={WS}
        filters={{ days: 30, status: 'all' }}
        onChange={() => undefined}
      />,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(strings.app.genericError);
    await userEvent.click(screen.getByRole('button', { name: strings.knowledge.freshness.retry }));
    await waitFor(() => {
      expect(calls.filter((call) => call.url.includes('freshness'))).toHaveLength(2);
      expect(screen.getByRole('alert')).toHaveTextContent(strings.app.genericError);
      expect(screen.getByRole('button', { name: strings.knowledge.freshness.retry })).toBeEnabled();
    });

    await userEvent.click(screen.getByRole('button', { name: strings.knowledge.freshness.retry }));

    expect(await screen.findByText('Refund policy')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(calls.filter((call) => call.url.includes('freshness'))).toHaveLength(3);
  });
});
