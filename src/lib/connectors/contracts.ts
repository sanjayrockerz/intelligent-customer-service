import type { ChannelConnection, NormalizedInboundMessage } from "@/lib/channels/types";

export interface EmailConnector {
  readonly channel: "EMAIL";
  status(): "NOT_CONFIGURED" | "LIVE_CONFIGURED";
  verifyWebhook(rawBody: string, headers: { id: string | null; timestamp: string | null; signature: string | null }): boolean;
  normalizeInbound(payload: unknown, connection: ChannelConnection): NormalizedInboundMessage;
  sendApprovedReply(input: { recipient: string; subject?: string; text: string; idempotencyKey: string; messageReference?: string }): Promise<{ providerMessageId: string }>;
}

export interface WhatsAppConnector {
  readonly channel: "WHATSAPP";
  status(): "NOT_CONFIGURED" | "LIVE_CONFIGURED";
  verifyWebhook(rawBody: string, signature: string | null): boolean;
  normalizeInbound(payload: unknown, connection: ChannelConnection): NormalizedInboundMessage[];
  sendApprovedReply(input: { recipient: string; text: string; lastInboundAt: string; idempotencyKey: string }): Promise<{ providerMessageId: string }>;
}
