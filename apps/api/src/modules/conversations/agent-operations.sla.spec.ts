// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { DEFAULT_AGENT_OPERATIONS_POLICY } from '@app/shared';

import { addBusinessMinutes, slaDeadlines } from './agent-operations.sla';

describe('addBusinessMinutes', () => {
  it('uses elapsed time when business hours are not configured', () => {
    const deadline = addBusinessMinutes(
      new Date('2026-03-02T10:00:00.000Z'),
      90,
      'UTC',
      DEFAULT_AGENT_OPERATIONS_POLICY.sla.businessHours,
    );

    expect(deadline?.toISOString()).toBe('2026-03-02T11:30:00.000Z');
  });

  it('pauses outside configured hours and resumes at the next open interval', () => {
    const businessHours = {
      ...DEFAULT_AGENT_OPERATIONS_POLICY.sla.businessHours,
      monday: [{ start: '09:00', end: '17:00' }],
      tuesday: [{ start: '09:00', end: '17:00' }],
    };
    const deadline = addBusinessMinutes(
      new Date('2026-03-02T16:00:00.000Z'),
      120,
      'UTC',
      businessHours,
    );

    expect(deadline?.toISOString()).toBe('2026-03-03T10:00:00.000Z');
  });

  it('counts the continuation of an overnight schedule on the next local day', () => {
    const businessHours = {
      ...DEFAULT_AGENT_OPERATIONS_POLICY.sla.businessHours,
      monday: [{ start: '22:00', end: '02:00' }],
    };
    const deadline = addBusinessMinutes(
      new Date('2026-03-03T05:30:00.000Z'),
      90,
      'America/New_York',
      businessHours,
    );

    expect(deadline?.toISOString()).toBe('2026-03-03T07:00:00.000Z');
  });

  it('uses elapsed UTC minutes across a daylight-saving transition', () => {
    const businessHours = {
      ...DEFAULT_AGENT_OPERATIONS_POLICY.sla.businessHours,
      sunday: [{ start: '00:00', end: '04:00' }],
    };
    const deadline = addBusinessMinutes(
      new Date('2026-03-08T05:00:00.000Z'),
      180,
      'America/New_York',
      businessHours,
    );

    expect(deadline?.toISOString()).toBe('2026-03-08T08:00:00.000Z');
  });

  it('skips a closed date and resumes weekly hours on the following open day', () => {
    const businessHours = {
      ...DEFAULT_AGENT_OPERATIONS_POLICY.sla.businessHours,
      monday: [{ start: '09:00', end: '17:00' }],
      tuesday: [{ start: '09:00', end: '17:00' }],
      wednesday: [{ start: '09:00', end: '17:00' }],
    };
    const deadline = addBusinessMinutes(
      new Date('2026-12-21T16:00:00.000Z'),
      120,
      'UTC',
      businessHours,
      [{ date: '2026-12-22', intervals: [] }],
    );

    expect(deadline?.toISOString()).toBe('2026-12-23T10:00:00.000Z');
  });

  it('uses replacement hours on adjacent dates instead of the weekly windows', () => {
    const businessHours = {
      ...DEFAULT_AGENT_OPERATIONS_POLICY.sla.businessHours,
      tuesday: [{ start: '09:00', end: '17:00' }],
      wednesday: [{ start: '09:00', end: '17:00' }],
    };
    const deadline = addBusinessMinutes(
      new Date('2026-12-22T13:00:00.000Z'),
      120,
      'UTC',
      businessHours,
      [
        { date: '2026-12-22', intervals: [{ start: '12:00', end: '14:00' }] },
        { date: '2026-12-23', intervals: [{ start: '10:00', end: '11:00' }] },
      ],
    );

    expect(deadline?.toISOString()).toBe('2026-12-23T11:00:00.000Z');
  });

  it('does not let an overnight weekly window spill into an overridden closed date', () => {
    const businessHours = {
      ...DEFAULT_AGENT_OPERATIONS_POLICY.sla.businessHours,
      monday: [{ start: '22:00', end: '02:00' }],
    };
    const nextOpen = addBusinessMinutes(
      new Date('2026-12-22T01:00:00.000Z'),
      0,
      'UTC',
      businessHours,
      [{ date: '2026-12-22', intervals: [] }],
    );

    expect(nextOpen?.toISOString()).toBe('2026-12-28T22:00:00.000Z');
  });

  it('uses the replacement interval across a daylight-saving clock change', () => {
    const deadline = addBusinessMinutes(
      new Date('2026-03-08T06:30:00.000Z'),
      60,
      'America/New_York',
      DEFAULT_AGENT_OPERATIONS_POLICY.sla.businessHours,
      [{ date: '2026-03-08', intervals: [{ start: '01:00', end: '04:00' }] }],
    );

    expect(deadline?.toISOString()).toBe('2026-03-08T07:30:00.000Z');
  });

  it('keeps an otherwise 24/7 schedule open while honoring a closed exception', () => {
    const open = addBusinessMinutes(
      new Date('2026-12-21T10:00:00.000Z'),
      30,
      'UTC',
      DEFAULT_AGENT_OPERATIONS_POLICY.sla.businessHours,
      [{ date: '2026-12-22', intervals: [] }],
    );
    const fromClosedDate = addBusinessMinutes(
      new Date('2026-12-22T10:00:00.000Z'),
      30,
      'UTC',
      DEFAULT_AGENT_OPERATIONS_POLICY.sla.businessHours,
      [{ date: '2026-12-22', intervals: [] }],
    );

    expect(open?.toISOString()).toBe('2026-12-21T10:30:00.000Z');
    expect(fromClosedDate?.toISOString()).toBe('2026-12-23T00:30:00.000Z');
  });

  it('applies date exceptions to both response and resolution deadlines', () => {
    const sla = structuredClone(DEFAULT_AGENT_OPERATIONS_POLICY.sla);
    sla.businessHours.monday = [{ start: '09:00', end: '17:00' }];
    sla.businessHours.tuesday = [{ start: '09:00', end: '17:00' }];
    sla.targets.normal.firstResponseMinutes = 60;
    sla.targets.normal.resolutionMinutes = 120;
    sla.dateOverrides = [{ date: '2026-12-22', intervals: [] }];

    expect(slaDeadlines(new Date('2026-12-22T10:00:00.000Z'), 'normal', sla)).toEqual({
      firstResponseDueAt: new Date('2026-12-28T10:00:00.000Z'),
      resolutionDueAt: new Date('2026-12-28T11:00:00.000Z'),
    });
  });
});
