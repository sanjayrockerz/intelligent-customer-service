export const channels = ["WEB", "EMAIL", "WHATSAPP"] as const;
export type Channel = (typeof channels)[number];

export type NormalizedInboundMessage = {
  organizationId: string;
  channel: Channel;
  channelConnectionId: string;
  providerMessageId: string;
  externalConversationId?: string;
  senderIdentifier: string;
  receivedAt: string;
  subject?: string;
  text: string;
};

export type ConnectorStatus = "NOT_CONFIGURED" | "SIMULATION" | "LIVE_CONFIGURED";
export type ChannelConnection = { id: string; organizationId: string; channel: Channel; status: ConnectorStatus; lastReceivedAt: string | null };
export type DeliveryStatus = "PENDING" | "PROCESSING" | "SENT" | "RETRY_WAIT" | "FAILED" | "SIMULATED_DELIVERED";
export type DeliveryJob = { id: string; organizationId: string; ticketId: string; channelConnectionId: string; messageId: string; channel: Channel; status: DeliveryStatus; attemptCount: number; nextAttemptAt: string; recipient?: string; subject?: string; body?: string; lastInboundAt?: string; threadId?: string; providerMessageId?: string; lastErrorCode?: string; createdAt: string; updatedAt: string };

export interface ChannelConnector {
  readonly channel: Channel;
  normalizeInbound(payload: unknown, connection: ChannelConnection): NormalizedInboundMessage;
  sendApprovedReply(input: { recipient: string; subject?: string; text: string; idempotencyKey: string }): Promise<{ providerMessageId: string }>;
}
