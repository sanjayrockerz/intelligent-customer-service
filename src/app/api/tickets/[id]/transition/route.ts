import { NextResponse } from "next/server";
import { currentUser } from "@/lib/supabase/server";
import { transitionInput } from "@/lib/validation";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await currentUser();
  if (!supabase || !profile) return NextResponse.json({ error: "Sign in to update ticket status." }, { status: 401 });
  const input = transitionInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Invalid status update." }, { status: 400 });
  const { data, error } = await supabase.rpc("transition_ticket", { p_ticket: id, p_to: input.data.status, p_expected_version: input.data.version });
  if (error) return NextResponse.json({ error: error.code === "40001" ? "This ticket changed. Refresh and retry." : error.code === "42501" ? "You cannot update this ticket." : "That status change is not allowed." }, { status: error.code === "42501" ? 403 : 409 });
  return NextResponse.json({ ticket: data });
}
