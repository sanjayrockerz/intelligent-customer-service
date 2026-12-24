import { NextResponse } from "next/server";
import { demoContext } from "@/lib/demo/session";
import { demoEnabled, demoState } from "@/lib/demo/store";
import { buildForecast } from "@/lib/forecasting/forecast";
export async function GET(request: Request) { if (!demoEnabled()) return NextResponse.json({ error: "Local forecasts are disabled." }, { status: 404 }); const context = await demoContext(); if (!context) return NextResponse.json({ error: "Select an organization." }, { status: 401 }); const horizon = new URL(request.url).searchParams.get("horizon") === "14" ? 14 : 7; const state = demoState(); const org = state.organizations.find((item) => item.id === context.organizationId)!; const timestamps = state.tickets.filter((ticket) => ticket.organizationId === context.organizationId).map((ticket) => ticket.createdAt); return NextResponse.json({ forecast: buildForecast(timestamps, { horizonDays: horizon, timezone: org.timezone }), synthetic: true }); }
