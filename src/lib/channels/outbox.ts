import { demoState } from "@/lib/demo/store";
import { channelStatus } from "@/lib/demo/session";
import { ResendEmailConnector } from "@/lib/connectors/resend";
import { WhatsAppCloudConnector } from "@/lib/connectors/whatsapp";

export async function processDemoDelivery(organizationId: string, jobId: string) {
  const state = demoState(); const job = state.jobs.find((item) => item.id === jobId && item.organizationId === organizationId);
  if (!job || !["PENDING", "RETRY_WAIT"].includes(job.status)) return { ok: false, error: "DELIVERY_JOB_NOT_CLAIMABLE" };
  if (job.attemptCount >= 5) { job.status = "FAILED"; job.lastErrorCode = "RETRY_LIMIT"; return { ok: false, error: job.lastErrorCode }; }
  if (new Date(job.nextAttemptAt) > new Date()) return { ok: false, error: "RETRY_NOT_DUE" };
  job.status = "PROCESSING"; job.attemptCount += 1; job.updatedAt = new Date().toISOString();
  try {
    if (channelStatus(job.channel) === "NOT_CONFIGURED" || job.channel === "WEB") { job.status = "SIMULATED_DELIVERED"; job.lastErrorCode = undefined; }
    else if (job.channel === "EMAIL") { const result = await new ResendEmailConnector().sendApprovedReply({ recipient: job.recipient!, subject: job.subject, text: job.body!, idempotencyKey: job.id, messageReference: job.threadId }); job.providerMessageId = result.providerMessageId; job.status = "SENT"; }
    else { const result = await new WhatsAppCloudConnector().sendApprovedReply({ recipient: job.recipient!, text: job.body!, lastInboundAt: job.lastInboundAt!, idempotencyKey: job.id }); job.providerMessageId = result.providerMessageId; job.status = "SENT"; }
    const ticket = state.tickets.find((item) => item.organizationId === organizationId && item.id === job.ticketId);
    const message = ticket?.messages.find((item) => item.id === job.messageId);
    if (message) message.deliveryStatus = job.status;
    if (ticket && (job.status === "SENT" || job.status === "SIMULATED_DELIVERED")) ticket.firstResponseAt ??= new Date().toISOString();
    job.updatedAt = new Date().toISOString(); return { ok: true, job };
  } catch (error) {
    const code = error instanceof Error && /^[A-Z0-9_]+$/.test(error.message) ? error.message : "PROVIDER_ERROR";
    const temporary = code.includes("TEMPORARY"); job.lastErrorCode = code;
    if (temporary && job.attemptCount < 5) { job.status = "RETRY_WAIT"; job.nextAttemptAt = new Date(Date.now() + Math.min(60, 2 ** (job.attemptCount - 1)) * 60_000).toISOString(); }
    else job.status = "FAILED";
    const ticket = state.tickets.find((item) => item.organizationId === organizationId && item.id === job.ticketId);
    const message = ticket?.messages.find((item) => item.id === job.messageId);
    if (message) message.deliveryStatus = job.status;
    job.updatedAt = new Date().toISOString(); return { ok: false, job, error: code };
  }
}
