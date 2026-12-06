/**
 * Pathao Courier adapter
 * ──────────────────────
 * Portal  : https://merchant.pathao.com
 * API base: https://api-hermes.pathao.com
 * Auth    : OAuth2 — POST /oauth2/token with client_id / client_secret /
 *           refresh_token → access_token (Bearer). Tokens are cached in
 *           memory until shortly before expiry.
 *
 *  POST /v1/orders              → { data: { consignment_id, order_status } }
 *  GET  /v1/orders/{consignment_id} → { data: { order_status, ... } }
 */

import type { ConsignmentInput, ConsignmentResult, CourierAdapter, CourierCredentials, CourierStatusResult } from "./types";
import { courierFetch, courierJson } from "./types";

const DEFAULT_BASE = "https://api-hermes.pathao.com";

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
}

interface PathaoOrderData {
  consignment_id?: string | number;
  merchant_order_id?: string;
  order_status?: string;
  delivery_status?: string;
}

interface PathaoResponse {
  type?: string;
  message?: string;
  data?: PathaoOrderData;
  errors?: unknown;
}

interface TokenCacheEntry {
  token: string;
  expiresAt: number;
}
const tokenCache = new Map<string, TokenCacheEntry>();

function str(extra: Record<string, unknown>, key: string): string | null {
  const v = extra[key];
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

async function getAccessToken(cred: CourierCredentials): Promise<string | null> {
  const clientId = cred.apiKey;
  const clientSecret = cred.secretKey;
  const refreshToken = str(cred.extra, "refreshToken");
  if (!clientId || !clientSecret || !refreshToken) return null;

  const cacheKey = `${clientId}:${refreshToken.slice(-8)}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 5 * 60_000) return cached.token;

  const res = await courierFetch(`${cred.apiUrl || DEFAULT_BASE}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
    }),
  });
  const { data } = await courierJson<TokenResponse>(res);
  if (!res.ok || !data?.access_token) return null;
  tokenCache.set(cacheKey, {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  });
  return data.access_token;
}

export const pathaoAdapter: CourierAdapter = {
  provider: "PATHAO",

  portalUrl(trackingCode) {
    return `https://merchant.pathao.com/track/${encodeURIComponent(trackingCode)}`;
  },

  async createConsignment(cred, input: ConsignmentInput): Promise<ConsignmentResult> {
    const token = await getAccessToken(cred);
    if (!token) {
      return {
        ok: false,
        error: "Pathao Client ID / Secret / Refresh Token কনফিগার করা হয়নি — /admin/couriers এ সেট করুন।",
      };
    }
    const storeId = str(cred.extra, "storeId");
    if (!storeId) return { ok: false, error: "Pathao Store ID কনফিগার করা হয়নি।" };

    const base = cred.apiUrl || DEFAULT_BASE;
    try {
      const res = await courierFetch(`${base}/v1/orders`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          store_id: Number(storeId) || storeId,
          merchant_order_id: input.orderNumber,
          recipient_name: input.recipientName,
          recipient_phone: input.recipientPhone,
          recipient_address: input.recipientAddress,
          delivery_type: 48,
          item_type: 1,
          special_instruction: input.note ?? `Order ${input.orderNumber}`,
          item_quantity: Math.max(1, input.itemCount ?? 1),
          item_weight: Math.max(0.1, Math.round(((input.weightGrams ?? 500) / 1000) * 10) / 10),
          amount_to_collect: Math.max(0, Math.round(input.codAmount)),
        }),
      });
      const { data, text } = await courierJson<PathaoResponse>(res);
      if (!res.ok || !data?.data?.consignment_id) {
        const msg = data?.message ?? (typeof data?.errors === "string" ? data.errors : text.slice(0, 180)) ?? `HTTP ${res.status}`;
        return { ok: false, error: `Pathao কনসাইনমেন্ট তৈরি ব্যর্থ (${res.status}): ${msg}` };
      }
      return {
        ok: true,
        trackingCode: input.orderNumber, // Pathao tracks by merchant_order_id
        consignmentId: String(data.data.consignment_id),
        courierStatus: data.data.order_status ?? data.data.delivery_status ?? undefined,
        raw: `consignment_id=${data.data.consignment_id}`,
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? `Pathao API: ${err.message}` : "Pathao API সংযোগ ব্যর্থ" };
    }
  },

  async fetchStatus(cred, _trackingCode, consignmentId): Promise<CourierStatusResult> {
    const token = await getAccessToken(cred);
    if (!token || !consignmentId) return { ok: false, error: "Pathao credentials / consignment id অসম্পূর্ণ" };
    const base = cred.apiUrl || DEFAULT_BASE;
    try {
      const res = await courierFetch(`${base}/v1/orders/${encodeURIComponent(String(consignmentId))}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });
      const { data } = await courierJson<PathaoResponse>(res);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      return { ok: true, status: data?.data?.order_status ?? data?.data?.delivery_status ?? undefined, raw: JSON.stringify(data).slice(0, 240) };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Pathao status fetch failed" };
    }
  },

  async testConnection(cred) {
    try {
      const token = await getAccessToken(cred);
      if (!token) return { ok: false, message: "Client ID / Secret / Refresh Token যাচাই ব্যর্থ" };
      return { ok: true, message: "Pathao access token সফলভাবে তৈরি হয়েছে" };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : "সংযোগ ব্যর্থ" };
    }
  },
};
