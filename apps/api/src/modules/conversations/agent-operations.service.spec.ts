// SPDX-License-Identifier: AGPL-3.0-only
import type { DataSource } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_AGENT_OPERATIONS_POLICY,
  type AgentOperationsPolicy,
  type AgentPresence,
} from '@app/shared';

import { FixedClock } from '../../common/clock';
import type { AuditWriter } from '../../common/ports/audit';
import { asWorkspaceId } from '../../db/ids';
import type { AgentOperationsRepository } from './agent-operations.repository';
import { AgentOperationsService } from './agent-operations.service';

const WORKSPACE_ID = asWorkspaceId('0190b000-0000-7000-8000-000000000003');

function makeService(
  policy: AgentOperationsPolicy,
  presence: AgentPresence[],
  now: Date,
): AgentOperationsService {
  const repository = {
    policy: vi.fn().mockResolvedValue(policy),
    listPresence: vi.fn().mockResolvedValue(presence),
  };
  const audit: AuditWriter = { record: vi.fn() };
  return new AgentOperationsService(
    {} as DataSource,
    repository as unknown as AgentOperationsRepository,
    new FixedClock(now),
    audit,
  );
}

describe('AgentOperationsService.handoffAvailability', () => {
  it('treats after-hours handoffs as unavailable and uses the configured first-response target', async () => {
    const policy = structuredClone(DEFAULT_AGENT_OPERATIONS_POLICY);
    policy.sla.businessHours.monday = [{ start: '09:00', end: '17:00' }];
    policy.sla.businessHours.tuesday = [{ start: '09:00', end: '17:00' }];
    policy.sla.targets.normal.firstResponseMinutes = 60;
    const now = new Date('2026-03-02T18:00:00.000Z');
    const service = makeService(policy, [{ state: 'online' } as AgentPresence], now);

    await expect(service.handoffAvailability(WORKSPACE_ID, 'normal')).resolves.toEqual({
      available: false,
      outsideBusinessHours: true,
      nextOpenAt: new Date('2026-03-03T09:00:00.000Z'),
      expectedFirstResponseAt: new Date('2026-03-03T10:00:00.000Z'),
      timeZone: 'UTC',
    });
  });

  it('uses the first-response target when business hours are open but nobody is online', async () => {
    const policy = structuredClone(DEFAULT_AGENT_OPERATIONS_POLICY);
    policy.sla.businessHours.monday = [{ start: '09:00', end: '17:00' }];
    policy.sla.targets.normal.firstResponseMinutes = 15;
    const now = new Date('2026-03-02T10:00:00.000Z');
    const service = makeService(policy, [], now);

    await expect(service.handoffAvailability(WORKSPACE_ID, 'normal')).resolves.toMatchObject({
      available: false,
      outsideBusinessHours: false,
      nextOpenAt: now,
      expectedFirstResponseAt: new Date('2026-03-02T10:15:00.000Z'),
    });
  });

  it('treats an online agent as available on a 24/7 schedule', async () => {
    const service = makeService(
      structuredClone(DEFAULT_AGENT_OPERATIONS_POLICY),
      [{ state: 'online' } as AgentPresence],
      new Date('2026-03-02T18:00:00.000Z'),
    );

    await expect(service.handoffAvailability(WORKSPACE_ID, 'normal')).resolves.toMatchObject({
      available: true,
      outsideBusinessHours: false,
      expectedFirstResponseAt: null,
    });
  });

  it('uses date exceptions for handoff availability and the expected response time', async () => {
    const policy = structuredClone(DEFAULT_AGENT_OPERATIONS_POLICY);
    policy.sla.businessHours.tuesday = [{ start: '09:00', end: '17:00' }];
    policy.sla.businessHours.wednesday = [{ start: '09:00', end: '17:00' }];
    policy.sla.dateOverrides = [{ date: '2026-12-22', intervals: [] }];
    policy.sla.targets.normal.firstResponseMinutes = 30;
    const now = new Date('2026-12-22T10:00:00.000Z');
    const service = makeService(policy, [{ state: 'online' } as AgentPresence], now);

    await expect(service.handoffAvailability(WORKSPACE_ID, 'normal')).resolves.toEqual({
      available: false,
      outsideBusinessHours: true,
      nextOpenAt: new Date('2026-12-23T09:00:00.000Z'),
      expectedFirstResponseAt: new Date('2026-12-23T09:30:00.000Z'),
      timeZone: 'UTC',
    });
  });
});
