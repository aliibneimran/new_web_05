import { NextRequest, NextResponse } from "next/server";
import type { CourierProvider } from "@prisma/client";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { STORE_SETTING_KEYS } from "@/lib/constants";
import { ingestCourierWebhook } from "@/lib/admin/courier-service";

/**
 * POST /api/webhooks/courier?provider=steadfast|pathao|redx
 *
 * Courier status webhooks (live sync):
 *   • Steadfast → via a relay/integration that forwards tracking status
 *   • Pathao    → merchant webhook events
 *   • RedX      → parcel status events
 *
 * Auth: `X-Webhook-Secret` header (or ?secret=) must match the configured
 * secret — StoreSetting `courier_webhook_secret` (set from /admin/couriers)
 * with env COURIER_WEBHOOK_SECRET fallback. Zero hardcoded credentials.
 *
 * Payload shapes accepted (provider-specific, normalized here):
 *   { consignment_id?, tracking_id?, trackingcode?, tracking_code?,
 *     order_status?, parcel_status?, delivery_status?, status?, data?: {...} }
 *
 * Effect: stores Order.courierStatus (+ history note) and, for unambiguous
 * delivered/returned events, advances the order through the validated engine
 * transition (stock restore / referral settlement included).
 */
export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Database not configured" }, { status: 503 });
  }

  // ── secret check ──
  const url = new URL(request.url);
  const providerParam = (url.searchParams.get("provider") ?? "").toUpperCase();
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const provider = ((body.provider as string) ?? providerParam ?? "").toUpperCase() as CourierProvider;
  if (!["STEADFAST", "PATHAO", "REDX"].includes(provider)) {
    return NextResponse.json(
      { ok: false, error: "Unknown provider — pass ?provider= or body.provider (STEADFAST|PATHAO|REDX)" },
      { status: 400 }
    );
  }

  let expected = process.env.COURIER_WEBHOOK_SECRET ?? "";
  try {
    const row = await prisma.storeSetting.findUnique({ where: { key: STORE_SETTING_KEYS.COURIER_WEBHOOK_SECRET } });
    if (row && typeof row.value === "string" && row.value.trim()) expected = row.value.trim();
  } catch {
    // fall back to env-only
  }
  if (!expected) {
    return NextResponse.json(
      { ok: false, error: "Webhook secret not configured — set courier_webhook_secret in /admin/couriers" },
      { status: 503 }
    );
  }

  const supplied = request.headers.get("x-webhook-secret") ?? url.searchParams.get("secret") ?? "";
  const secretOk = supplied.length > 0 && supplied === expected;

  // ── normalize payload ──
  const data = (body.data && typeof body.data === "object" ? body.data : body) as Record<string, unknown>;
  const pick = (keys: string[]): string | null => {
    for (const k of keys) {
      const v = data[k] ?? body[k];
      if (typeof v === "string" && v.trim()) return v.trim();
      if (typeof v === "number") return String(v);
    }
    return null;
  };

  const consignmentId = pick(["consignment_id", "consignmentId", "consignment-id"]);
  const trackingCode = pick(["trackingcode", "tracking_id", "trackingId", "tracking_code", "trackingCode", "merchant_order_id"]);
  const status =
    pick(["order_status", "parcel_status", "delivery_status", "status", "event", "type"]) ?? "unknown";

  const result = await ingestCourierWebhook({
    provider,
    consignmentId,
    trackingCode,
    status,
    secretOk,
    raw: JSON.stringify(body).slice(0, 2000),
  });

  return NextResponse.json(result, { status: result.ok ? 200 : result.error === "Webhook secret invalid" ? 401 : 422 });
}

/** Lightweight health/registration ping for courier webhook consoles. */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  return NextResponse.json({
    ok: true,
    hint: "POST status events here with ?provider= and X-Webhook-Secret header",
    providers: ["STEADFAST", "PATHAO", "REDX"],
    secretConfigured: Boolean(process.env.COURIER_WEBHOOK_SECRET),
    providerParam: url.searchParams.get("provider") ?? null,
  });
}
