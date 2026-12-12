---
title: Resumable support procedures
description: Configure versioned support tasks with deterministic checks and controlled actions.
---

Procedures let a bot complete a configured customer task across multiple widget messages. A
procedure is a bounded, versioned sequence; the model does not select steps, decide eligibility,
or invent write arguments. Use [read-only tools](/tool-calling/) for lookups and
[controlled actions](/controlled-actions/) for writes. If this is your first procedure, start with
the [safe first example](#safe-first-example).

## Before enabling a procedure

- Verify visitors with a host-server assertion or email one-time code before using customer data.
- Create and test each referenced read tool and action. Actions need a fixed HTTPS endpoint,
  resource-owner check, precondition, read-back verification, and a passing sandbox test.
- Add explicit customer confirmation immediately before an action that requires it. High-risk and
  irreversible actions also need the configured agent approval.
- Keep the bot-level procedure emergency stop off until the draft is reviewed and published.

## Authoring and publication

Open the bot's **Procedures** tab. A definition contains a name, description, trigger phrases,
typed variables, optional ready knowledge sources, and up to 20 steps. Variables are private by
default; set `sensitive: false` only when staff should see the collected value. Supported steps are:

| Step        | Purpose                                                                     |
| ----------- | --------------------------------------------------------------------------- |
| `collect`   | Ask for one declared variable and validate its type.                        |
| `read`      | Call a pinned, enabled read-only tool and store one projected scalar field. |
| `condition` | Branch on a declared value using forward-only step references.              |
| `confirm`   | Ask the visitor to approve the exact next change.                           |
| `approve`   | Pause until an agent makes a decision in the inbox.                         |
| `wait`      | Wait for one authenticated external event, with a timeout and retry budget. |
| `act`       | Call a pinned, enabled controlled action with declared bindings.            |
| `verify`    | Require the action's independent read-back receipt.                         |
| `handoff`   | End automation and route the conversation to a teammate.                    |
| `finish`    | End with a fixed completion message.                                        |

Save edits as drafts. Add synthetic `testScenarios` to the definition, then select **Run
simulations** to check trigger selection, multi-turn inputs, protected lookup ownership, action
eligibility, confirmation, approval, verification, and the final status/message. Tool and action
fixtures are local simulated results; the simulation runner has no network or write-action access.
The report compares the draft with the currently published version when one exists.

Publishing requires every saved scenario to pass. A procedure with an `act` step also needs at
least one passing scenario that calls and verifies each configured action. The publish endpoint
reruns the same gate, so a stale report cannot publish an edited draft. Include negative cases for
an unverified visitor, wrong resource owner, ineligible record, declined confirmation, approval
denial, provider failure, unknown result, and explicit handoff. These simulations do not replace
the separate sandbox test required for each controlled action.

Publishing also validates tool/action versions, enabled state, argument bindings, ready knowledge
references, and trigger phrase conflicts. New runs use the published version; existing runs keep
their pinned version. Restoring an older version creates a new draft. The bot emergency stop pauses
active runs; a teammate can resume a run after the procedure is enabled again.

## Safe first example

This synthetic procedure collects only a support topic and hands the conversation to a teammate. It
contains no customer identifier, order data, read tool, or action endpoint. Its simulation runs the
production state machine with in-memory storage; it does not make a network request or perform a
write action.

In the bot's **Procedures** tab, choose **New procedure** and replace the editor contents with this
definition:

```json
{
  "name": "product_support_handoff",
  "description": "Collect a support topic and route the conversation to a teammate. This sample does not look up or change customer data.",
  "deadlineMinutes": 1440,
  "triggerPhrases": ["talk to product support"],
  "variables": [
    {
      "name": "topic",
      "type": "enum",
      "options": ["billing", "setup", "other"],
      "sensitive": false
    }
  ],
  "knowledgeSourceIds": [],
  "steps": [
    {
      "type": "collect",
      "variable": "topic",
      "prompt": "Which topic best describes your question: billing, setup, or another topic?"
    },
    {
      "type": "handoff",
      "message": "Thanks. A support teammate will continue with you."
    }
  ],
  "testScenarios": [
    {
      "name": "synthetic product support handoff",
      "identityVerified": false,
      "turns": [
        { "role": "visitor", "content": "I want to talk to product support." },
        { "role": "visitor", "content": "billing" }
      ],
      "expected": {
        "selected": true,
        "status": "handed_off",
        "actionIds": [],
        "finalMessageIncludes": "support teammate"
      }
    }
  ]
}
```

Select **Save draft**, then **Run simulations**. The report should show the synthetic case passing
with status `handed_off` and no action IDs. After reviewing the definition and result, choose
**Publish draft**. Publishing creates a version but does not activate it: the bot-level procedure
switch and this procedure's **Enable published procedure** checkbox must both be on before a live
trigger can start it. Keep those controls off while learning; use a test bot if you want to try the
handoff in a conversation.

## Visitor and agent behavior

Only an explicit published trigger starts a procedure. One conversation can have one active task.
The task survives API restarts because its step and encrypted variable state are stored separately
from the message transcript. A visitor can ask a side question by starting it with `?` or `help:`;
the normal bot answers it, and the next task response resumes the saved step. `cancel`, `stop`, or
`I changed my mind` ends the task without performing the next action.

An agent takeover pauses the task. The inbox shows its procedure version, current step, status,
deadline, next due action, retry budget, email-follow-up preference, masked variables, and safe
action read-back evidence. Agents can approve, reject, pause, resume, finish, or cancel a run. A
deadline, an expired external wait, or an exhausted retry budget routes the conversation to a
teammate. AiLoom does not treat an HTTP success response by itself as a completed task.

### External status events

To resume a procedure wait, send the following request with a workspace API key that has the
`procedures:write` scope:

```http
POST /v1/workspaces/{workspaceId}/procedure-runs/events
Content-Type: application/json
Authorization: Bearer ak_live_…

{
  "runId": "0193b502-331d-7b12-8af4-6322e278e3f3",
  "eventId": "provider-event-1042",
  "eventType": "order.status_changed"
}
```

The event must match the waiting run's configured `eventType`. `eventId` is deduplicated per
workspace and run; repeated deliveries do not advance the step twice. Events carry no customer data. The
worker consumes pending events and resumes the pinned procedure version. The `wait` step's
`timeoutMinutes` is capped by the task's `deadlineMinutes`; its `retryBudget` is between zero and
five. A timed-out wait or exhausted worker retry budget goes to the inbox.

### Email follow-up

Email follow-up is off by default. A visitor with a verified email can reply `EMAIL UPDATES` while a
task is active to opt in. AiLoom sends at most three daily reminders while the task is waiting for an
external event or agent approval. `STOP EMAIL UPDATES` or `UNSUBSCRIBE` turns reminders off for
that contact and removes scheduled reminders. Only the verified email address is eligible; an
address collected in an unverified handoff form is never used. Completion, cancellation, handoff,
and deadline expiry suppress future reminders.

## Privacy and safety

Run variables are encrypted at rest. Mark personal or sensitive values with `sensitive: true` so
they appear as `[hidden]` in the inbox. Tool output stored in a run is limited to the configured
visitor-visible response field. Action results shown to agents contain only the action's configured
receipt fields. Run transitions use compare-and-swap, and action calls use a stable per-run,
per-step idempotency key.
