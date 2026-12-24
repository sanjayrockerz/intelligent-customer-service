import { NextResponse } from "next/server";
import { demoEnabled } from "@/lib/demo/store";
export function GET() { return NextResponse.json({ status: "ok", service: "resolveos", mode: demoEnabled() ? "local-development-adapters-available" : "application-only", checks: { process: "ready", persistence: process.env.NEXT_PUBLIC_SUPABASE_URL ? "configured-not-verified" : "not-configured", scheduler: "not-configured" }, timestamp: new Date().toISOString() }); }
