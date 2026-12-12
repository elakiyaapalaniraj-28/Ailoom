// SPDX-License-Identifier: AGPL-3.0-only
import { type PinoLogger } from 'nestjs-pino';

import { type JobHandler, JobProcessor } from '../../jobs';
import { CUSTOMER_UPLOAD_RETENTION_JOB } from './customer-upload-retention.job';
import { type CustomerUploadsService } from './customer-uploads.service';

@JobProcessor(CUSTOMER_UPLOAD_RETENTION_JOB)
export class CustomerUploadRetentionProcessor implements JobHandler<Record<string, never>> {
  constructor(
    private readonly uploads: CustomerUploadsService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CustomerUploadRetentionProcessor.name);
  }

  async handle(): Promise<void> {
    const deleted = await this.uploads.deleteExpired();
    this.logger.info({ deleted }, 'expired customer uploads deleted');
  }
}
