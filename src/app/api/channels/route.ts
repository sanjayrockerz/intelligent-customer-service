import { NextResponse } from "next/server";
import { demoContext } from "@/lib/demo/session";
import { demoEnabled, demoState } from "@/lib/demo/store";
import { channelStatus } from "@/lib/demo/session";

export async function GET() {
  if (!demoEnabled()) return NextResponse.json({ error: "Channels API is available only in local demo mode." }, { status: 404 });
  const context = await demoContext(); if (!context) return NextResponse.json({ error: "Select a demo organization." }, { status: 401 });
  const state = demoState(); const connections = state.connections.filter((item) => item.organizationId === context.organizationId);
  const jobs = state.jobs.filter((job) => job.organizationId === context.organizationId);
  return NextResponse.json({ channels: connections.map((connection) => ({ ...connection, status: connection.channel === "WEB" ? "SIMULATION" : channelStatus(connection.channel), recentFailures: jobs.filter((job) => job.channelConnectionId === connection.id && job.status === "FAILED").length })), deliveries: jobs.slice(0, 20), simulation: true });
}
