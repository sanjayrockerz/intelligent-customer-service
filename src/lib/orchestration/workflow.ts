export const workflowStages = ["RECEIVED", "NORMALIZED", "CLASSIFIED", "PRIORITIZED", "RETRIEVED", "ROUTED", "AWAITING_STAFF", "RESOLVED"] as const;
export type WorkflowStage = (typeof workflowStages)[number];
export type WorkflowStatus = "RUNNING" | "COMPLETED" | "RETRY_PENDING" | "FAILED" | "REQUIRES_REVIEW";
export type WorkflowOutcome = { stage: WorkflowStage; status: "COMPLETED" | "SKIPPED" | "REQUIRES_REVIEW"; summary: string; at: string };
export type WorkflowRun = { id: string; organizationId: string; ticketId: string; workflowVersion: string; currentStage: WorkflowStage; status: WorkflowStatus; attemptCount: number; startedAt: string; completedAt: string | null; outcomes: WorkflowOutcome[]; safeError?: string };

export function newWorkflowRun(organizationId: string, ticketId: string): WorkflowRun {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), organizationId, ticketId, workflowVersion: "resolveos.ticket.v1", currentStage: "RECEIVED", status: "RUNNING", attemptCount: 1, startedAt: now, completedAt: null, outcomes: [] };
}

export function recordStage(run: WorkflowRun, stage: WorkflowStage, status: WorkflowOutcome["status"], summary: string): WorkflowRun {
  const previous = workflowStages.indexOf(run.currentStage);
  const next = workflowStages.indexOf(stage);
  if (next < previous || next > previous + 1) throw new Error("WORKFLOW_STAGE_ORDER_INVALID");
  const now = new Date().toISOString();
  const terminal = stage === "AWAITING_STAFF" || stage === "RESOLVED";
  return { ...run, currentStage: stage, status: status === "REQUIRES_REVIEW" || run.status === "REQUIRES_REVIEW" ? "REQUIRES_REVIEW" : terminal ? "COMPLETED" : "RUNNING", completedAt: terminal ? now : null, outcomes: [...run.outcomes, { stage, status, summary, at: now }] };
}
