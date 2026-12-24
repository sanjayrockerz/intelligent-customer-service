import { NextResponse } from "next/server";
import { currentUser } from "@/lib/supabase/server";
import { localLanguageModel } from "@/lib/intelligence";
import { retrieveEvidence, type KnowledgeArticle } from "@/lib/knowledge";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await currentUser();
  if (!supabase || !profile) return NextResponse.json({ error: "Sign in to draft a reply." }, { status: 401 });
  if (profile.role === "customer") return NextResponse.json({ error: "Reply drafts are available to support staff." }, { status: 403 });
  const { data: ticket } = await supabase.from("tickets").select("id,subject,description,category,status").eq("id", id).maybeSingle();
  if (!ticket || ticket.status === "CLOSED") return NextResponse.json({ error: "This ticket cannot receive a draft." }, { status: 404 });
  const { data: articles, error } = await supabase.from("knowledge_articles").select("id,title,body,category,tags").eq("published", true).limit(500);
  if (error) return NextResponse.json({ error: "Knowledge articles are unavailable. Apply the Phase 2 migration first." }, { status: 503 });
  const evidence = retrieveEvidence(`${ticket.subject} ${ticket.description}`, (articles ?? []) as KnowledgeArticle[], ticket.category);
  const draft = await localLanguageModel.draftReply({ subject: ticket.subject, description: ticket.description, category: ticket.category, evidence });
  return NextResponse.json({ draft, evidence, reviewRequired: true });
}
