# Workflow orchestration

The local bounded state machine lives in `src/lib/orchestration/workflow.ts`. Ticket business status remains separate. The stages are RECEIVED, NORMALIZED, CLASSIFIED, PRIORITIZED, RETRIEVED, ROUTED, and AWAITING_STAFF. Each outcome has a timestamp and a short safe summary. Intake uses the Phase 2 classifier, priority calculation, lexical knowledge retrieval, and least-utilized eligible skilled agent. No agent is eligible when the organization has no available matching skill/capacity; the ticket stays unassigned.

The engine is deterministic and limited to this ticket workflow. Customer text and retrieved articles are data only. It cannot send replies, refund money, change permissions, execute code, or fetch arbitrary URLs. A staff action is required to approve an outbound message.

Demo workflow runs live in process memory, so they are not durable or replayable after a restart. The migration adds a durable `workflow_runs` table for a later adapter. Retries must resume from a persisted checkpoint and must not repeat already-completed external side effects. Until that worker exists, failure recovery is manual and no background orchestration is active.
