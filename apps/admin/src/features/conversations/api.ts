// SPDX-License-Identifier: AGPL-3.0-only
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { api } from '@/lib/api-client';
import {
  type AdminMessage,
  type ConversationAiArtifact,
  conversationAiArtifactSchema,
  suggestedReplyArtifactSchema,
  adminMessageSchema,
  type ConversationCounts,
  conversationCountsSchema,
  type ConversationDetail,
  type VisitorBlockRequest,
  type VisitorBlockStatus,
  type CustomerUpload,
  customerUploadSchema,
  type ConversationListItem,
  conversationDetailSchema,
  conversationListItemSchema,
  conversationPriorityResponseSchema,
  conversationAssignmentResponseSchema,
  conversationStatusResponseSchema,
  conversationTagsRequestSchema,
  conversationTagsResponseSchema,
  visitorBlockRequestSchema,
  visitorBlockStatusSchema,
  type InternalNote,
  internalNoteSchema,
  type ReviewAnswerRequest,
  reviewAnswerResponseSchema,
  procedureRunDtoSchema,
  type ProcedureRunDto,
} from '@app/shared';

export interface InboxFilters {
  botId?: string | undefined;
  status?: string | undefined;
  assignedTo?: string | undefined;
  priority?: string | undefined;
  tag?: string | undefined;
  hasAttachments?: 'true' | 'false' | undefined;
  q?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
}

const conversationsKey = (workspaceId: string, filters: InboxFilters) =>
  ['workspaces', workspaceId, 'conversations', filters] as const;
const countsKey = (workspaceId: string) =>
  ['workspaces', workspaceId, 'conversations', 'counts'] as const;
const conversationKey = (workspaceId: string, conversationId: string) =>
  ['workspaces', workspaceId, 'conversation', conversationId] as const;

function queryString(filters: InboxFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const text = params.toString();
  return text === '' ? '' : `?${text}`;
}

export function conversationExportUrl(workspaceId: string, filters: InboxFilters): string {
  const exportFilters = Object.fromEntries(
    Object.entries(filters).filter(([key]) => key !== 'cursor' && key !== 'limit'),
  ) as InboxFilters;
  return `/api/v1/workspaces/${workspaceId}/conversations/export${queryString(exportFilters)}`;
}

function path(workspaceId: string, conversationId: string, action?: string): string {
  return `/v1/workspaces/${workspaceId}/conversations/${conversationId}${action === undefined ? '' : `/${action}`}`;
}

export function useConversations(workspaceId: string, filters: InboxFilters) {
  return useQuery({
    queryKey: conversationsKey(workspaceId, filters),
    queryFn: () =>
      api(`/v1/workspaces/${workspaceId}/conversations${queryString(filters)}`, {
        schema: z.object({
          data: z.array(conversationListItemSchema),
          nextCursor: z.string().nullable(),
        }),
      }),
  });
}

export function useConversationCounts(workspaceId: string) {
  return useQuery({
    queryKey: countsKey(workspaceId),
    queryFn: () =>
      api(`/v1/workspaces/${workspaceId}/conversations/counts`, {
        schema: conversationCountsSchema,
      }),
  });
}

export function useSetConversationTags(workspaceId: string, conversationId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (tags: string[]) =>
      api(`${path(workspaceId, conversationId)}/tags`, {
        method: 'PATCH',
        body: conversationTagsRequestSchema.parse({ tags }),
        schema: conversationTagsResponseSchema,
      }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: conversationKey(workspaceId, conversationId) }),
        client.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'conversations'] }),
      ]);
    },
  });
}

export function useSetVisitorBlock(workspaceId: string, conversationId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: VisitorBlockRequest): Promise<VisitorBlockStatus> =>
      api(path(workspaceId, conversationId, 'visitor-blocks'), {
        method: 'PATCH',
        body: visitorBlockRequestSchema.parse(body),
        schema: visitorBlockStatusSchema,
      }),
    onSuccess: async (visitorBlocks) => {
      client.setQueryData<ConversationDetail>(
        conversationKey(workspaceId, conversationId),
        (current) => (current === undefined ? current : { ...current, visitorBlocks }),
      );
      await client.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'conversations'] });
    },
  });
}

export function useDeleteContactData(workspaceId: string, contactId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api(`/v1/workspaces/${workspaceId}/contacts/${contactId}`, {
        method: 'DELETE',
        schema: z.void(),
      }),
    onSuccess: async () => {
      client.removeQueries({ queryKey: ['workspaces', workspaceId, 'conversation'] });
      await client.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'conversations'] });
    },
  });
}
export function fetchConversation(
  workspaceId: string,
  conversationId: string,
): Promise<ConversationDetail> {
  return api(path(workspaceId, conversationId), { schema: conversationDetailSchema });
}

export function useConversation(workspaceId: string, conversationId: string, enabled = true) {
  return useQuery({
    queryKey: conversationKey(workspaceId, conversationId),
    enabled,
    queryFn: () => fetchConversation(workspaceId, conversationId),
    refetchInterval: (query) => {
      const state = query.state.data?.handoffSummary?.state;
      return state === 'queued' || state === 'running' ? 1500 : false;
    },
  });
}

const procedureRunsKey = (workspaceId: string, conversationId: string) =>
  ['workspaces', workspaceId, 'procedure-runs', conversationId] as const;

export function useProcedureRuns(workspaceId: string, conversationId: string, enabled: boolean) {
  return useQuery({
    queryKey: procedureRunsKey(workspaceId, conversationId),
    enabled,
    queryFn: () =>
      api(
        `/v1/workspaces/${workspaceId}/procedure-runs?conversationId=${encodeURIComponent(conversationId)}`,
        { schema: z.array(procedureRunDtoSchema) },
      ),
  });
}

export function useProcedureRunAction(workspaceId: string, conversationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      runId: string;
      action: 'pause' | 'resume' | 'cancel' | 'complete' | 'approval';
      approved?: boolean;
    }): Promise<ProcedureRunDto> =>
      api(`/v1/workspaces/${workspaceId}/procedure-runs/${input.runId}/${input.action}`, {
        method: input.action === 'approval' ? 'PATCH' : 'POST',
        ...(input.action === 'approval'
          ? { body: { approved: input.approved === true } }
          : input.action === 'cancel'
            ? { body: { reason: 'agent_cancelled' } }
            : {}),
        schema: procedureRunDtoSchema,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: procedureRunsKey(workspaceId, conversationId) }),
        queryClient.invalidateQueries({ queryKey: conversationKey(workspaceId, conversationId) }),
        queryClient.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'conversations'] }),
      ]);
    },
  });
}

export function useRegenerateHandoffSummary(workspaceId: string, conversationId: string) {
  const invalidate = useInvalidateConversation(workspaceId, conversationId);
  return useMutation({
    mutationFn: () =>
      api(`${path(workspaceId, conversationId)}/agent-assist/handoff-summary`, {
        method: 'POST',
        schema: conversationAiArtifactSchema,
      }),
    onSuccess: invalidate,
  });
}

export function useSuggestReply(workspaceId: string, conversationId: string) {
  return useMutation({
    mutationFn: () =>
      api(`${path(workspaceId, conversationId)}/agent-assist/suggested-reply`, {
        method: 'POST',
        body: { idempotencyKey: crypto.randomUUID() },
        schema: suggestedReplyArtifactSchema,
      }),
  });
}

const internalNotesKey = (workspaceId: string, conversationId: string) =>
  ['workspaces', workspaceId, 'internal-notes', conversationId] as const;

export function useInternalNotes(workspaceId: string, conversationId: string) {
  return useQuery({
    queryKey: internalNotesKey(workspaceId, conversationId),
    queryFn: () =>
      api(`${path(workspaceId, conversationId)}/internal-notes`, {
        schema: z.array(internalNoteSchema),
      }),
  });
}

function useNoteMutation<TInput>(
  workspaceId: string,
  conversationId: string,
  mutationFn: (input: TInput) => Promise<InternalNote>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: internalNotesKey(workspaceId, conversationId),
      });
    },
  });
}

export function useCreateInternalNote(workspaceId: string, conversationId: string) {
  return useNoteMutation(workspaceId, conversationId, (input: { body: string }) =>
    api(`${path(workspaceId, conversationId)}/internal-notes`, {
      method: 'POST',
      body: input,
      schema: internalNoteSchema,
    }),
  );
}

export function useUpdateInternalNote(workspaceId: string, conversationId: string) {
  return useNoteMutation(
    workspaceId,
    conversationId,
    ({ noteId, ...input }: { noteId: string; body: string; expectedVersion: number }) =>
      api(`${path(workspaceId, conversationId)}/internal-notes/${noteId}`, {
        method: 'PATCH',
        body: input,
        schema: internalNoteSchema,
      }),
  );
}

export function useDeleteInternalNote(workspaceId: string, conversationId: string) {
  return useNoteMutation(
    workspaceId,
    conversationId,
    ({ noteId, ...input }: { noteId: string; expectedVersion: number }) =>
      api(`${path(workspaceId, conversationId)}/internal-notes/${noteId}`, {
        method: 'DELETE',
        body: input,
        schema: internalNoteSchema,
      }),
  );
}

function useInvalidateConversation(workspaceId: string, conversationId: string) {
  const queryClient = useQueryClient();
  return async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: conversationKey(workspaceId, conversationId) }),
      queryClient.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'conversations'] }),
    ]);
  };
}

export function useSendAgentMessage(workspaceId: string, conversationId: string) {
  const invalidate = useInvalidateConversation(workspaceId, conversationId);
  return useMutation({
    mutationFn: (content: string) =>
      api(path(workspaceId, conversationId, 'messages'), {
        method: 'POST',
        body: { content },
        schema: adminMessageSchema,
      }),
    onSuccess: invalidate,
  });
}

export function useSetAgentTyping(workspaceId: string, conversationId: string) {
  return useMutation({
    mutationFn: (active: boolean) =>
      api(path(workspaceId, conversationId, 'typing'), {
        method: 'POST',
        body: { active },
        schema: z.object({ active: z.boolean(), expiresAt: z.string().nullable() }),
      }),
  });
}

export function useUploadAgentFile(workspaceId: string, conversationId: string) {
  const invalidate = useInvalidateConversation(workspaceId, conversationId);
  return useMutation({
    mutationFn: (file: File): Promise<CustomerUpload> => {
      const form = new FormData();
      form.append('file', file, file.name);
      return api(`${path(workspaceId, conversationId)}/uploads`, {
        method: 'POST',
        body: form,
        schema: customerUploadSchema,
      });
    },
    onSuccess: invalidate,
  });
}

export function useReviewAnswer(workspaceId: string, conversationId: string, messageId: string) {
  const invalidate = useInvalidateConversation(workspaceId, conversationId);
  return useMutation({
    mutationFn: (input: ReviewAnswerRequest) =>
      api(`${path(workspaceId, conversationId)}/messages/${messageId}/review`, {
        method: 'POST',
        body: input,
        schema: reviewAnswerResponseSchema,
      }),
    onSuccess: invalidate,
  });
}

function useStatusAction(
  workspaceId: string,
  conversationId: string,
  action: 'takeover' | 'handback' | 'close',
) {
  const invalidate = useInvalidateConversation(workspaceId, conversationId);
  return useMutation({
    mutationFn: () =>
      api(path(workspaceId, conversationId, action), {
        method: 'POST',
        schema: conversationStatusResponseSchema,
      }),
    onSuccess: invalidate,
  });
}

export function useTakeover(workspaceId: string, conversationId: string) {
  return useStatusAction(workspaceId, conversationId, 'takeover');
}

export function useHandback(workspaceId: string, conversationId: string) {
  return useStatusAction(workspaceId, conversationId, 'handback');
}

export function useClose(workspaceId: string, conversationId: string) {
  return useStatusAction(workspaceId, conversationId, 'close');
}

export function useBulkConversationAction(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      input:
        | {
            action: 'close';
            conversations: Pick<ConversationListItem, 'id' | 'workflowVersion'>[];
          }
        | {
            action: 'assign';
            conversations: Pick<ConversationListItem, 'id' | 'workflowVersion'>[];
            assignedUserId: string;
          },
    ) => {
      const results = await Promise.all(
        input.conversations.map(async (conversation) => {
          try {
            if (input.action === 'close') {
              await api(path(workspaceId, conversation.id, 'close'), {
                method: 'POST',
                schema: conversationStatusResponseSchema,
              });
            } else {
              await api(path(workspaceId, conversation.id, 'assignment'), {
                method: 'PATCH',
                body: {
                  assignedUserId: input.assignedUserId,
                  expectedWorkflowVersion: conversation.workflowVersion,
                  mutationId: crypto.randomUUID(),
                },
                schema: conversationAssignmentResponseSchema,
              });
            }
            return { id: conversation.id, ok: true };
          } catch {
            return { id: conversation.id, ok: false };
          }
        }),
      );
      return {
        updatedIds: results.filter((result) => result.ok).map((result) => result.id),
        failedIds: results.filter((result) => !result.ok).map((result) => result.id),
      };
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'conversations'] }),
        queryClient.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'conversation'] }),
      ]);
    },
  });
}

export function useSetConversationPriority(workspaceId: string, conversationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      priority: string;
      expectedWorkflowVersion: number;
      mutationId: string;
    }) =>
      api(path(workspaceId, conversationId, 'priority'), {
        method: 'PATCH',
        body: input,
        schema: conversationPriorityResponseSchema,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: conversationKey(workspaceId, conversationId) }),
        queryClient.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'conversations'] }),
      ]);
    },
  });
}

export function useSetConversationAssignment(workspaceId: string, conversationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      assignedUserId: string | null;
      expectedWorkflowVersion: number;
      mutationId: string;
    }) =>
      api(path(workspaceId, conversationId, 'assignment'), {
        method: 'PATCH',
        body: input,
        schema: conversationAssignmentResponseSchema,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: conversationKey(workspaceId, conversationId) }),
        queryClient.invalidateQueries({ queryKey: ['workspaces', workspaceId, 'conversations'] }),
      ]);
    },
  });
}

export type {
  AdminMessage,
  ConversationAiArtifact,
  ConversationCounts,
  ConversationDetail,
  ConversationListItem,
};
