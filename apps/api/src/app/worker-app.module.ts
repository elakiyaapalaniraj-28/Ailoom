// SPDX-License-Identifier: AGPL-3.0-only
import { type DynamicModule, Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ClsModule, ClsServiceManager } from 'nestjs-cls';
import { LoggerModule } from 'nestjs-pino';
import type { DataSource } from 'typeorm';

import { type AppConfig, ConfigModule } from '../common/config';
import { buildLoggerOptions } from '../common/logging';
import { type FileStorage, StorageModule } from '../common/storage';
import { DatabaseModule } from '../db';
import { JobsModule, type JobsWorkerOptions } from '../jobs';
import { SessionRetentionProcessor } from '../modules/auth/session-retention.processor';
import { SessionsRepository } from '../modules/auth/sessions.repository';
import { BotsModule } from '../modules/bots';
import { ConversationsModule } from '../modules/conversations';
import { ConversationRetentionProcessor } from '../modules/conversations/conversation-retention.processor';
import { CustomerUploadRetentionProcessor } from '../modules/conversations/customer-upload-retention.processor';
import { CredentialsModule, CredentialsService } from '../modules/credentials';
import { CredentialsReencryptModule } from '../modules/credentials/reencrypt.module';
import { EmailModule, type Mailer } from '../modules/email';
import { EvalModule } from '../modules/eval';
import { HeartbeatModule } from '../modules/instance';
import { IntegrationsModule } from '../modules/integrations';
import { OutboxPollingService } from '../modules/integrations/outbox-polling.service';
import {
  KnowledgeModule,
  type KnowledgeModuleOptions,
} from '../modules/knowledge/knowledge.module';
import { NotificationsModule } from '../modules/notifications';
import { ProcedureTasksModule } from '../modules/procedures/procedure-tasks.module';
import { RetentionModule } from '../modules/retention';
import { ToolsRepository } from '../modules/tools/tools.repository';
import { TraceRetentionProcessor } from '../modules/traces/trace-retention.processor';
import { TracesRepository } from '../modules/traces/traces.repository';
import { SpendAlertsProcessor, UsageModule } from '../modules/usage';
import { WorkspacePurgeModule } from '../modules/workspaces/workspace-purge.module';
import { ProvidersModule } from '../providers';

export interface WorkerAppOverrides {
  /** An already initialized data source to use instead of opening a pool (test harness). */
  dataSource?: DataSource;
  jobs?: JobsWorkerOptions;
  /** Bind a fixed mailer (e.g. a recording one) instead of the configured transport. */
  mailer?: Mailer;
  /** A memory-backed store instead of `STORAGE_DIR` (test harness). */
  storage?: FileStorage;
  /** Test seam: a crawl policy and DNS lookup that reach a fixture server. */
  knowledge?: KnowledgeModuleOptions;
}

/**
 * The worker dependency graph: no HTTP layer. pg-boss runs every `@JobProcessor` provider
 * imported here; feature modules with processors are added as later tasks create them. CLS
 * is global so each job runs under a store that carries its `jobId` for the logs.
 */
@Module({})
// eslint-disable-next-line @typescript-eslint/no-extraneous-class -- Nest dynamic module
export class WorkerAppModule {
  static register(config: AppConfig, overrides: WorkerAppOverrides = {}): DynamicModule {
    return {
      module: WorkerAppModule,
      imports: [
        ConfigModule.forRoot(config),
        // Global: feature modules inject PinoLogger (e.g. the email module) without importing.
        // Job logs carry the current job's id from the CLS store. pino-http's customProps only
        // runs for HTTP request logs, and the worker has none; pino's mixin runs on every line.
        {
          ...LoggerModule.forRoot({
            pinoHttp: {
              ...buildLoggerOptions(config),
              mixin: () => {
                const cls = ClsServiceManager.getClsService();
                if (!cls.isActive()) return {};
                const jobId = cls.get<string | undefined>('jobId');
                return jobId === undefined ? {} : { jobId };
              },
            },
          }),
          global: true,
        },
        ClsModule.forRoot({ global: true }),
        EventEmitterModule.forRoot(),
        StorageModule.forRoot(
          config,
          overrides.storage === undefined ? {} : { storage: overrides.storage },
        ),
        DatabaseModule.forRoot(config, overrides.dataSource),
        JobsModule.forWorker(overrides.jobs),
        EmailModule.forRoot(overrides.mailer === undefined ? {} : { mailer: overrides.mailer }),
        HeartbeatModule,
        IntegrationsModule,
        WorkspacePurgeModule,
        RetentionModule,
        NotificationsModule,
        KnowledgeModule.register(overrides.knowledge),
        EvalModule,
        BotsModule,
        ProcedureTasksModule,
        ConversationsModule,
        UsageModule,
        CredentialsModule,
        CredentialsReencryptModule,
        // Embedding jobs in later milestones reach models through the same resolver.
        ProvidersModule.forRoot({ imports: [CredentialsModule], resolver: CredentialsService }),
      ],
      // Processors in the root module, where EmailModule (global) and the repositories are
      // in scope; keeping SpendAlertsProcessor out of UsageModule leaves it free of email.
      // SessionsRepository, TracesRepository and ToolsRepository are provided here rather than importing the
      // HTTP auth/traces modules, whose controllers the worker must not instantiate.
      providers: [
        OutboxPollingService,
        SpendAlertsProcessor,
        SessionsRepository,
        TracesRepository,
        ToolsRepository,
        SessionRetentionProcessor,
        ConversationRetentionProcessor,
        CustomerUploadRetentionProcessor,
        TraceRetentionProcessor,
      ],
    };
  }
}
