import { NextResponse } from "next/server";
import { demoEnabled } from "@/lib/demo/store";
import { demoContext } from "@/lib/demo/session";
import { evaluateDemoSla } from "@/lib/jobs/sla";
import { logOperation, requestIds } from "@/lib/observability/telemetry";

export async function POST(request: Request) {
  if (!demoEnabled()) return NextResponse.json({ error: "Demo job route is disabled." }, { status: 404 });
  const context = await demoContext(); if (!context || !["owner", "supervisor"].includes(context.role)) return NextResponse.json({ error: "Supervisor authorization is required." }, { status: 403 });
  const started = performance.now(); const result = evaluateDemoSla(context.organizationId); logOperation({ ...requestIds(request), route: "/api/internal/jobs/sla-evaluate", operation: "sla.evaluate", durationMs: Math.round(performance.now()-started), outcome: "ok", organizationId: context.organizationId, retryCount: result.duplicates }); return NextResponse.json(result);
}
