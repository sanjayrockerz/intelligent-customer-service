import { NextResponse } from "next/server";
import { currentUser } from "@/lib/supabase/server";
import { messageInput } from "@/lib/validation";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, profile } = await currentUser();
  if (!supabase || !user || !profile) return NextResponse.json({ error: "Sign in to reply." }, { status: 401 });
  const input = messageInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Write a message before sending." }, { status: 400 });
  if (input.data.internal && profile.role === "customer") return NextResponse.json({ error: "Customers cannot add internal notes." }, { status: 403 });
  const { data: ticket } = await supabase.from("tickets").select("id,status,first_response_at").eq("id", id).maybeSingle();
  if (!ticket || ticket.status === "CLOSED") return NextResponse.json({ error: "This ticket cannot receive a reply." }, { status: 404 });
  const { data: message, error } = await supabase.rpc("add_ticket_message", { p_ticket:id, p_body:input.data.body, p_internal:input.data.internal });
  if (error) return NextResponse.json({ error: error.code === "42501" ? "You cannot reply to this ticket." : "Unable to save your message." }, { status: error.code === "42501" ? 403 : 400 });
  return NextResponse.json({ message }, { status: 201 });
}
