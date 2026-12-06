import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

import { isDatabaseConfigured } from "@/lib/prisma";
import { dispatchServerEvent } from "@/lib/tracking/server";
import { isTrackingEventName, type TrackingIngestBody, type TrackingPayload } from "@/lib/tracking/types";

/**
 * POST /api/tracking/event — public server-side tracking ingestion.
 *
 * The browser helper (lib/tracking/client.ts) POSTs the same event_id it sent
 * to Meta Pixel / GTM / GA4. This endpoint:
 *   • extracts real client IP (x-forwarded-for / x-real-ip) + User-Agent
 *   • takes `_fbp` / `_fbc` from the body, falling back to request cookies
 *   • dispatches Meta CAPI + GA4 Measurement Protocol (with SHA-256 hashed
 *     PII when present) and writes TrackingEventLog rows
 *
 * Excluded from the admin middleware gate (public endpoint by design).
 * Events are best-effort: the response is always 200/202 so storefront
 * flows never break on tracking problems.
 */
export async function POST(request: NextRequest) {
  let body: TrackingIngestBody;
  try {
    body = (await request.json()) as TrackingIngestBody;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.eventId || typeof body.eventId !== "string" || body.eventId.length > 80) {
    return NextResponse.json({ ok: false, error: "eventId (uuid) required" }, { status: 400 });
  }
  if (!isTrackingEventName(String(body.eventName ?? ""))) {
    return NextResponse.json({ ok: false, error: "Unknown eventName" }, { status: 400 });
  }
  const payload = (body.payload && typeof body.payload === "object" ? body.payload : {}) as TrackingPayload;

  // real client IP behind proxies / Vercel
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    null;
  const userAgent = request.headers.get("user-agent");

  // cookies serve as fallback when the client could not read them (httpOnly not used here, but privacy extensions exist)
  let fbp = body.fbp ?? null;
  let fbc = body.fbc ?? null;
  if (!fbp || !fbc) {
    try {
      const cookieStore = await cookies();
      fbp = fbp ?? cookieStore.get("_fbp")?.value ?? null;
      fbc = fbc ?? cookieStore.get("_fbc")?.value ?? null;
    } catch {
      /* cookies unavailable in some contexts */
    }
  }

  if (!isDatabaseConfigured()) {
    // no DB → nowhere to log, nothing to configure; acknowledge politely
    return NextResponse.json({ ok: true, skipped: "database-not-configured" }, { status: 202 });
  }

  const result = await dispatchServerEvent({
    eventId: body.eventId,
    eventName: body.eventName,
    payload,
    clientIp: ip,
    userAgent,
    fbp,
    fbc,
    gaClientId: body.gaClientId ?? null,
    eventSourceUrl: body.pageUrl ?? null,
  });

  return NextResponse.json({ ok: true, meta: result.meta.status, ga4: result.ga4.status }, { status: 202 });
}

/** Health/registration ping. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    hint: "POST {eventId, eventName, payload, fbp, fbc, gaClientId, pageUrl} here",
    events: ["PageView", "ViewContent", "AddToCart", "InitiateCheckout", "Purchase", "Search"],
  });
}
