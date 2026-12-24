import { NextResponse } from "next/server";
import { localLanguageModel, prioritize } from "@/lib/intelligence";
import { currentUser } from "@/lib/supabase/server";
import { ticketInput } from "@/lib/validation";

export async function GET(request: Request) {
  const { supabase, profile } = await currentUser();
  if (!supabase || !profile) return NextResponse.json({ error: "Sign in to view tickets." }, { status: 401 });
  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const status = url.searchParams.get("status");
  const query = url.searchParams.get("q");
  let tickets = supabase.from("tickets").select("id,public_reference,subject,category,priority,status,created_at,response_due_at,assigned_agent_id,agents(display_name)", { count: "exact" }).order("priority", { ascending: true }).order("created_at", { ascending: false }).range((page-1)*25, page*25-1);
  if (profile.role === "agent") { const { data } = await supabase.from("agents").select("id").eq("profile_id", profile.id).maybeSingle(); if (data) tickets = tickets.eq("assigned_agent_id", data.id); }
  if (status) tickets = tickets.eq("status", status);
  if (query) tickets = tickets.or(`subject.ilike.%${query.replace(/[%,()]/g, " ")}%,public_reference.ilike.%${query.replace(/[%,()]/g, " ")}%`);
  const { data, count, error } = await tickets;
  if (error) return NextResponse.json({ error: "Unable to load tickets." }, { status: 500 });
  return NextResponse.json({ tickets: data, total: count, page, pageSize: 25 });
}

export async function POST(request: Request) {
  const { supabase, profile } = await currentUser();
  if (!supabase || !profile) return NextResponse.json({ error: "Sign in to submit a support request." }, { status: 401 });
  if (profile.role !== "customer") return NextResponse.json({ error: "Only customer accounts can create requests." }, { status: 403 });
  const parsed = ticketInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the subject and description and try again.", fields: parsed.error.flatten().fieldErrors }, { status: 400 });
  const { subject, description } = parsed.data;
  const text = `${subject} ${description}`;
  const classification = await localLanguageModel.classifyTicket({ subject, description });
  const priority = prioritize(text, classification.category);
  const { data, error } = await supabase.rpc("create_ticket_intake_phase2", {
    p_subject: subject, p_description: description, p_category: classification.category, p_priority: priority.priority,
    p_classification: classification.explanation, p_signals: classification.matchedSignals, p_confidence: classification.confidence,
    p_score: priority.score, p_priority_explanation: priority.reasons.join("; "), p_response_minutes: priority.responseSlaMinutes,
    p_resolution_minutes: priority.resolutionSlaMinutes,
    p_sentiment: classification.sentiment, p_sentiment_reasons: classification.sentimentReasons,
    p_urgency: classification.urgency, p_urgency_reasons: classification.urgencyReasons,
  });
  if (error) return NextResponse.json({ error: error.code === "42501" ? "Customer access is required." : error.code === "P0001" ? "You have submitted several requests recently. Please try again later." : "We could not save your request. Please try again." }, { status: error.code === "42501" ? 403 : error.code === "P0001" ? 429 : 500 });
  return NextResponse.json({ ticket: data }, { status: 201 });
}
