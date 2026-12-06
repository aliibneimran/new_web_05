import "server-only";

/**
 * Server-side tracking dispatchers — Meta Conversions API (CAPI) and GA4
 * Measurement Protocol. Every attempt (SUCCESS / FAILED / SKIPPED) is logged
 * into TrackingEventLog so /admin/settings → "ট্র্যাকিং লগ" can show exactly
 * what was sent and what the platform answered.
 *
 * Zero hardcoded credentials: pixel id / CAPI token / GA4 id+secret come from
 * StoreSetting (admin-managed) via getTrackingSettings().
 *
 * Guarantees:
 *   • never throws — dispatch failures must never break a checkout
 *   • deduplication — the same `event_id` the browser pixel used is forwarded
 *     to CAPI (Meta drops the duplicate; server event is the reliable one)
 */

import { createHash, randomUUID } from "node:crypto";

import type { Prisma } from "@prisma/client";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { getTrackingSettings } from "@/lib/storefront/tracking";
import { GA4_EVENT_MAP, type TrackingEventName, type TrackingPayload } from "./types";

/* ───────────────────────────── PII hashing ───────────────────────────── */

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value.trim().toLowerCase(), "utf8").digest("hex");
}

/** BD phone → 8801XXXXXXXXX → SHA-256 (Meta `ph` requirement). */
export function hashPhoneBd(rawPhone: string): string | null {
  let digits = rawPhone.replace(/\D/g, "");
  if (digits.startsWith("880")) digits = `0${digits.slice(3)}`;
  if (digits.length === 10 && digits.startsWith("1")) digits = `0${digits}`;
  if (!/^01[3-9]\d{8}$/.test(digits)) return null;
  return sha256Hex(`880${digits.slice(1)}`);
}

/* ────────────────────────── input & result types ─────────────────────── */

export interface ServerEventUser {
  email?: string | null;
  phone?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  city?: string | null;
}

export interface ServerEventInput {
  eventId: string;
  eventName: TrackingEventName;
  payload?: TrackingPayload;
  user?: ServerEventUser;
  clientIp?: string | null;
  userAgent?: string | null;
  fbp?: string | null;
  fbc?: string | null;
  gaClientId?: string | null;
  eventSourceUrl?: string | null;
}

export interface PlatformDispatchResult {
  status: "SUCCESS" | "FAILED" | "SKIPPED";
  httpStatus?: number;
  message?: string;
  /** platform response digest (e.g. Meta events_received) */
  response?: unknown;
}

export interface DispatchResult {
  meta: PlatformDispatchResult;
  ga4: PlatformDispatchResult;
}

/* ────────────────────────── TrackingEventLog ─────────────────────────── */

async function logAttempt(
  input: ServerEventInput,
  platform: "META" | "GA4",
  result: PlatformDispatchResult,
  requestPayload: Record<string, unknown>
): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    await prisma.trackingEventLog.create({
      data: {
        eventId: input.eventId,
        eventName: input.eventName,
        platform,
        status: result.status,
        requestPayload: requestPayload as Prisma.InputJsonValue,
        responsePayload:
          result.response !== undefined ? (result.response as Prisma.InputJsonValue) : undefined,
        errorMessage: result.status === "FAILED" ? result.message ?? null : null,
      },
    });
  } catch (error) {
    console.error("[tracking] failed to write TrackingEventLog:", error);
  }
}

/* ─────────────────────── Meta Conversions API ────────────────────────── */

interface MetaEventUser {
  client_ip_address?: string;
  client_user_agent?: string;
  fbp?: string;
  fbc?: string;
  em?: string[];
  ph?: string[];
  fn?: string[];
  ln?: string[];
  ct?: string[];
  country?: string[];
}

interface MetaEvent {
  event_name: string;
  event_time: number;
  event_id: string;
  event_source_url?: string;
  action_source: string;
  user_data: MetaEventUser;
  custom_data?: Record<string, unknown>;
}

function buildMetaUser(input: ServerEventInput): MetaEventUser {
  const user: MetaEventUser = { country: [sha256Hex("bd")] };
  if (input.clientIp) user.client_ip_address = input.clientIp;
  if (input.userAgent) user.client_user_agent = input.userAgent;
  if (input.fbp) user.fbp = input.fbp;
  if (input.fbc) user.fbc = input.fbc;
  const email = input.user?.email?.trim();
  if (email) user.em = [sha256Hex(email)];
  const phone = input.user?.phone;
  if (phone) {
    const hashed = hashPhoneBd(phone);
    if (hashed) user.ph = [hashed];
  }
  const first = input.user?.firstName?.trim();
  if (first) user.fn = [sha256Hex(first)];
  const last = input.user?.lastName?.trim();
  if (last) user.ln = [sha256Hex(last)];
  const city = input.user?.city?.trim();
  if (city) user.ct = [sha256Hex(city)];
  return user;
}

function buildCustomData(input: ServerEventInput): Record<string, unknown> {
  const payload = input.payload ?? {};
  const custom: Record<string, unknown> = {
    currency: typeof payload.currency === "string" ? payload.currency : "BDT",
  };
  if (typeof payload.value === "number") custom.value = payload.value;
  if (typeof payload.num_items === "number") custom.num_items = payload.num_items;
  if (typeof payload.order_id === "string") custom.order_id = payload.order_id;
  if (Array.isArray(payload.contents) && payload.contents.length > 0) {
    custom.contents = payload.contents;
    custom.content_type = "product";
  }
  if (Array.isArray(payload.content_ids) && payload.content_ids.length > 0) {
    custom.content_ids = payload.content_ids;
    custom.content_type = "product";
  }
  return custom;
}

async function dispatchMeta(input: ServerEventInput, testEventCode: string): Promise<PlatformDispatchResult> {
  const settings = await getTrackingSettings();
  if (!settings.metaPixelId || !settings.metaCapiAccessToken) {
    return { status: "SKIPPED", message: "Meta Pixel ID / CAPI token কনফিগার করা হয়নি" };
  }

  const event: MetaEvent = {
    event_name: input.eventName,
    event_time: Math.floor(Date.now() / 1000),
    event_id: input.eventId,
    action_source: "website",
    user_data: buildMetaUser(input),
    custom_data: buildCustomData(input),
  };
  if (input.eventSourceUrl) event.event_source_url = input.eventSourceUrl;

  const body: Record<string, unknown> = { data: [event] };
  const code = testEventCode || settings.metaTestEventCode;
  if (code) body.test_event_code = code;

  const requestPayload = {
    endpoint: `https://graph.facebook.com/v21.0/${settings.metaPixelId}/events`,
    eventId: input.eventId,
    eventName: input.eventName,
    hasTestEventCode: Boolean(code),
    event,
  };

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(settings.metaPixelId)}/events?access_token=${encodeURIComponent(settings.metaCapiAccessToken)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      }
    );
    const text = await res.text();
    let parsed: unknown = text.slice(0, 500);
    try {
      parsed = JSON.parse(text);
    } catch {
      /* keep text digest */
    }
    if (!res.ok) {
      return { status: "FAILED", httpStatus: res.status, message: `Meta CAPI HTTP ${res.status}`, response: parsed };
    }
    const received =
      parsed && typeof parsed === "object" && "events_received" in (parsed as Record<string, unknown>)
        ? (parsed as { events_received: number }).events_received
        : undefined;
    return { status: "SUCCESS", httpStatus: res.status, message: `events_received=${received ?? "?"}`, response: parsed };
  } catch (error) {
    return { status: "FAILED", message: error instanceof Error ? error.message : "Meta CAPI fetch failed" };
  }
}

/* ───────────────────── GA4 Measurement Protocol ─────────────────────── */

async function dispatchGa4(input: ServerEventInput): Promise<PlatformDispatchResult> {
  const settings = await getTrackingSettings();
  if (!settings.ga4MeasurementId || !settings.ga4ApiSecret) {
    return { status: "SKIPPED", message: "GA4 Measurement ID / API Secret কনফিগার করা হয়নি" };
  }

  const clientId = input.gaClientId || randomUUID();
  const event = {
    name: GA4_EVENT_MAP[input.eventName] ?? input.eventName,
    params: {
      ...(input.payload ?? {}),
      engagement_time_msec: 100,
      ...(input.eventSourceUrl ? { page_location: input.eventSourceUrl } : {}),
    },
  };
  const body = { client_id: clientId, events: [event] };
  const requestPayload = {
    endpoint: `https://www.google-analytics.com/mp/collect`,
    measurementId: settings.ga4MeasurementId,
    eventId: input.eventId,
    eventName: event.name,
    body,
  };

  try {
    const res = await fetch(
      `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(settings.ga4MeasurementId)}&api_secret=${encodeURIComponent(settings.ga4ApiSecret)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      }
    );
    // MP responds 2xx with an empty body on success
    if (!res.ok) {
      return { status: "FAILED", httpStatus: res.status, message: `GA4 MP HTTP ${res.status}` };
    }
    return { status: "SUCCESS", httpStatus: res.status, message: "GA4 MP accepted" };
  } catch (error) {
    return { status: "FAILED", message: error instanceof Error ? error.message : "GA4 MP fetch failed" };
  }
}

/* ────────────────────────── unified dispatch ─────────────────────────── */

/**
 * Dispatch one event to both platforms and log both attempts.
 * testEventCode overrides the stored Meta test code (used by the admin
 * "Test Event" button).
 */
export async function dispatchServerEvent(
  input: ServerEventInput,
  testEventCode = ""
): Promise<DispatchResult> {
  const [meta, ga4] = await Promise.all([
    dispatchMeta(input, testEventCode),
    dispatchGa4(input),
  ]);

  const settings = await getTrackingSettings();
  await Promise.all([
    logAttempt(input, "META", meta, {
      pixelId: settings.metaPixelId,
      eventId: input.eventId,
      eventName: input.eventName,
      ...(meta.response !== undefined ? { response: meta.response } : {}),
    }),
    logAttempt(input, "GA4", ga4, {
      measurementId: settings.ga4MeasurementId,
      eventId: input.eventId,
      eventName: GA4_EVENT_MAP[input.eventName] ?? input.eventName,
    }),
  ]);

  return { meta, ga4 };
}

/* ───────────────── guaranteed server-side Purchase ───────────────────── */

export interface PurchaseLine {
  productId: string | null;
  variantId: string | null;
  productName: string;
  sku: string | null;
  unitPrice: number;
  quantity: number;
}

/**
 * Fire the guaranteed server-side Purchase for a placed order.
 * Called (fire-and-forget) from the order-creation handler right after the
 * atomic transaction commits. The eventId must be the SAME UUID the browser
 * pixel used (passed via the checkout payload) so Meta deduplicates.
 */
export async function dispatchPurchaseEvent(input: {
  eventId: string;
  orderNumber: string;
  total: number;
  currency?: string;
  lines: PurchaseLine[];
  customerName: string;
  customerPhone: string;
  city?: string | null;
  clientIp?: string | null;
  userAgent?: string | null;
  fbp?: string | null;
  fbc?: string | null;
  gaClientId?: string | null;
  eventSourceUrl?: string | null;
}): Promise<DispatchResult> {
  const contents = input.lines.map((l) => ({
    id: l.sku ?? l.productId ?? l.variantId ?? l.productName,
    quantity: l.quantity,
    item_price: l.unitPrice,
  }));
  return dispatchServerEvent({
    eventId: input.eventId,
    eventName: "Purchase",
    payload: {
      value: input.total,
      currency: input.currency ?? "BDT",
      contents,
      content_ids: contents.map((c) => c.id),
      content_type: "product",
      num_items: input.lines.reduce((s, l) => s + l.quantity, 0),
      order_id: input.orderNumber,
    },
    user: {
      phone: input.customerPhone,
      firstName: input.customerName,
      city: input.city ?? null,
    },
    clientIp: input.clientIp,
    userAgent: input.userAgent,
    fbp: input.fbp,
    fbc: input.fbc,
    gaClientId: input.gaClientId,
    eventSourceUrl: input.eventSourceUrl,
  });
}
