/**
 * Steadfast Courier adapter
 * ────────────────────────
 * Portal  : https://portal.steadfast.com.bd
 * API base: https://portal.steadfast.com.bd/api/v1
 * Auth    : `Api-Key` + `Secret-Key` headers
 *
 *  POST /create_order            → { consignment_id, trackingcode, status }
 *  GET  /status_by_trackingcode/{code} → { delivery_status, status, ... }
 */

import type { ConsignmentInput, ConsignmentResult, CourierAdapter, CourierCredentials, CourierStatusResult } from "./types";
import { courierFetch, courierJson } from "./types";

const DEFAULT_BASE = "https://portal.steadfast.com.bd/api/v1";

interface SteadfastCreateResponse {
  consignment_id?: string;
  trackingcode?: string;
  status?: string;
  message?: string;
}

interface SteadfastStatusResponse {
  delivery_status?: string;
  status?: string;
  consignment?: { status?: string; cod?: number } | string;
}

function headers(cred: CourierCredentials): Record<string, string> {
  return {
    "Api-Key": cred.apiKey ?? "",
    "Secret-Key": cred.secretKey ?? "",
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

export const steadfastAdapter: CourierAdapter = {
  provider: "STEADFAST",

  portalUrl(trackingCode) {
    return `https://portal.steadfast.com.bd/track/${encodeURIComponent(trackingCode)}`;
  },

  async createConsignment(cred, input: ConsignmentInput): Promise<ConsignmentResult> {
    if (!cred.apiKey || !cred.secretKey) {
      return { ok: false, error: "Steadfast API Key ও Secret Key কনফিগার করা হয়নি — /admin/couriers এ সেট করুন।" };
    }
    const base = cred.apiUrl || DEFAULT_BASE;
    try {
      const res = await courierFetch(`${base}/create_order`, {
        method: "POST",
        headers: headers(cred),
        body: JSON.stringify({
          invoice: input.orderNumber,
          recipient_name: input.recipientName,
          recipient_phone: input.recipientPhone,
          recipient_address: input.recipientAddress,
          cod_amount: Math.max(0, Math.round(input.codAmount)),
          note: input.note ?? `Order ${input.orderNumber}`,
        }),
      });
      const { data, text } = await courierJson<SteadfastCreateResponse>(res);
      if (!res.ok || !data?.trackingcode) {
        const msg = data?.message ?? text.slice(0, 180) ?? `HTTP ${res.status}`;
        return { ok: false, error: `Steadfast কনসাইনমেন্ট তৈরি ব্যর্থ (${res.status}): ${msg}` };
      }
      return {
        ok: true,
        trackingCode: data.trackingcode,
        consignmentId: data.consignment_id ? String(data.consignment_id) : undefined,
        courierStatus: data.status ?? undefined,
        raw: `trackingcode=${data.trackingcode}`,
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? `Steadfast API: ${err.message}` : "Steadfast API সংযোগ ব্যর্থ" };
    }
  },

  async fetchStatus(cred, trackingCode): Promise<CourierStatusResult> {
    if (!cred.apiKey || !cred.secretKey) return { ok: false, error: "Steadfast credentials অসম্পূর্ণ" };
    const base = cred.apiUrl || DEFAULT_BASE;
    try {
      const res = await courierFetch(`${base}/status_by_trackingcode/${encodeURIComponent(trackingCode)}`, {
        headers: headers(cred),
      });
      const { data } = await courierJson<SteadfastStatusResponse>(res);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const raw = typeof data?.consignment === "object" ? data?.consignment?.status : data?.delivery_status;
      return { ok: true, status: raw ?? data?.status ?? undefined, raw: JSON.stringify(data).slice(0, 240) };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Steadfast status fetch failed" };
    }
  },

  async testConnection(cred) {
    if (!cred.apiKey || !cred.secretKey) return { ok: false, message: "API Key / Secret Key পূরণ করুন" };
    try {
      const res = await courierFetch(`${cred.apiUrl || DEFAULT_BASE}/status_by_trackingcode/test-connection-ping`, {
        headers: headers(cred),
      });
      if (res.status === 401 || res.status === 403) {
        return { ok: false, message: "API Key / Secret Key অবৈধ (৪০১)" };
      }
      return { ok: true, message: "Steadfast credentials গ্রহণযোগ্য — সংযোগ সফল" };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : "সংযোগ ব্যর্থ" };
    }
  },
};
