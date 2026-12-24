export type OperationOutcome = "ok" | "error" | "rejected";
export function requestIds(request: Request) {
  const candidate = request.headers.get("x-request-id");
  const requestId = candidate && /^[a-zA-Z0-9._:-]{8,100}$/.test(candidate) ? candidate : crypto.randomUUID();
  const traceparent = request.headers.get("traceparent"); const traceId = traceparent?.match(/^[\da-f]{2}-([\da-f]{32})-[\da-f]{16}-[\da-f]{2}$/i)?.[1];
  return { requestId, traceId };
}
export function logOperation(input: { requestId: string; traceId?: string; route: string; operation: string; durationMs: number; outcome: OperationOutcome; organizationId?: string; stage?: string; connector?: string; retryCount?: number }) {
  const record = { timestamp: new Date().toISOString(), severity: input.outcome === "error" ? "ERROR" : "INFO", ...input };
  console.info(JSON.stringify(record));
}
