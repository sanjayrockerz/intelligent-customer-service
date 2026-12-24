import type { ChannelConnection, NormalizedInboundMessage } from "@/lib/channels/types";
import { verifyWhatsAppSignature } from "@/lib/channels/signature";
import type { WhatsAppConnector } from "./contracts";

type WhatsAppInbound = { id?: string; from?: string; timestamp?: string; type?: string; text?: { body?: string }; context?: { id?: string } };
type WhatsAppWebhook = { entry?: Array<{ changes?: Array<{ value?: { messages?: WhatsAppInbound[] } }> }> };

export class WhatsAppCloudConnector implements WhatsAppConnector {
  readonly channel = "WHATSAPP" as const;
  status() { return process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_VERIFY_TOKEN ? "LIVE_CONFIGURED" as const : "NOT_CONFIGURED" as const; }
  verifyWebhook(raw: string, signature: string | null) { return verifyWhatsAppSignature(raw, signature, process.env.WHATSAPP_APP_SECRET ?? ""); }
  normalizeInbound(payload: unknown, connection: ChannelConnection): NormalizedInboundMessage[] {
    const root = payload as WhatsAppWebhook;
    const messages = root?.entry?.flatMap((e) => e.changes?.flatMap((c) => c.value?.messages ?? []) ?? []) ?? [];
    return messages.map((message) => {
      if (!message.id || !message.from || message.type !== "text" || !message.text?.body) throw new Error("WHATSAPP_UNSUPPORTED_MESSAGE_TYPE");
      return { organizationId: connection.organizationId, channel: "WHATSAPP", channelConnectionId: connection.id, providerMessageId: message.id, externalConversationId: message.from, senderIdentifier: message.from, receivedAt: new Date(Number(message.timestamp ?? Math.floor(Date.now() / 1000)) * 1000).toISOString(), text: message.text.body };
    });
  }
  async sendApprovedReply(input: { recipient: string; text: string; lastInboundAt: string; idempotencyKey: string }) {
    const token = process.env.WHATSAPP_ACCESS_TOKEN; const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (!token || !phoneId) throw new Error("WHATSAPP_NOT_CONFIGURED");
    const withinWindow = Date.now() - new Date(input.lastInboundAt).getTime() <= 24 * 60 * 60 * 1000;
    const template = process.env.WHATSAPP_APPROVED_TEMPLATE_NAME;
    if (!withinWindow && !template) throw new Error("WHATSAPP_SERVICE_WINDOW_CLOSED");
    const apiVersion = process.env.WHATSAPP_GRAPH_API_VERSION ?? "v27.0";
    const body = withinWindow ? { messaging_product: "whatsapp", recipient_type: "individual", to: input.recipient, type: "text", text: { body: input.text } } : { messaging_product: "whatsapp", to: input.recipient, type: "template", template: { name: template, language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE ?? "en_US" } } };
    const response = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneId}/messages`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
    if (response.status === 429 || response.status >= 500) throw new Error("WHATSAPP_TEMPORARY_PROVIDER_ERROR");
    if (!response.ok) throw new Error("WHATSAPP_PERMANENT_PROVIDER_ERROR");
    const result = await response.json() as { messages?: Array<{ id?: string }> };
    const providerMessageId = result.messages?.[0]?.id;
    if (!providerMessageId) throw new Error("WHATSAPP_PROVIDER_ID_MISSING");
    return { providerMessageId };
  }
}
