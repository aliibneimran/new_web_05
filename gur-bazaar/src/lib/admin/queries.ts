import "server-only";

/**
 * Admin query layer — dashboard aggregations, product-edit hydration and
 * inventory data. All money figures exclude CANCELLED / RETURNED orders.
 * Degrades to empty data when the database is not configured (preview mode).
 */

import type { Prisma, PaymentCode } from "@prisma/client";
import { OrderSource, OrderStatus } from "@prisma/client";

import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { ORDER_SOURCE_LABELS } from "@/lib/constants";
import { normalizeLandingContent, type LandingContent } from "@/lib/landing-content";

/* ═══════════════════════════════ Dashboard ═══════════════════════════════ */

export interface DashboardKpis {
  revenueTotal: number;
  revenueToday: number;
  revenueLast30: number;
  ordersTotal: number;
  ordersToday: number;
  ordersPending: number;
  ordersProcessing: number;
  customersTotal: number;
  customersNewMonth: number;
  productsActive: number;
  lowStockCount: number;
  codShare: number; // % of last-30d orders paid with COD
}

export interface DailyPoint {
  date: string; // short BN label e.g. "১২ ডিসে"
  revenue: number;
  orders: number;
}

export interface SourcePoint {
  source: OrderSource;
  label: string;
  count: number;
}

export interface LowStockItem {
  productId: string;
  variantId: string | null;
  name: string;
  nameBn: string;
  variantTitle: string | null;
  sku: string;
  stockQty: number;
  threshold: number;
}

export interface RecentOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  total: number;
  status: OrderStatus;
  source: OrderSource;
  createdAt: Date;
}

export interface DashboardData {
  configured: boolean;
  kpis: DashboardKpis;
  dailySeries: DailyPoint[];
  sourceSeries: SourcePoint[];
  lowStock: LowStockItem[];
  recentOrders: RecentOrder[];
}

const NON_REVENUE_STATUSES: OrderStatus[] = ["CANCELLED", "RETURNED"];

/** YYYY-MM-DD key in Asia/Dhaka so day buckets match the admin's wall clock. */
function dhakaDayKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

const SHORT_DAY_LABEL = new Intl.DateTimeFormat("bn-BD", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

function emptyDashboard(): DashboardData {
  return {
    configured: false,
    kpis: {
      revenueTotal: 0,
      revenueToday: 0,
      revenueLast30: 0,
      ordersTotal: 0,
      ordersToday: 0,
      ordersPending: 0,
      ordersProcessing: 0,
      customersTotal: 0,
      customersNewMonth: 0,
      productsActive: 0,
      lowStockCount: 0,
      codShare: 0,
    },
    dailySeries: [],
    sourceSeries: [],
    lowStock: [],
    recentOrders: [],
  };
}

export async function getDashboardData(): Promise<DashboardData> {
  if (!isDatabaseConfigured()) return emptyDashboard();

  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const start30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const start14 = new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000);
  start14.setHours(0, 0, 0, 0);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const revenueWhere: Prisma.OrderWhereInput = { status: { notIn: NON_REVENUE_STATUSES } };

  // 1. Aggregates & counts
  const [
    revenueAgg,
    todayAgg,
    last30Agg,
    ordersByStatus,
    ordersBySourceRaw,
    paymentsByMethod,
    dailyOrders,
    recentOrders,
    customersTotal,
    customersNewMonth,
    productsActive,
    allVariants,
    allSimpleProducts,
  ] = await Promise.all([
    prisma.order.aggregate({ where: revenueWhere, _sum: { total: true }, _count: true }),
    prisma.order.aggregate({
      where: { ...revenueWhere, createdAt: { gte: startOfToday } },
      _sum: { total: true },
      _count: true,
    }),
    prisma.order.aggregate({
      where: { ...revenueWhere, createdAt: { gte: start30 } },
      _sum: { total: true },
      _count: true,
    }),
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.order.groupBy({
      by: ["source"],
      where: { createdAt: { gte: start30 } },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ["paymentMethodCode"],
      where: { createdAt: { gte: start30 }, status: { notIn: NON_REVENUE_STATUSES } },
      _count: { _all: true },
    }),
    prisma.order.findMany({
      where: { ...revenueWhere, createdAt: { gte: start14 } },
      select: { total: true, createdAt: true },
    }),
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        orderNumber: true,
        customerName: true,
        customerPhone: true,
        total: true,
        status: true,
        source: true,
        createdAt: true,
      },
    }),
    prisma.customer.count(),
    prisma.customer.count({ where: { createdAt: { gte: startOfMonth } } }),
    prisma.product.count({ where: { isActive: true } }),
    // 2. Low stock — variant-level + simple products (stockQty <= lowStockThreshold)
    prisma.productVariant.findMany({
      where: { isActive: true, product: { isActive: true } },
      select: {
        id: true,
        sku: true,
        title: true,
        stockQty: true,
        lowStockThreshold: true,
        productId: true,
        product: { select: { name: true, nameBn: true } },
      },
    }),
    prisma.product.findMany({
      where: { isActive: true, type: "SIMPLE" },
      select: { id: true, name: true, nameBn: true, sku: true, stockQty: true, lowStockThreshold: true },
    }),
  ]);

  const statusCount = new Map<OrderStatus, number>(
    ordersByStatus.map((row) => [row.status, row._count._all])
  );

  const sourceCount = new Map<OrderSource, number>(
    ordersBySourceRaw.map((row) => [row.source, row._count._all])
  );
  const sourceSeries: SourcePoint[] = Object.values(OrderSource).map((source) => ({
    source,
    label: ORDER_SOURCE_LABELS[source].bn,
    count: sourceCount.get(source) ?? 0,
  }));

  const paymentCount = new Map<PaymentCode | null, number>(
    paymentsByMethod.map((row) => [row.paymentMethodCode, row._count._all])
  );
  const last30Count = last30Agg._count;
  const codShare =
    last30Count > 0
      ? Math.round(((paymentCount.get("COD" satisfies PaymentCode) ?? 0) / last30Count) * 100)
      : 0;

  // Daily revenue buckets (last 14 days, Dhaka tz)
  const buckets = new Map<string, { revenue: number; orders: number }>();
  for (let i = 13; i >= 0; i--) {
    const day = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    buckets.set(dhakaDayKey(day), { revenue: 0, orders: 0 });
  }
  for (const order of dailyOrders) {
    const bucket = buckets.get(dhakaDayKey(order.createdAt));
    if (bucket) {
      bucket.revenue += order.total;
      bucket.orders += 1;
    }
  }
  const dailySeries: DailyPoint[] = Array.from(buckets.entries()).map(([key, value]) => {
    const [y, m, d] = key.split("-").map(Number);
    return {
      date: SHORT_DAY_LABEL.format(new Date(Date.UTC(y, m - 1, d))),
      revenue: Math.round(value.revenue),
      orders: value.orders,
    };
  });

  const lowVariantItems: LowStockItem[] = allVariants
    .filter((v) => v.stockQty <= v.lowStockThreshold)
    .map((v) => ({
      productId: v.productId,
      variantId: v.id,
      name: v.product.name,
      nameBn: v.product.nameBn,
      variantTitle: v.title,
      sku: v.sku,
      stockQty: v.stockQty,
      threshold: v.lowStockThreshold,
    }));

  const lowSimpleItems: LowStockItem[] = allSimpleProducts
    .filter((p) => p.stockQty <= p.lowStockThreshold)
    .map((p) => ({
      productId: p.id,
      variantId: null,
      name: p.name,
      nameBn: p.nameBn,
      variantTitle: null,
      sku: p.sku ?? "—",
      stockQty: p.stockQty,
      threshold: p.lowStockThreshold,
    }));

  const lowStock = [...lowVariantItems, ...lowSimpleItems]
    .sort((a, b) => a.stockQty - b.stockQty)
    .slice(0, 8);

  return {
    configured: true,
    kpis: {
      revenueTotal: revenueAgg._sum.total ?? 0,
      revenueToday: todayAgg._sum.total ?? 0,
      revenueLast30: last30Agg._sum.total ?? 0,
      ordersTotal: revenueAgg._count,
      ordersToday: todayAgg._count,
      ordersPending: statusCount.get(OrderStatus.PENDING) ?? 0,
      ordersProcessing:
        (statusCount.get(OrderStatus.CONFIRMED) ?? 0) + (statusCount.get(OrderStatus.PACKAGING) ?? 0),
      customersTotal,
      customersNewMonth,
      productsActive,
      lowStockCount: lowVariantItems.length + lowSimpleItems.length,
      codShare,
    },
    dailySeries,
    sourceSeries,
    lowStock,
    recentOrders,
  };
}

/* ═════════════════════════ Product edit hydration ═════════════════════════ */

export interface ProductEditData {
  id: string;
  name: string;
  nameBn: string;
  slug: string;
  sku: string | null;
  type: "SIMPLE" | "VARIABLE";
  categoryId: string;
  brandId: string | null;
  unit: string;
  shortDescription: string | null;
  description: string | null;
  regularPrice: number;
  salePrice: number | null;
  costPrice: number | null;
  stockQty: number;
  lowStockThreshold: number;
  isActive: boolean;
  isFeatured: boolean;
  isBestSeller: boolean;
  tags: string[];
  metaTitle: string | null;
  metaDescription: string | null;
  landingContent: LandingContent;
  images: {
    id: string;
    url: string;
    alt: string | null;
    isPrimary: boolean;
    sortOrder: number;
  }[];
  attributes: { attributeId: string }[];
  variants: {
    id: string;
    sku: string;
    title: string;
    regularPrice: number;
    salePrice: number | null;
    costPrice: number | null;
    stockQty: number;
    lowStockThreshold: number;
    imageUrl: string | null;
    isDefault: boolean;
    isActive: boolean;
    attributeValueIds: string[];
  }[];
}

export async function getProductForEdit(id: string): Promise<ProductEditData | null> {
  if (!isDatabaseConfigured()) return null;
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      images: { orderBy: { sortOrder: "asc" } },
      productAttributes: { select: { attributeId: true } },
      variants: {
        include: { variantValues: { select: { attributeValueId: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!product) return null;

  return {
    id: product.id,
    name: product.name,
    nameBn: product.nameBn,
    slug: product.slug,
    sku: product.sku,
    type: product.type,
    categoryId: product.categoryId,
    brandId: product.brandId,
    unit: product.unit,
    shortDescription: product.shortDescription,
    description: product.description,
    regularPrice: product.regularPrice,
    salePrice: product.salePrice,
    costPrice: product.costPrice,
    stockQty: product.stockQty,
    lowStockThreshold: product.lowStockThreshold,
    isActive: product.isActive,
    isFeatured: product.isFeatured,
    isBestSeller: product.isBestSeller,
    tags: product.tags,
    metaTitle: product.metaTitle,
    metaDescription: product.metaDescription,
    landingContent: normalizeLandingContent(product.landingContent),
    images: product.images.map((img) => ({
      id: img.id,
      url: img.url,
      alt: img.alt,
      isPrimary: img.isPrimary,
      sortOrder: img.sortOrder,
    })),
    attributes: product.productAttributes.map((pa) => ({ attributeId: pa.attributeId })),
    variants: product.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      title: v.title,
      regularPrice: v.regularPrice,
      salePrice: v.salePrice,
      costPrice: v.costPrice,
      stockQty: v.stockQty,
      lowStockThreshold: v.lowStockThreshold,
      imageUrl: v.imageUrl,
      isDefault: v.isDefault,
      isActive: v.isActive,
      attributeValueIds: v.variantValues.map((vv) => vv.attributeValueId).sort(),
    })),
  };
}

/* ═══════════════════════════ Inventory views ═══════════════════════════ */

export interface InventoryRow {
  key: string; // unique row key (variant id or product id)
  productId: string;
  variantId: string | null;
  productName: string;
  productNameBn: string;
  variantTitle: string | null;
  sku: string;
  imageUrl: string | null;
  stockQty: number;
  lowStockThreshold: number;
  costPrice: number | null;
}

export interface InventoryData {
  configured: boolean;
  rows: InventoryRow[];
}

export async function getInventoryData(): Promise<InventoryData> {
  if (!isDatabaseConfigured()) return { configured: false, rows: [] };

  const [products, variants] = await Promise.all([
    prisma.product.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        nameBn: true,
        sku: true,
        type: true,
        stockQty: true,
        lowStockThreshold: true,
        costPrice: true,
        images: {
          where: { isPrimary: true },
          select: { url: true },
          take: 1,
        },
        variants: { select: { id: true }, take: 1 },
      },
    }),
    prisma.productVariant.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        productId: true,
        sku: true,
        title: true,
        stockQty: true,
        lowStockThreshold: true,
        costPrice: true,
        imageUrl: true,
        product: { select: { name: true, nameBn: true, isActive: true } },
      },
    }),
  ]);

  const rows: InventoryRow[] = [];

  for (const product of products) {
    if (product.type === "SIMPLE") {
      rows.push({
        key: product.id,
        productId: product.id,
        variantId: null,
        productName: product.name,
        productNameBn: product.nameBn,
        variantTitle: null,
        sku: product.sku ?? "—",
        imageUrl: product.images[0]?.url ?? null,
        stockQty: product.stockQty,
        lowStockThreshold: product.lowStockThreshold,
        costPrice: product.costPrice,
      });
    }
  }

  for (const variant of variants) {
    if (!variant.product.isActive) continue;
    rows.push({
      key: variant.id,
      productId: variant.productId,
      variantId: variant.id,
      productName: variant.product.name,
      productNameBn: variant.product.nameBn,
      variantTitle: variant.title,
      sku: variant.sku,
      imageUrl: variant.imageUrl,
      stockQty: variant.stockQty,
      lowStockThreshold: variant.lowStockThreshold,
      costPrice: variant.costPrice,
    });
  }

  return { configured: true, rows };
}

export interface MovementLogRow {
  id: string;
  type: string;
  quantity: number;
  stockAfter: number;
  note: string | null;
  referenceType: string | null;
  createdAt: Date;
  productName: string | null;
  productNameBn: string | null;
  variantTitle: string | null;
  sku: string | null;
  userName: string | null;
}

export interface MovementLogsPage {
  rows: MovementLogRow[];
  total: number;
  page: number;
  pageCount: number;
}

/** Stock movement history with optional filters — used by /admin/inventory log tab. */
export async function getMovementLogs(params: {
  page?: number;
  type?: string;
  productId?: string;
  perPage?: number;
}): Promise<MovementLogsPage> {
  const perPage = params.perPage ?? 25;
  const page = Math.max(1, params.page ?? 1);

  if (!isDatabaseConfigured()) {
    return { rows: [], total: 0, page: 1, pageCount: 1 };
  }

  const where: Prisma.InventoryLogWhereInput = {};
  if (params.type && params.type !== "ALL") {
    where.type = params.type as Prisma.EnumInventoryLogTypeFilter["equals"];
  }
  if (params.productId) where.productId = params.productId;

  const [total, logs] = await Promise.all([
    prisma.inventoryLog.count({ where }),
    prisma.inventoryLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
      include: {
        product: { select: { name: true, nameBn: true } },
        variant: { select: { title: true, sku: true } },
        user: { select: { name: true } },
      },
    }),
  ]);

  return {
    rows: logs.map((log) => ({
      id: log.id,
      type: log.type,
      quantity: log.quantity,
      stockAfter: log.stockAfter,
      note: log.note,
      referenceType: log.referenceType,
      createdAt: log.createdAt,
      productName: log.product?.name ?? null,
      productNameBn: log.product?.nameBn ?? null,
      variantTitle: log.variant?.title ?? null,
      sku: log.variant?.sku ?? null,
      userName: log.user?.name ?? null,
    })),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / perPage)),
  };
}

/** Product options for the movement-log filter dropdown. */
export async function getInventoryProductOptions(): Promise<{ id: string; nameBn: string; name: string }[]> {
  if (!isDatabaseConfigured()) return [];
  return prisma.product.findMany({
    select: { id: true, name: true, nameBn: true },
    orderBy: { nameBn: "asc" },
  });
}

/* ═════════════════════════ Catalog form options ═════════════════════════ */

export interface AttributeOption {
  id: string;
  name: string;
  nameBn: string | null;
  slug: string;
  values: { id: string; value: string; valueBn: string | null; sortOrder: number }[];
}

/** Attributes + values for the product-form variant matrix. */
export async function getAttributeOptions(): Promise<AttributeOption[]> {
  if (!isDatabaseConfigured()) return [];
  const attributes = await prisma.attribute.findMany({
    where: { isVariantOption: true },
    orderBy: { sortOrder: "asc" },
    include: { values: { orderBy: { sortOrder: "asc" } } },
  });
  return attributes.map((a) => ({
    id: a.id,
    name: a.name,
    nameBn: a.nameBn,
    slug: a.slug,
    values: a.values.map((v) => ({ id: v.id, value: v.value, valueBn: v.valueBn, sortOrder: v.sortOrder })),
  }));
}

/** Category + brand options for the product form selects (flat, with tree labels). */
export async function getCatalogFormOptions(): Promise<{
  configured: boolean;
  categories: { id: string; label: string; slug: string }[];
  brands: { id: string; label: string; name: string }[];
}> {
  if (!isDatabaseConfigured()) return { configured: false, categories: [], brands: [] };

  const [categories, brands] = await Promise.all([
    prisma.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { nameBn: "asc" }],
      select: { id: true, name: true, nameBn: true, slug: true, parentId: true, parent: { select: { nameBn: true, name: true } } },
    }),
    prisma.brand.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, nameBn: true },
    }),
  ]);

  return {
    configured: true,
    categories: categories.map((c) => ({
      id: c.id,
      label: c.parentId ? `${c.parent?.nameBn ?? c.parent?.name ?? ""} → ${c.nameBn ?? c.name}` : (c.nameBn ?? c.name),
      slug: c.slug,
    })),
    brands: brands.map((b) => ({ id: b.id, label: b.nameBn ?? b.name, name: b.name })),
  };
}
