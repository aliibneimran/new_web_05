import "server-only";

/**
 * POS query layer — product/variant grid payload, delivery zones and payment
 * methods for the split-screen terminal. Degrades when DB is not configured.
 */

import { isDatabaseConfigured, prisma } from "@/lib/prisma";

export interface PosProduct {
  id: string;
  name: string;
  nameBn: string;
  slug: string;
  sku: string | null;
  type: "SIMPLE" | "VARIABLE";
  imageUrl: string | null;
  // simple product direct pricing
  regularPrice: number;
  salePrice: number | null;
  stockQty: number;
  variants: {
    id: string;
    sku: string;
    title: string;
    regularPrice: number;
    salePrice: number | null;
    stockQty: number;
    isDefault: boolean;
  }[];
}

export interface PosZone {
  id: string;
  name: string;
  nameBn: string | null;
  charge: number;
}

export interface PosPaymentMethod {
  code: "COD" | "BKASH" | "NAGAD";
  name: string;
  nameBn: string | null;
}

export interface PosBootstrapData {
  configured: boolean;
  products: PosProduct[];
  zones: PosZone[];
  paymentMethods: PosPaymentMethod[];
}

function emptyPosData(): PosBootstrapData {
  return { configured: false, products: [], zones: [], paymentMethods: [] };
}

export async function getPosBootstrapData(): Promise<PosBootstrapData> {
  if (!isDatabaseConfigured()) return emptyPosData();

  const [productRows, zones, paymentMethods] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: [{ isBestSeller: "desc" }, { updatedAt: "desc" }],
      take: 300,
      select: {
        id: true,
        name: true,
        nameBn: true,
        slug: true,
        sku: true,
        type: true,
        regularPrice: true,
        salePrice: true,
        stockQty: true,
        images: {
          where: { isPrimary: true },
          take: 1,
          select: { url: true },
        },
        variants: {
          where: { isActive: true },
          orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
          select: {
            id: true,
            sku: true,
            title: true,
            regularPrice: true,
            salePrice: true,
            stockQty: true,
            isDefault: true,
          },
        },
      },
    }),
    prisma.deliveryZone.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, nameBn: true, charge: true },
    }),
    prisma.paymentMethod.findMany({
      where: { isActive: true, isOnline: false },
      orderBy: { sortOrder: "asc" },
      select: { code: true, name: true, nameBn: true },
    }),
  ]);

  return {
    configured: true,
    products: productRows.map((p) => ({
      id: p.id,
      name: p.name,
      nameBn: p.nameBn,
      slug: p.slug,
      sku: p.sku,
      type: p.type,
      imageUrl: p.images[0]?.url ?? null,
      regularPrice: p.regularPrice,
      salePrice: p.salePrice,
      stockQty: p.stockQty,
      variants: p.variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        title: v.title,
        regularPrice: v.regularPrice,
        salePrice: v.salePrice,
        stockQty: v.stockQty,
        isDefault: v.isDefault,
      })),
    })),
    zones: zones.map((z) => ({ id: z.id, name: z.name, nameBn: z.nameBn, charge: z.charge })),
    paymentMethods: paymentMethods
      .filter((m): m is { code: "COD" | "BKASH" | "NAGAD"; name: string; nameBn: string | null } =>
        ["COD", "BKASH", "NAGAD"].includes(m.code)
      )
      .map((m) => ({ code: m.code, name: m.name, nameBn: m.nameBn })),
  };
}
