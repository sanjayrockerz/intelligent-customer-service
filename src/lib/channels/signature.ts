import { createHmac, timingSafeEqual } from "node:crypto";

function equalBytes(left: Buffer, right: Buffer) { return left.length === right.length && timingSafeEqual(left, right); }

export function verifyWhatsAppSignature(rawBody: string, header: string | null, appSecret: string) {
  if (!header?.startsWith("sha256=") || !appSecret) return false;
  const supplied = Buffer.from(header.slice(7), "hex");
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  return equalBytes(supplied, expected);
}

export function verifyResendWebhook(rawBody: string, headers: { id: string | null; timestamp: string | null; signature: string | null }, secret: string, now = Date.now()) {
  if (!headers.id || !headers.timestamp || !headers.signature || !secret) return false;
  const timestamp = Number(headers.timestamp);
  if (!Number.isFinite(timestamp) || Math.abs(now / 1000 - timestamp) > 300) return false;
  try {
    const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
    const expected = createHmac("sha256", key).update(`${headers.id}.${headers.timestamp}.${rawBody}`).digest("base64");
    return headers.signature.split(" ").some((versioned) => { const [version, value] = versioned.split(",", 2); return version === "v1" && equalBytes(Buffer.from(value ?? ""), Buffer.from(expected)); });
  } catch { return false; }
}
