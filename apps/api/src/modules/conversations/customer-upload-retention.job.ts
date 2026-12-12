// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod';

import { defineJob } from '../../jobs';

/** Deletes expired customer-upload blobs and their metadata in bounded, retry-safe batches. */
export const CUSTOMER_UPLOAD_RETENTION_JOB = defineJob({
  name: 'customer_upload.retention',
  schema: z.object({}),
  retryLimit: 3,
  retryBackoff: true,
  concurrency: 1,
});
