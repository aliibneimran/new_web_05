/**
 * Courier adapter contract — shared by Steadfast / Pathao / RedX adapters and
 * the admin courier service. Adapters never throw raw network errors: every
 * result is `{ok, error}` so the UI (and webhooks) can render Bangla messages.
 */

import type { CourierProvider } from "@prisma/client";

export interface CourierCredentials {
  /** API base URL (DB `apiUrl` takes precedence over the documented default) */
  apiUrl: string;
  apiKey: string | null;
  secretKey: string | null;
  /** provider-specific extras (refresh token, store id, area mapping, ...) */
  extra: Record<string, unknown>;
}

export interface ConsignmentInput {
  orderNumber: string;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  /** cash to collect on delivery (total − paid); 0 for prepaid orders */
  codAmount: number;
  note?: string | null;
  /** delivery zone name (used by RedX area-id mapping) */
  zoneName?: string | null;
  weightGrams?: number | null;
  itemCount?: number | null;
}

export interface ConsignmentResult {
  ok: boolean;
  trackingCode?: string;
  consignmentId?: string;
  courierStatus?: string;
  /** short provider response digest kept for audit logs */
  raw?: string;
  error?: string;
}

export interface CourierStatusResult {
  ok: boolean;
  status?: string;
  raw?: string;
  error?: string;
}

export interface CourierAdapter {
  provider: CourierProvider;
  /** human-facing portal URL (deep-link a tracking code from the admin UI) */
  portalUrl(trackingCode: string): string;
  createConsignment(cred: CourierCredentials, input: ConsignmentInput): Promise<ConsignmentResult>;
  fetchStatus(cred: CourierCredentials, trackingCode: string, consignmentId?: string | null): Promise<CourierStatusResult>;
  /** light credential sanity check used by the /admin/couriers Test button */
  testConnection(cred: CourierCredentials): Promise<{ ok: boolean; message: string }>;
}

export const COURIER_LABELS: Record<CourierProvider, { bn: string; en: string }> = {
  STEADFAST: { bn: "স্টেডফাস্ট", en: "Steadfast" },
  PATHAO: { bn: "পাঠাও", en: "Pathao" },
  REDX: { bn: "রেডএক্স", en: "RedX" },
};

/**
 * Map a raw courier webhook/status string to an internal OrderStatus.
 * Deliberately conservative — only unambiguous terminal states are mapped;
 * every other courier status only updates Order.courierStatus.
 */
export function mapCourierStatusToOrderStatus(raw: string | undefined | null): "DELIVERED" | "RETURNED" | null {
  const s = (raw ?? "").toLowerCase();
  if (!s) return null;
  if (s.includes("deliver")) return "DELIVERED";
  if (s.includes("return")) return "RETURNED";
  return null;
}

/** fetch with a hard timeout so slow courier APIs never hang a server action. */
export async function courierFetch(url: string, init: RequestInit = {}, timeoutMs = 15_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

/** Parse a JSON body defensively — courier APIs return text on some errors. */
export async function courierJson<T = Record<string, unknown>>(res: Response): Promise<{ data: T | null; text: string }> {
  const text = await res.text();
  try {
    return { data: JSON.parse(text) as T, text };
  } catch {
    return { data: null, text };
  }
}
