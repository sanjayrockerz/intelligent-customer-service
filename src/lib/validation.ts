import { z } from "zod";
export const ticketInput = z.object({ subject: z.string().trim().min(3).max(160), description: z.string().trim().min(10).max(12000) });
export const messageInput = z.object({ body: z.string().trim().min(1).max(12000), internal: z.boolean().default(false) });
export const transitionInput = z.object({ status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]), version: z.number().int().positive() });
