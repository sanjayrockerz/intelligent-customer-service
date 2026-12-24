import { z } from "zod";
import type { NormalizedInboundMessage, ChannelConnection } from "./types";

const channels = ["WEB", "EMAIL", "WHATSAPP"] as const;

const inboundSchema = z.object({
  organizationId: z.string().min(1), channel: z.enum(channels), channelConnectionId: z.string().min(1),
  providerMessageId: z.string().min(1).max(250), externalConversationId: z.string().max(250).optional(),
  senderIdentifier: z.string().min(1).max(250), receivedAt: z.string().datetime(), subject: z.string().max(300).optional(),
  text: z.string().trim().min(1).max(12000),
});

export function normalizeInbound(input: unknown, connection: ChannelConnection): NormalizedInboundMessage {
  const parsed = inboundSchema.parse(input);
  if (parsed.organizationId !== connection.organizationId || parsed.channel !== connection.channel || parsed.channelConnectionId !== connection.id) throw new Error("CHANNEL_CONNECTION_MISMATCH");
  return parsed;
}
