/**
 * RedX Courier adapter
 * ────────────────────
 * Portal  : https://app.redx.com.bd
 * API base: https://openapi.redx.com.bd/v1.0.0
 * Auth    : `Authorization: Bearer <api-token>`
 *
 *  POST /parcels           → { tracking_id, consignment_id?, ... }
 *  GET  /parcels/{id}      → { parcel_status / order_status, ... }
 *  GET  /pickup-store      → pickup stores / area ids (used by test ping)
 *
 * `extra` config:
 *   defaultAreaId      — RedX delivery_area_id used when no zone mapping matches
 *   areaIdByZone       — { "<delivery zone name>": "<area id>" } mapping
 *   parcelType         — RedX `type` field (default "ALL")
 */

import type { ConsignmentInput, ConsignmentResult, CourierAdapter, CourierCredentials, CourierStatusResult } from "./types";
import { courierFetch, courierJson } from "./types";

const DEFAULT_BASE = "https://openapi.redx.com.bd/v1.0.0";

interface RedxParcelResponse {
  tracking_id?: string;
  trackingId?: string;
  consignment_id?: string;
  parcel_status?: string;
  order_status?: string;
  message?: string;
  detail?: string;
}

function str(extra: Record<string, unknown>, key: string): string | null {
  const v = extra[key];
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function resolveAreaId(cred: CourierCredentials, zoneName?: string | null): string | null {
  const mapRaw = cred.extra["areaIdByZone"];
  if (zoneName && mapRaw && typeof mapRaw === "object" && !Array.isArray(mapRaw)) {
    const value = (mapRaw as Record<string, unknown>)[zoneName];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return str(cred.extra, "defaultAreaId");
}

export const redxAdapter: CourierAdapter = {
  provider: "REDX",

  portalUrl(trackingCode) {
    return `https://app.redx.com.bd/parcel-tracking?tracking_id=${encodeURIComponent(trackingCode)}`;
  },

  async createConsignment(cred, input: ConsignmentInput): Promise<ConsignmentResult> {
    if (!cred.apiKey) return { ok: false, error: "RedX API Token কনফিগার করা হয়নি — /admin/couriers এ সেট করুন।" };
    const areaId = resolveAreaId(cred, input.zoneName ?? null);
    if (!areaId) {
      return {
        ok: false,
        error: "RedX Delivery Area ID কনফিগার করা হয়নি — এক্সট্রা কনফিগে defaultAreaId বা areaIdByZone সেট করুন।",
      };
    }

    const base = cred.apiUrl || DEFAULT_BASE;
    try {
      const res = await courierFetch(`${base}/parcels`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cred.apiKey}`, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          customer_name: input.recipientName,
          customer_phone: input.recipientPhone,
          delivery_area_id: Number(areaId) || areaId,
          delivery_area: input.zoneName ?? "—",
          customer_address: input.recipientAddress,
          collection_amount: Math.max(0, Math.round(input.codAmount)),
          parcel_weight: Math.max(1, Math.round(input.weightGrams ?? 500)),
          type: str(cred.extra, "parcelType") ?? "ALL",
          order_id: input.orderNumber,
        }),
      });
      const { data, text } = await courierJson<RedxParcelResponse>(res);
      const trackingId = data?.tracking_id ?? data?.trackingId;
      if (!res.ok || !trackingId) {
        const msg = data?.message ?? data?.detail ?? text.slice(0, 180) ?? `HTTP ${res.status}`;
        return { ok: false, error: `RedX পার্সেল তৈরি ব্যর্থ (${res.status}): ${msg}` };
      }
      return {
        ok: true,
        trackingCode: trackingId,
        consignmentId: data?.consignment_id,
        courierStatus: data?.parcel_status ?? data?.order_status ?? undefined,
        raw: `tracking_id=${trackingId}`,
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? `RedX API: ${err.message}` : "RedX API সংযোগ ব্যর্থ" };
    }
  },

  async fetchStatus(cred, trackingCode): Promise<CourierStatusResult> {
    if (!cred.apiKey) return { ok: false, error: "RedX API Token অসম্পূর্ণ" };
    const base = cred.apiUrl || DEFAULT_BASE;
    try {
      const res = await courierFetch(`${base}/parcels/${encodeURIComponent(trackingCode)}`, {
        headers: { Authorization: `Bearer ${cred.apiKey}`, Accept: "application/json" },
      });
      const { data } = await courierJson<RedxParcelResponse>(res);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      return { ok: true, status: data?.parcel_status ?? data?.order_status ?? undefined, raw: JSON.stringify(data).slice(0, 240) };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "RedX status fetch failed" };
    }
  },

  async testConnection(cred) {
    if (!cred.apiKey) return { ok: false, message: "API Token পূরণ করুন" };
    try {
      const res = await courierFetch(`${cred.apiUrl || DEFAULT_BASE}/pickup-store`, {
        headers: { Authorization: `Bearer ${cred.apiKey}`, Accept: "application/json" },
      });
      if (res.status === 401 || res.status === 403) return { ok: false, message: "API Token অবৈধ (৪০১)" };
      if (!res.ok) return { ok: false, message: `RedX API HTTP ${res.status}` };
      return { ok: true, message: "RedX API টোকেন গ্রহণযোগ্য — পিকআপ স্টোর লিস্ট সফল" };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : "সংযোগ ব্যর্থ" };
    }
  },
};
