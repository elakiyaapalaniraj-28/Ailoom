// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { FRESHNESS_FILTER_STATUSES, freshnessQuerySchema } from './freshness.js';

describe('freshnessQuerySchema', () => {
  it('defaults to all statuses and the existing age window', () => {
    expect(freshnessQuerySchema.parse({})).toEqual({ days: 90, status: 'all' });
  });

  it('accepts each supported status filter', () => {
    for (const status of FRESHNESS_FILTER_STATUSES) {
      expect(freshnessQuerySchema.parse({ status }).status).toBe(status);
    }
  });

  it('rejects unknown status filters', () => {
    expect(freshnessQuerySchema.safeParse({ status: 'deleted' }).success).toBe(false);
  });
});
