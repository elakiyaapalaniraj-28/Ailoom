// SPDX-License-Identifier: AGPL-3.0-only
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import type { NodeResponse } from '@nestjs/platform-node';
import { FileInterceptor } from '@nestjs/platform-node/multer/index.js';
import { createZodDto } from 'nestjs-zod';

import type {
  ConversationInboxQuery,
  ConversationCounts,
  ConversationDetail,
  ConversationListItem,
  Page,
  VisitorBlockStatus,
} from '@app/shared';
import { conversationInboxQuerySchema, visitorBlockRequestSchema } from '@app/shared';

import { csvRow } from '../../common/csv';
import { AppError } from '../../common/errors';
import type { WorkspaceId } from '../../db/ids';
import {
  CurrentPrincipal,
  RequireApiKeyScope,
  RequireRole,
  SessionOnly,
  type Principal,
} from '../auth';
import { type ConversationsService } from './conversations.service';
import { type CustomerUploadsService } from './customer-uploads.service';
import { type VisitorBlocksService } from './visitor-blocks.service';

interface MultipartUpload {
  buffer: Buffer;
  originalname: string;
}

class ConversationInboxQueryDto extends createZodDto(conversationInboxQuerySchema) {}
class VisitorBlockDto extends createZodDto(visitorBlockRequestSchema) {}

/** The agent inbox and conversation timeline (spec §17.7). */
@RequireRole('agent')
@RequireApiKeyScope('conversations:read')
@Controller('v1/workspaces/:workspaceId/conversations')
export class ConversationsController {
  constructor(
    private readonly conversations: ConversationsService,
    private readonly uploads: CustomerUploadsService,
    private readonly visitorBlocks: VisitorBlocksService,
  ) {}

  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Query() query: ConversationInboxQueryDto,
  ): Promise<Page<ConversationListItem>> {
    return this.conversations.list(this.workspaceOf(principal), query, principal.userId);
  }

  @Get('export')
  async export(
    @CurrentPrincipal() principal: Principal,
    @Query() query: ConversationInboxQueryDto,
    @Res() response: NodeResponse,
  ): Promise<void> {
    response.statusCode = 200;
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', 'attachment; filename="ailoom-conversations.csv"');
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    await writeCsv(response, '\uFEFF');
    await writeCsv(
      response,
      csvRow([
        'conversation_id',
        'visitor_name',
        'visitor_email',
        'bot',
        'status',
        'assigned_agent',
        'priority',
        'tags',
        'last_message_at',
        'last_message_preview',
      ]),
    );

    const filters: ConversationInboxQuery = {
      ...(query.botId === undefined ? {} : { botId: query.botId }),
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.assignedTo === undefined ? {} : { assignedTo: query.assignedTo }),
      ...(query.priority === undefined ? {} : { priority: query.priority }),
      ...(query.tag === undefined ? {} : { tag: query.tag }),
      ...(query.hasAttachments === undefined ? {} : { hasAttachments: query.hasAttachments }),
      ...(query.q === undefined ? {} : { q: query.q }),
      limit: 100,
    };
    let cursor: string | null = null;
    do {
      const page = await this.conversations.list(
        this.workspaceOf(principal),
        { ...filters, ...(cursor === null ? {} : { cursor }) },
        principal.userId,
      );
      for (const row of page.data) {
        await writeCsv(
          response,
          csvRow([
            row.id,
            row.contact.name,
            row.contact.email,
            row.botName,
            row.status,
            row.assignedTo?.name,
            row.priority,
            row.tags.join('|'),
            row.lastMessageAt,
            row.lastMessagePreview,
          ]),
        );
      }
      cursor = page.nextCursor;
    } while (cursor !== null);
    response.end();
  }

  @Get('counts')
  async counts(@CurrentPrincipal() principal: Principal): Promise<ConversationCounts> {
    return this.conversations.counts(this.workspaceOf(principal), principal.userId);
  }

  @Get(':conversationId')
  async detail(
    @CurrentPrincipal() principal: Principal,
    @Param('conversationId') conversationId: string,
  ): Promise<ConversationDetail> {
    return this.conversations.detail(this.workspaceOf(principal), conversationId);
  }

  @Patch(':conversationId/visitor-blocks')
  @RequireApiKeyScope('conversations:write')
  @SessionOnly()
  async setVisitorBlock(
    @CurrentPrincipal() principal: Principal,
    @Param('conversationId') conversationId: string,
    @Body() body: VisitorBlockDto,
  ): Promise<VisitorBlockStatus> {
    return this.visitorBlocks.setFromConversation(
      this.workspaceOf(principal),
      conversationId,
      principal.userId,
      body.target,
      body.blocked,
    );
  }

  @Post(':conversationId/uploads')
  @RequireApiKeyScope('conversations:write')
  @SessionOnly()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024, files: 1 } }))
  async uploadForAgent(
    @CurrentPrincipal() principal: Principal,
    @Param('conversationId') conversationId: string,
    @UploadedFile() file: MultipartUpload | undefined,
  ) {
    return this.uploads.uploadForAgent(
      this.workspaceOf(principal),
      conversationId,
      principal.userId,
      file === undefined ? undefined : { buffer: file.buffer, filename: file.originalname },
    );
  }

  @Get(':conversationId/uploads/:uploadId')
  async downloadUpload(
    @CurrentPrincipal() principal: Principal,
    @Param('conversationId') conversationId: string,
    @Param('uploadId') uploadId: string,
    @Res() response: NodeResponse,
  ): Promise<void> {
    const file = await this.uploads.downloadForStaff(
      this.workspaceOf(principal),
      conversationId,
      uploadId,
    );
    const fallback = file.row.filename.replace(/[\r\n"\\]/g, '_').slice(0, 120) || 'attachment';
    response.statusCode = 200;
    response.setHeader('Content-Type', file.row.mime_type);
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(file.row.filename)}`,
    );
    response.setHeader('Content-Length', file.row.size_bytes);
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    file.stream.on('error', () => response.destroy());
    file.stream.pipe(response);
  }

  private workspaceOf(principal: Principal): WorkspaceId {
    const workspaceId = principal.workspace?.id;
    if (workspaceId === undefined) throw new AppError('not_found');
    return workspaceId;
  }
}

async function writeCsv(response: NodeResponse, chunk: string): Promise<void> {
  if (response.write(chunk)) return;
  await new Promise<void>((resolve, reject) => {
    response.once('drain', resolve);
    response.once('error', reject);
  });
}
