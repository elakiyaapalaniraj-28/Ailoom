// SPDX-License-Identifier: AGPL-3.0-only
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { WorkspaceRoleProvider } from '@/components/role-gate';
import { strings } from '@/strings';
import { mockApi } from '@/test/fetch';
import { renderWithQuery } from '@/test/render';
import { DEFAULT_AGENT_OPERATIONS_POLICY } from '@app/shared';

import { OperationsSettings } from './components/operations-settings';

const WS = 'w1';
const policyPath = `/api/v1/workspaces/${WS}/agent-operations`;

function policyWithDateOverrides(
  dateOverrides: typeof DEFAULT_AGENT_OPERATIONS_POLICY.sla.dateOverrides,
) {
  return {
    ...structuredClone(DEFAULT_AGENT_OPERATIONS_POLICY),
    sla: { ...structuredClone(DEFAULT_AGENT_OPERATIONS_POLICY.sla), dateOverrides },
  };
}

function mockSettingsApi(
  policy: ReturnType<typeof policyWithDateOverrides>,
  onUpdate?: (body: unknown) => ReturnType<typeof policyWithDateOverrides>,
) {
  return mockApi({
    'GET /api/v1/auth/me': [
      200,
      {
        id: 'u1',
        email: 'agent@example.com',
        name: null,
        emailVerified: true,
        isInstanceAdmin: false,
        memberships: [],
      },
    ],
    [`GET ${policyPath}`]: [200, policy],
    [`GET ${policyPath}/date-overrides`]: [
      200,
      { timeZone: policy.sla.timeZone, dateOverrides: policy.sla.dateOverrides },
    ],
    [`PUT ${policyPath}`]: (call) => [200, onUpdate?.(call.body) ?? policy],
    [`GET ${policyPath}/presence`]: [200, []],
  });
}

function withRole(role: 'admin' | 'agent', children: React.ReactNode) {
  return <WorkspaceRoleProvider role={role}>{children}</WorkspaceRoleProvider>;
}

describe('OperationsSettings date exceptions', () => {
  it('lets agents view exceptions and their timezone without edit controls', async () => {
    const policy = policyWithDateOverrides([
      { date: '2026-12-25', intervals: [{ start: '10:00', end: '13:00' }] },
    ]);
    const calls = mockSettingsApi(policy);
    renderWithQuery(withRole('agent', <OperationsSettings workspaceId={WS} />));

    expect(await screen.findByText('2026-12-25')).toBeInTheDocument();
    expect(screen.getByText('10:00–13:00')).toBeInTheDocument();
    expect(
      screen.getByText(`${strings.agentOperations.exceptionTimezone}: UTC`),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.agentOperations.addException })).toBeNull();
    expect(screen.queryByRole('button', { name: strings.agentOperations.save })).toBeNull();
    expect(
      calls.some(({ method, url }) => method === 'GET' && url.endsWith('/agent-operations')),
    ).toBe(false);
    expect(calls.some(({ method }) => method === 'PUT')).toBe(false);
  });

  it('allows admins to add, edit, and remove date exceptions', async () => {
    const policy = policyWithDateOverrides([]);
    const updates: unknown[] = [];
    const calls = mockSettingsApi(policy, (body) => {
      updates.push(body);
      const request = body as ReturnType<typeof policyWithDateOverrides>;
      return policyWithDateOverrides(request.sla.dateOverrides);
    });
    renderWithQuery(withRole('admin', <OperationsSettings workspaceId={WS} />));

    await userEvent.click(
      await screen.findByRole('button', { name: strings.agentOperations.addException }),
    );
    fireEvent.change(screen.getByLabelText(strings.agentOperations.exceptionDate), {
      target: { value: '2026-12-25' },
    });
    await userEvent.click(
      screen.getByRole('button', { name: new RegExp(`^${strings.agentOperations.addHours}`) }),
    );
    fireEvent.change(screen.getByLabelText('Local date 1 Opens 1'), {
      target: { value: '10:00' },
    });
    fireEvent.change(screen.getByLabelText('Local date 1 Closes 1'), {
      target: { value: '13:00' },
    });
    await userEvent.click(
      screen.getByRole('button', { name: new RegExp(`^${strings.agentOperations.addHours}`) }),
    );
    fireEvent.change(screen.getByLabelText('Local date 1 Opens 2'), {
      target: { value: '14:00' },
    });
    fireEvent.change(screen.getByLabelText('Local date 1 Closes 2'), {
      target: { value: '16:00' },
    });
    await userEvent.click(screen.getByRole('button', { name: strings.agentOperations.save }));

    await waitFor(() => {
      expect(updates).toHaveLength(1);
    });
    expect((updates[0] as ReturnType<typeof policyWithDateOverrides>).sla.dateOverrides).toEqual([
      {
        date: '2026-12-25',
        intervals: [
          { start: '10:00', end: '13:00' },
          { start: '14:00', end: '16:00' },
        ],
      },
    ]);

    await userEvent.click(
      screen.getByRole('button', {
        name: `${strings.agentOperations.removeHours} 2026-12-25 2`,
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: strings.agentOperations.save }));
    await waitFor(() => {
      expect(updates).toHaveLength(2);
    });
    expect((updates[1] as ReturnType<typeof policyWithDateOverrides>).sla.dateOverrides).toEqual([
      { date: '2026-12-25', intervals: [{ start: '10:00', end: '13:00' }] },
    ]);

    await userEvent.click(
      screen.getByRole('button', {
        name: new RegExp(`^${strings.agentOperations.removeException}`),
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: strings.agentOperations.save }));
    await waitFor(() => {
      expect(updates).toHaveLength(3);
    });
    expect((updates[2] as ReturnType<typeof policyWithDateOverrides>).sla.dateOverrides).toEqual(
      [],
    );
    expect(calls.filter(({ method }) => method === 'PUT')).toHaveLength(3);
  });
});
