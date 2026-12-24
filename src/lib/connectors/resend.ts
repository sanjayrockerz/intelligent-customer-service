import type { ChannelConnection, NormalizedInboundMessage } from "@/lib/channels/types";
import { verifyResendWebhook } from "@/lib/channels/signature";
import type { EmailConnector } from "./contracts";

export class ResendEmailConnector implements EmailConnector {
  readonly channel = "EMAIL" as const;
  status() { return process.env.EMAIL_PROVIDER === "resend" && process.env.EMAIL_API_KEY && process.env.EMAIL_FROM_ADDRESS ? "LIVE_CONFIGURED" as const : "NOT_CONFIGURED" as const; }
  verifyWebhook(raw: string, headers: { id: string | null; timestamp: string | null; signature: string | null }) { return verifyResendWebhook(raw, headers, process.env.EMAIL_WEBHOOK_SECRET ?? ""); }
  normalizeInbound(payload: unknown, connection: ChannelConnection): NormalizedInboundMessage {
    const event = payload as { type?: string; data?: { email_id?: string; message_id?: string; in_reply_to?: string; references?: string; from?: string; to?: string[]; subject?: string; text?: string; created_at?: string } };
    const data = event?.data;
    if (event?.type !== "email.received" || !data?.email_id || !data.from || !data.text) throw new Error("EMAIL_BODY_UNAVAILABLE_OR_UNSUPPORTED");
    const threadReference = data.references?.trim().split(/\s+/)[0] ?? data.in_reply_to ?? data.message_id;
    return { organizationId: connection.organizationId, channel: "EMAIL", channelConnectionId: connection.id, providerMessageId: data.email_id, externalConversationId: threadReference, senderIdentifier: data.from, receivedAt: data.created_at ?? new Date().toISOString(), subject: data.subject, text: data.text };
  }
  async sendApprovedReply(input: { recipient: string; subject?: string; text: string; idempotencyKey: string; messageReference?: string }) {
    const key = process.env.EMAIL_API_KEY; const from = process.env.EMAIL_FROM_ADDRESS;
    if (process.env.EMAIL_PROVIDER !== "resend" || !key || !from) throw new Error("EMAIL_NOT_CONFIGURED");
    const threadHeaders = input.messageReference?.startsWith("<") ? { "In-Reply-To": input.messageReference, References: input.messageReference } : undefined;
    const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "Idempotency-Key": input.idempotencyKey }, body: JSON.stringify({ from, to: [input.recipient], subject: input.subject ?? "ResolveOS support reply", text: input.text, headers: threadHeaders }), signal: AbortSignal.timeout(10000) });
    if (response.status === 429 || response.status >= 500 || response.status === 409) throw new Error("EMAIL_TEMPORARY_PROVIDER_ERROR");
    if (!response.ok) throw new Error("EMAIL_PERMANENT_PROVIDER_ERROR");
    const result = await response.json() as { id?: string };
    if (!result.id) throw new Error("EMAIL_PROVIDER_ID_MISSING");
    return { providerMessageId: result.id };
  }
}
