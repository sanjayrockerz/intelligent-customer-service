import { NextResponse } from "next/server";
import { demoEnabled, demoSessionToken, demoState } from "@/lib/demo/store";
import { demoContext } from "@/lib/demo/session";

export async function GET() {
  if (!demoEnabled()) return NextResponse.json({ error: "Local demo is disabled." }, { status: 404 });
  const context = await demoContext(); const state = demoState();
  return NextResponse.json({ organizations: state.organizations.map(({ id, name, slug, status, timezone }) => ({ id, name, slug, status, timezone, active: context?.organizationId === id })), mode: "local in-memory demo; resets on restart" });
}

export async function POST(request: Request) {
  if (!demoEnabled()) return NextResponse.json({ error: "Local demo is disabled." }, { status: 404 });
  const body = await request.json().catch(() => null) as { organizationId?: string } | null;
  try {
    const token = demoSessionToken(body?.organizationId ?? ""); const response = NextResponse.json({ ok: true });
    response.cookies.set("resolveos_demo_session", token, { httpOnly: true, sameSite: "strict", secure: false, path: "/", maxAge: 60 * 60 * 8 }); return response;
  } catch { return NextResponse.json({ error: "Choose a listed demo organization." }, { status: 400 }); }
}
