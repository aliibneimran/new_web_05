/**
 * Courier registry — resolves effective credentials (DB row takes precedence
 * over env fallbacks) and exposes the provider adapters. Zero hardcoded
 * credentials: every key comes from CourierConfig rows (admin-managed) or env.
 */

import "server-only";
import type { CourierProvider } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { COURIER_LABELS, type CourierAdapter, type CourierCredentials } from "./types";
import { steadfastAdapter } from "./steadfast";
import { pathaoAdapter } from "./pathao";
import { redxAdapter } from "./redx";

export const COURIER_ADAPTERS: Record<CourierProvider, CourierAdapter> = {
  STEADFAST: steadfastAdapter,
  PATHAO: pathaoAdapter,
  REDX: redxAdapter,
};

export { COURIER_LABELS };
export type { CourierAdapter, CourierCredentials };

const ENV_FALLBACKS: Record<CourierProvider, () => Partial<CourierCredentials>> = {
  STEADFAST: () => ({
    apiUrl: process.env.STEADFAST_BASE_URL ?? "https://portal.steadfast.com.bd/api/v1",
    apiKey: process.env.STEADFAST_API_KEY || null,
    secretKey: process.env.STEADFAST_SECRET_KEY || null,
  }),
  PATHAO: () => ({
    apiUrl: process.env.PATHAO_BASE_URL ?? "https://api-hermes.pathao.com",
    apiKey: process.env.PATHAO_CLIENT_ID || null,
    secretKey: process.env.PATHAO_CLIENT_SECRET || null,
    extra: {
      refreshToken: process.env.PATHAO_REFRESH_TOKEN || "",
      storeId: process.env.PATHAO_STORE_ID || "",
    },
  }),
  REDX: () => ({
    apiUrl: process.env.REDX_BASE_URL ?? "https://openapi.redx.com.bd/v1.0.0",
    apiKey: process.env.REDX_API_TOKEN || null,
  }),
};

export interface ResolvedCourier {
  provider: CourierProvider;
  adapter: CourierAdapter;
  credentials: CourierCredentials;
  isActive: boolean;
}

/**
 * Resolve the adapter + effective credentials for a provider.
 * DB values (CourierConfig) always win over the env fallback; the DB row is
 * the single source of truth managed from /admin/couriers.
 */
export async function resolveCourier(provider: CourierProvider): Promise<ResolvedCourier | null> {
  const adapter = COURIER_ADAPTERS[provider];
  if (!adapter) return null;

  let row: { apiUrl: string | null; apiKey: string | null; secretKey: string | null; extraConfig: unknown; isActive: boolean } | null = null;
  try {
    row = await prisma.courierConfig.findUnique({ where: { provider } });
  } catch {
    row = null;
  }

  const fallback = ENV_FALLBACKS[provider]();
  const extraFromRow =
    row?.extraConfig && typeof row.extraConfig === "object" && !Array.isArray(row.extraConfig)
      ? (row.extraConfig as Record<string, unknown>)
      : {};

  return {
    provider,
    adapter,
    isActive: row?.isActive ?? false,
    credentials: {
      apiUrl: row?.apiUrl || fallback.apiUrl || "",
      apiKey: row?.apiKey || fallback.apiKey || null,
      secretKey: row?.secretKey || fallback.secretKey || null,
      extra: { ...(fallback.extra ?? {}), ...extraFromRow },
    },
  };
}
