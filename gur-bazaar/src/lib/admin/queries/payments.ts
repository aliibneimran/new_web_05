import "server-only";

import type { PaymentCode } from "@prisma/client";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";

/**
 * /admin/payments page data — payment method cards with masked secrets.
 */

export interface PaymentMethodCard {
  code: PaymentCode;
  name: string;
  nameBn: string | null;
  instructions: string | null;
  accountNumber: string | null;
  isOnline: boolean;
  isActive: boolean;
  sortOrder: number;
  /** non-secret config shown in the UI */
  config: Record<string, unknown>;
  /** secret config keys that ARE set (values never returned to the client) */
  secretKeys: string[];
  orderCount: number;
}

/** Keys whose values must never be echoed back to the browser. */
const SECRET_CONFIG_KEYS = ["storePassword", "store_password", "appSecret", "app_secret", "username", "password", "apiSecret"];

function splitConfig(raw: unknown): { config: Record<string, unknown>; secretKeys: string[] } {
  const config =
    raw && typeof raw === "object" && !Array.isArray(raw) ? { ...(raw as Record<string, unknown>) } : {};
  const secretKeys: string[] = [];
  for (const key of SECRET_CONFIG_KEYS) {
    const value = config[key];
    if (typeof value === "string" && value.trim()) {
      secretKeys.push(key);
      config[key] = "";
    }
  }
  return { config, secretKeys };
}

export interface PaymentsPageData {
  configured: boolean;
  methods: PaymentMethodCard[];
}

export async function getPaymentsPageData(): Promise<PaymentsPageData> {
  if (!isDatabaseConfigured()) return { configured: false, methods: [] };

  const rows = await prisma.paymentMethod.findMany({ orderBy: { sortOrder: "asc" } });
  const counts = await prisma.order.groupBy({
    by: ["paymentMethodCode"],
    _count: { _all: true },
    where: { paymentMethodCode: { not: null } },
  });
  const countMap = new Map(counts.map((c) => [c.paymentMethodCode, c._count._all]));

  return {
    configured: true,
    methods: rows.map((m) => {
      const { config, secretKeys } = splitConfig(m.config);
      return {
        code: m.code,
        name: m.name,
        nameBn: m.nameBn,
        instructions: m.instructions,
        accountNumber: m.accountNumber,
        isOnline: m.isOnline,
        isActive: m.isActive,
        sortOrder: m.sortOrder,
        config,
        secretKeys,
        orderCount: countMap.get(m.code) ?? 0,
      };
    }),
  };
}

/** Server-side helper: resolved SSLCommerz config for the init/callback routes. */
export function resolveSslcommerzConfig(raw: unknown): {
  storeId: string;
  storePassword: string;
  sandbox: boolean;
} | null {
  const envStore = process.env.SSLCOMMERZ_STORE_ID ?? "";
  const envPass = process.env.SSLCOMMERZ_STORE_PASSWORD ?? "";
  const cfg = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const storeId = (typeof cfg.storeId === "string" && cfg.storeId.trim()) || envStore;
  const storePassword = (typeof cfg.storePassword === "string" && cfg.storePassword.trim()) || envPass;
  if (!storeId || !storePassword) return null;
  const sandbox = typeof cfg.sandbox === "boolean" ? cfg.sandbox : process.env.SSLCOMMERZ_SANDBOX !== "0";
  return { storeId, storePassword, sandbox };
}
