import { NextResponse } from "next/server";
import { localLanguageModel, prioritize } from "@/lib/intelligence";
import { retrieveEvidence } from "@/lib/knowledge";
import { ticketInput } from "@/lib/validation";

const articles = [
  { id: "billing-refunds", title: "Payment and refund status", category: "billing", tags: ["refund", "payment", "duplicate charge"], body: "Review payment status in billing history. Completed refunds can take several business days to appear. For a duplicate charge, share charge dates and the last four digits of the payment method." },
  { id: "technical-errors", title: "Troubleshooting app errors", category: "technical", tags: ["error", "crash", "bug", "timeout"], body: "Restart the app and check your network. If the error continues, note the exact message, when it began, and the device or browser you are using." },
  { id: "account-access", title: "Account access help", category: "account", tags: ["login", "password", "locked", "verification"], body: "Use password reset and check your inbox and spam folder for verification. If the account remains locked, contact support with the account email." },
  { id: "order-tracking", title: "Tracking an order", category: "delivery", tags: ["tracking", "shipment", "package", "order"], body: "Open order history to view tracking. If there has been no update beyond the estimated date, contact support with your order reference." },
];

export async function POST(request: Request) {
  const parsed = ticketInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a subject and a description of at least 10 characters." }, { status: 400 });
  const result = await localLanguageModel.classifyTicket(parsed.data);
  const priority = prioritize(`${parsed.data.subject} ${parsed.data.description}`, result.category);
  const evidence = retrieveEvidence(`${parsed.data.subject} ${parsed.data.description}`, articles, result.category);
  return NextResponse.json({ classification: result, priority, evidence, mode: "local-rules" });
}
