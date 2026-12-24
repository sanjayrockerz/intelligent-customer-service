import { NextResponse } from "next/server";
import { demoContext } from "@/lib/demo/session";
import { demoEnabled, demoState } from "@/lib/demo/store";
export async function GET() { if (!demoEnabled()) return NextResponse.json({ error: "Local workflows are disabled." }, { status: 404 }); const context = await demoContext(); if (!context) return NextResponse.json({ error: "Select an organization." }, { status: 401 }); const state = demoState(); return NextResponse.json({ runs: state.runs.filter((run) => run.organizationId === context.organizationId).slice(0, 100) }); }
