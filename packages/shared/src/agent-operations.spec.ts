// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_AGENT_OPERATIONS_POLICY,
  agentOperationsPolicySchema,
  agentOperationsPolicyUpdateSchema,
} from './agent-operations.js';

describe('agent operations policy', () => {
  it('provides conservative defaults with routing and SLA targets disabled', () => {
    expect(agentOperationsPolicySchema.safeParse(DEFAULT_AGENT_OPERATIONS_POLICY).success).toBe(
      true,
    );
    expect(DEFAULT_AGENT_OPERATIONS_POLICY.routing.enabled).toBe(false);
    expect(
      Object.values(DEFAULT_AGENT_OPERATIONS_POLICY.sla.targets).every(
        (target) => target.firstResponseMinutes === null && target.resolutionMinutes === null,
      ),
    ).toBe(true);
  });

  it('rejects invalid timezones, overlapping overnight windows, and model-added fields', () => {
    const invalidTimezone = structuredClone(DEFAULT_AGENT_OPERATIONS_POLICY);
    invalidTimezone.sla.timeZone = 'not/a-timezone';
    expect(agentOperationsPolicySchema.safeParse(invalidTimezone).success).toBe(false);

    const overlappingHours = structuredClone(DEFAULT_AGENT_OPERATIONS_POLICY);
    overlappingHours.sla.businessHours.monday = [{ start: '22:00', end: '02:00' }];
    overlappingHours.sla.businessHours.tuesday = [{ start: '01:00', end: '03:00' }];
    expect(agentOperationsPolicySchema.safeParse(overlappingHours).success).toBe(false);
    expect(
      agentOperationsPolicyUpdateSchema.safeParse({
        routing: {
          enabled: false,
          strategy: 'round_robin',
          maxOpenConversationsPerAgent: 10,
          eligibleRoles: ['agent', 'admin', 'owner'],
        },
        sla: overlappingHours.sla,
      }).success,
    ).toBe(false);

    const unknownAction = {
      ...DEFAULT_AGENT_OPERATIONS_POLICY,
      routeAction: 'delete_customer',
    };
    expect(agentOperationsPolicySchema.safeParse(unknownAction).success).toBe(false);
  });

  it('keeps the internal round-robin cursor out of admin updates', () => {
    const { enabled, strategy, maxOpenConversationsPerAgent, eligibleRoles } =
      DEFAULT_AGENT_OPERATIONS_POLICY.routing;
    const routing = { enabled, strategy, maxOpenConversationsPerAgent, eligibleRoles };
    expect(
      agentOperationsPolicyUpdateSchema.safeParse({
        ...DEFAULT_AGENT_OPERATIONS_POLICY,
        routing,
      }).success,
    ).toBe(true);
  });

  it('defaults date exceptions for policies saved before the field existed', () => {
    const oldPolicy = structuredClone(DEFAULT_AGENT_OPERATIONS_POLICY);
    delete (oldPolicy.sla as Partial<typeof oldPolicy.sla>).dateOverrides;
    expect(agentOperationsPolicySchema.parse(oldPolicy).sla.dateOverrides).toEqual([]);
  });

  it('validates unique local dates and non-overlapping same-day exception hours', () => {
    const policy = structuredClone(DEFAULT_AGENT_OPERATIONS_POLICY);
    policy.sla.dateOverrides = [
      {
        date: '2026-12-24',
        intervals: [
          { start: '09:00', end: '12:00' },
          { start: '13:00', end: '17:00' },
        ],
      },
      { date: '2026-12-25', intervals: [] },
    ];
    expect(agentOperationsPolicySchema.safeParse(policy).success).toBe(true);

    const duplicateDate = structuredClone(policy);
    duplicateDate.sla.dateOverrides[1]!.date = '2026-12-24';
    expect(agentOperationsPolicySchema.safeParse(duplicateDate).success).toBe(false);

    const overlappingIntervals = structuredClone(policy);
    overlappingIntervals.sla.dateOverrides[0]!.intervals[1] = {
      start: '11:00',
      end: '14:00',
    };
    expect(agentOperationsPolicySchema.safeParse(overlappingIntervals).success).toBe(false);

    const overnightException = structuredClone(policy);
    overnightException.sla.dateOverrides[0]!.intervals = [{ start: '22:00', end: '02:00' }];
    expect(agentOperationsPolicySchema.safeParse(overnightException).success).toBe(false);
  });
});
