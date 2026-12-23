import { NextResponse } from "next/server";
import { currentUser } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await currentUser();
  if (!supabase || !profile) return NextResponse.json({ error: "Sign in to view this ticket." }, { status: 401 });
  const { data: ticket, error } = await supabase.from("tickets").select("*,agents(display_name),ticket_messages(id,body,message_type,created_at,author_id),ticket_events(id,event_type,metadata,created_at,actor_id)").eq("id", id).maybeSingle();
  if (error || !ticket) return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
  return NextResponse.json({ ticket });
}
