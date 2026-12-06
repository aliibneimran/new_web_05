import "server-only";

/**
 * Storefront query layer — every function reads Prisma data when the database
 * is configured, and falls back to the seed-mirroring demo dataset otherwise
 * (preview / first-run). The fallback keeps the exact same view-model types so
 * client components never branch on mode.
 */

import type { Prisma } from "@prisma/client";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { discountPercent } from "@/lib/format";
import {
  DEMO_BRANDS,
  DEMO_CAMPAIGN,
  DEMO_CATEGORIES,
  DEMO_PRODUCTS,
  DEMO_REVIEWS,
  DEMO_ZONES,
  DEMO_PAYMENT_METHODS,
} from "@/lib/storefront/demo-data";
import { normalizeLandingContent } from "@/lib/landing-content";
import type {
  HeroBannerSlide,
  StoreBrand,
  StoreCampaign,
  StoreCategory,
  StorePaymentMethod,
  StoreProductCard,
  StoreProductDetail,
  StoreReview,
  StoreVariant,
  StoreZone,
} from "@/lib/storefront/types";

/* ═══════════════════════ Prisma → view-model mappers ═══════════════════════ */

const PRODUCT_CARD_SELECT = {
  id: true,
  name: true,
  nameBn: true,
  slug: true,
  unit: true,
  type: true,
  tags: true,
  ratingAvg: true,
  ratingCount: true,
  soldCount: true,
  regularPrice: true,
  salePrice: true,
  stockQty: true,
  isFeatured: true,
  isBestSeller: true,
  createdAt: true,
  category: { select: { name: true, nameBn: true, slug: true } },
  brand: { select: { name: true } },
  images: {
    where: { OR: [{ isPrimary: true }, { variantId: null }] },
    orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }],
    take: 1,
    select: { url: true, alt: true },
  },
  variants: {
    where: { isActive: true },
    orderBy: [{ isDefault: "desc" as const }, { createdAt: "asc" as const }],
    select: {
      id: true, sku: true, title: true, regularPrice: true, salePrice: true,
      stockQty: true, imageUrl: true,
    },
  },
} satisfies Prisma.ProductSelect;

type ProductCardRow = Prisma.ProductGetPayload<{ select: typeof PRODUCT_CARD_SELECT }>;

function mapCard(row: ProductCardRow, categoryLabel?: string): StoreProductCard {
  const totalStock =
    row.type === "VARIABLE"
      ? row.variants.reduce((sum, v) => sum + v.stockQty, 0)
      : row.stockQty;
  const defaultVariant = row.variants[0];
  return {
    id: row.id,
    name: row.name,
    nameBn: row.nameBn,
    slug: row.slug,
    unit: row.unit,
    type: row.type,
    tags: row.tags,
    ratingAvg: row.ratingAvg,
    ratingCount: row.ratingCount,
    soldCount: row.soldCount,
    regularPrice: row.regularPrice,
    salePrice: row.salePrice,
    totalStock,
    defaultVariant:
      row.type === "VARIABLE" && defaultVariant
        ? {
            id: defaultVariant.id,
            sku: defaultVariant.sku,
            title: defaultVariant.title,
            unitPrice: defaultVariant.salePrice ?? defaultVariant.regularPrice,
            regularPrice: defaultVariant.regularPrice,
            maxStock: defaultVariant.stockQty,
            imageUrl: defaultVariant.imageUrl,
          }
        : undefined,
    imageUrl: row.images[0]?.url ?? null,
    imageAlt: row.images[0]?.alt ?? row.nameBn,
    categoryName: categoryLabel ?? row.category.nameBn ?? row.category.name,
    categorySlug: row.category.slug,
    brandName: row.brand?.name ?? null,
    isFeatured: row.isFeatured,
    isBestSeller: row.isBestSeller,
    createdAt: row.createdAt.toISOString(),
  };
}

const PRODUCT_DETAIL_SELECT = {
  ...PRODUCT_CARD_SELECT,
  shortDescription: true,
  description: true,
  metaDescription: true,
  landingContent: true,
  images: { orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }], select: { url: true, alt: true } },
  variants: {
    where: { isActive: true },
    orderBy: [{ isDefault: "desc" as const }, { createdAt: "asc" as const }],
    select: {
      id: true,
      sku: true,
      title: true,
      regularPrice: true,
      salePrice: true,
      stockQty: true,
      lowStockThreshold: true,
      imageUrl: true,
      isDefault: true,
    },
  },
} satisfies Prisma.ProductSelect;

type ProductDetailRow = Prisma.ProductGetPayload<{ select: typeof PRODUCT_DETAIL_SELECT }>;

function mapDetail(row: ProductDetailRow): StoreProductDetail {
  const card = mapCard(row);
  const variants: StoreVariant[] = row.variants.map((v) => ({ ...v }));
  return {
    ...card,
    categoryName: row.category.nameBn ?? row.category.name,
    shortDescription: row.shortDescription,
    description: row.description,
    metaDescription: row.metaDescription,
    images: row.images.map((i) => ({ url: i.url, alt: i.alt ?? row.nameBn })),
    variants,
    landing: normalizeLandingContent(row.landingContent),
  };
}

/** Effective display price — used for sorting & range filters. */
export function effectivePrice(p: Pick<StoreProductCard, "regularPrice" | "salePrice">): number {
  return p.salePrice && p.salePrice > 0 ? p.salePrice : p.regularPrice;
}

/* ═══════════════════════════ Categories & brands ═══════════════════════════ */

export async function getStoreCategories(): Promise<StoreCategory[]> {
  if (!isDatabaseConfigured()) return DEMO_CATEGORIES;
  try {
    const rows = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true, name: true, nameBn: true, slug: true, imageUrl: true, description: true, sortOrder: true,
        parentId: true,
      },
    });
    const top = rows.filter((r) => !r.parentId);
    return top.map((c) => ({
      id: c.id,
      name: c.name,
      nameBn: c.nameBn ?? c.name,
      slug: c.slug,
      imageUrl: c.imageUrl,
      description: c.description,
      sortOrder: c.sortOrder,
      children: rows
        .filter((r) => r.parentId === c.id)
        .map((ch) => ({
          id: ch.id, name: ch.name, nameBn: ch.nameBn ?? ch.name, slug: ch.slug,
          imageUrl: ch.imageUrl, description: ch.description, sortOrder: ch.sortOrder, children: [],
        })),
    }));
  } catch (error) {
    console.error("[storefront] getStoreCategories:", error);
    return DEMO_CATEGORIES;
  }
}

export async function getStoreBrands(): Promise<StoreBrand[]> {
  if (!isDatabaseConfigured()) return DEMO_BRANDS;
  try {
    const rows = await prisma.brand.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, nameBn: true, slug: true, logoUrl: true },
    });
    return rows;
  } catch (error) {
    console.error("[storefront] getStoreBrands:", error);
    return DEMO_BRANDS;
  }
}

/* ══════════════════════════════ Hero slides ═══════════════════════════════ */

const DEFAULT_HERO_SLIDES: HeroBannerSlide[] = [
  {
    title: "শীতের প্রথম গুড় এসেছে",
    subtitle: "ভোরের তাজা খেজুর রস থেকে তৈরি পাটালি ও ঝোলা গুড় — এখন হোম ডেলিভারিতে",
    imageUrl: null,
    linkUrl: "/shop",
    ctaLabel: "গুড় অর্ডার করুন",
  },
  {
    title: "সুন্দরবনের খাঁটি মধু",
    subtitle: "মৌজ্জী দলের সংগৃহীত ১০০% বন্য র-মধু — ল্যাব টেস্টেড প্রতি ব্যাচ",
    imageUrl: null,
    linkUrl: "/category/modhu",
    ctaLabel: "মধু দেখুন",
  },
  {
    title: "১,৫০০৳+ অর্ডারে ফ্রি ডেলিভারি",
    subtitle: "সারা বাংলাদেশে ক্যাশ অন ডেলিভারি — পণ্য হাতে পেয়ে টাকা দিন",
    imageUrl: null,
    linkUrl: "/shop",
    ctaLabel: "শপিং শুরু করুন",
  },
];

export async function getHeroSlides(): Promise<HeroBannerSlide[]> {
  if (!isDatabaseConfigured()) return DEFAULT_HERO_SLIDES;
  try {
    const banners = await prisma.banner.findMany({
      where: { isActive: true, position: "HERO" },
      orderBy: { sortOrder: "asc" },
      take: 6,
    });
    if (banners.length === 0) return DEFAULT_HERO_SLIDES;
    return banners.map((b) => ({
      title: b.titleBn ?? b.title,
      subtitle: b.subtitleBn ?? b.subtitle,
      imageUrl: b.imageUrl,
      linkUrl: b.linkUrl,
      ctaLabel: "অর্ডার করুন",
    }));
  } catch (error) {
    console.error("[storefront] getHeroSlides:", error);
    return DEFAULT_HERO_SLIDES;
  }
}

/* ═══════════════════════════════ Home data ════════════════════════════════ */

export async function getFeaturedProducts(limit = 8): Promise<StoreProductCard[]> {
  if (!isDatabaseConfigured()) return DEMO_PRODUCTS.filter((p) => p.isFeatured).slice(0, limit);
  try {
    const rows = await prisma.product.findMany({
      where: { isActive: true, isFeatured: true },
      orderBy: [{ soldCount: "desc" }],
      take: limit,
      select: PRODUCT_CARD_SELECT,
    });
    return rows.map((r) => mapCard(r));
  } catch (error) {
    console.error("[storefront] getFeaturedProducts:", error);
    return DEMO_PRODUCTS.filter((p) => p.isFeatured).slice(0, limit);
  }
}

export async function getBestSellers(limit = 8): Promise<StoreProductCard[]> {
  if (!isDatabaseConfigured()) return [...DEMO_PRODUCTS].sort((a, b) => b.soldCount - a.soldCount).slice(0, limit);
  try {
    const rows = await prisma.product.findMany({
      where: { isActive: true, OR: [{ isBestSeller: true }, { soldCount: { gte: 100 } }] },
      orderBy: [{ soldCount: "desc" }],
      take: limit,
      select: PRODUCT_CARD_SELECT,
    });
    return rows.map((r) => mapCard(r));
  } catch (error) {
    console.error("[storefront] getBestSellers:", error);
    return [...DEMO_PRODUCTS].sort((a, b) => b.soldCount - a.soldCount).slice(0, limit);
  }
}

export async function getNewArrivals(limit = 8): Promise<StoreProductCard[]> {
  if (!isDatabaseConfigured()) return [...DEMO_PRODUCTS].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, limit);
  try {
    const rows = await prisma.product.findMany({
      where: { isActive: true },
      orderBy: [{ createdAt: "desc" }],
      take: limit,
      select: PRODUCT_CARD_SELECT,
    });
    return rows.map((r) => mapCard(r));
  } catch (error) {
    console.error("[storefront] getNewArrivals:", error);
    return [...DEMO_PRODUCTS].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, limit);
  }
}

export interface FlashSaleData {
  campaign: StoreCampaign;
  products: StoreProductCard[];
}

/** Active FLASH_SALE campaign + its discounted products (null when none live). */
export async function getActiveFlashSale(): Promise<FlashSaleData | null> {
  if (!isDatabaseConfigured()) {
    const active = DEMO_CAMPAIGN.endsAt > new Date().toISOString();
    if (!active) return null;
    return {
      campaign: DEMO_CAMPAIGN,
      products: DEMO_PRODUCTS.filter((p) => p.campaignSlug === DEMO_CAMPAIGN.slug),
    };
  }
  try {
    const now = new Date();
    const campaign = await prisma.campaign.findFirst({
      where: { isActive: true, type: "FLASH_SALE", startsAt: { lte: now }, endsAt: { gte: now } },
      orderBy: { startsAt: "desc" },
    });
    if (!campaign) return null;
    const rows = await prisma.campaignProduct.findMany({
      where: { campaignId: campaign.id, product: { isActive: true } },
      take: 8,
      include: { product: { select: PRODUCT_CARD_SELECT } },
    });
    return {
      campaign: {
        id: campaign.id,
        name: campaign.name,
        nameBn: campaign.nameBn,
        slug: campaign.slug,
        discountType: campaign.discountType,
        discountValue: campaign.discountValue,
        startsAt: campaign.startsAt.toISOString(),
        endsAt: campaign.endsAt.toISOString(),
      },
      products: rows.map((cp) => mapCard(cp.product as unknown as ProductCardRow)),
    };
  } catch (error) {
    console.error("[storefront] getActiveFlashSale:", error);
    return { campaign: DEMO_CAMPAIGN, products: DEMO_PRODUCTS.filter((p) => p.campaignSlug) };
  }
}

export async function getTopReviews(limit = 6): Promise<StoreReview[]> {
  if (!isDatabaseConfigured()) return DEMO_REVIEWS.slice(0, limit);
  try {
    const rows = await prisma.review.findMany({
      where: { isApproved: true },
      orderBy: [{ rating: "desc" }, { createdAt: "desc" }],
      take: limit,
      include: { product: { select: { nameBn: true, slug: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      customerName: r.customerName,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      isVerifiedPurchase: r.isVerifiedPurchase,
      createdAt: r.createdAt.toISOString(),
      productName: r.product.nameBn,
      productSlug: r.product.slug,
    }));
  } catch (error) {
    console.error("[storefront] getTopReviews:", error);
    return DEMO_REVIEWS.slice(0, limit);
  }
}

/* ═══════════════════════════ Product detail page ═══════════════════════════ */

export async function getProductBySlug(slug: string): Promise<StoreProductDetail | null> {
  if (!isDatabaseConfigured()) {
    return DEMO_PRODUCTS.find((p) => p.slug === slug) ?? null;
  }
  try {
    const row = await prisma.product.findFirst({
      where: { slug, isActive: true },
      select: PRODUCT_DETAIL_SELECT,
    });
    return row ? mapDetail(row) : null;
  } catch (error) {
    console.error("[storefront] getProductBySlug:", error);
    return DEMO_PRODUCTS.find((p) => p.slug === slug) ?? null;
  }
}

export async function getProductReviews(productId: string, limit = 10): Promise<StoreReview[]> {
  if (!isDatabaseConfigured()) {
    return DEMO_PRODUCTS.find((p) => p.id === productId)?.reviews.slice(0, limit) ?? [];
  }
  try {
    const rows = await prisma.review.findMany({
      where: { productId, isApproved: true },
      orderBy: [{ isVerifiedPurchase: "desc" }, { createdAt: "desc" }],
      take: limit,
    });
    return rows.map((r) => ({
      id: r.id,
      customerName: r.customerName,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      isVerifiedPurchase: r.isVerifiedPurchase,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error("[storefront] getProductReviews:", error);
    return DEMO_PRODUCTS.find((p) => p.id === productId)?.reviews.slice(0, limit) ?? [];
  }
}

export async function getRelatedProducts(product: StoreProductDetail, limit = 4): Promise<StoreProductCard[]> {
  if (!isDatabaseConfigured()) {
    return DEMO_PRODUCTS.filter((p) => p.slug !== product.slug && p.categorySlug === product.categorySlug)
      .concat(DEMO_PRODUCTS.filter((p) => p.slug !== product.slug && p.categorySlug !== product.categorySlug))
      .slice(0, limit);
  }
  try {
    // same-category first (ordered by sales), then top sellers to fill the row
    const [sameCat, others] = await Promise.all([
      prisma.product.findMany({
        where: { isActive: true, id: { not: product.id }, category: { is: { slug: product.categorySlug } } },
        orderBy: [{ soldCount: "desc" }],
        take: limit,
        select: PRODUCT_CARD_SELECT,
      }),
      prisma.product.findMany({
        where: { isActive: true, id: { not: product.id }, NOT: { category: { is: { slug: product.categorySlug } } } },
        orderBy: [{ soldCount: "desc" }],
        take: limit,
        select: PRODUCT_CARD_SELECT,
      }),
    ]);
    return [...sameCat, ...others].slice(0, limit).map((r) => mapCard(r));
  } catch (error) {
    console.error("[storefront] getRelatedProducts:", error);
    return DEMO_PRODUCTS.filter((p) => p.slug !== product.slug).slice(0, limit);
  }
}

/* ══════════════════════════ Search (header + shop) ════════════════════════ */

export async function searchProducts(query: string, limit = 6): Promise<StoreProductCard[]> {
  const q = query.trim();
  if (!q) return [];
  if (!isDatabaseConfigured()) {
    const lower = q.toLowerCase();
    return DEMO_PRODUCTS.filter(
      (p) =>
        p.nameBn.toLowerCase().includes(lower) ||
        p.name.toLowerCase().includes(lower) ||
        p.tags.some((t) => t.toLowerCase().includes(lower))
    ).slice(0, limit);
  }
  try {
    const rows = await prisma.product.findMany({
      where: {
        isActive: true,
        OR: [
          { nameBn: { contains: q, mode: "insensitive" } },
          { name: { contains: q, mode: "insensitive" } },
          { tags: { has: q } },
          { shortDescription: { contains: q, mode: "insensitive" } },
        ],
      },
      orderBy: [{ soldCount: "desc" }],
      take: limit,
      select: PRODUCT_CARD_SELECT,
    });
    return rows.map((r) => mapCard(r));
  } catch (error) {
    console.error("[storefront] searchProducts:", error);
    const lower = q.toLowerCase();
    return DEMO_PRODUCTS.filter(
      (p) => p.nameBn.toLowerCase().includes(lower) || p.name.toLowerCase().includes(lower)
    ).slice(0, limit);
  }
}

export async function getProductsByIds(ids: string[], limit = 40): Promise<StoreProductCard[]> {
  if (ids.length === 0) return [];
  if (!isDatabaseConfigured()) {
    return DEMO_PRODUCTS.filter((p) => ids.includes(p.id)).slice(0, limit);
  }
  try {
    const rows = await prisma.product.findMany({
      where: { isActive: true, id: { in: ids } },
      take: limit,
      select: PRODUCT_CARD_SELECT,
    });
    return rows.map((r) => mapCard(r));
  } catch (error) {
    console.error("[storefront] getProductsByIds:", error);
    return DEMO_PRODUCTS.filter((p) => ids.includes(p.id)).slice(0, limit);
  }
}

/* ══════════════════════════ Shop: filters & listing ═══════════════════════ */

export interface ShopFilters {
  q?: string;
  categorySlug?: string;
  brandSlug?: string;
  minPrice?: number;
  maxPrice?: number;
  /** attribute slug → selected value(s) */
  attributes?: Record<string, string[]>;
  sort?: "new" | "price-asc" | "price-desc" | "popular" | "rating";
  page?: number;
}

export interface ShopPage {
  products: StoreProductCard[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const SHOP_PAGE_SIZE = 12;

/** Resolve a category slug (parent or child) to itself + descendant ids. */
async function resolveCategoryIds(slug: string): Promise<string[] | null> {
  const cats = await prisma.category.findMany({
    where: { isActive: true },
    select: { id: true, slug: true, parentId: true },
  });
  const root = cats.find((c) => c.slug === slug);
  if (!root) return null;
  return [root.id, ...cats.filter((c) => c.parentId === root.id).map((c) => c.id)];
}

export async function getShopProducts(filters: ShopFilters): Promise<ShopPage> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = SHOP_PAGE_SIZE;

  const applyJsFilters = (products: StoreProductCard[]): StoreProductCard[] => {
    let list = products;
    if (filters.q) {
      const lower = filters.q.toLowerCase();
      list = list.filter(
        (p) =>
          p.nameBn.toLowerCase().includes(lower) ||
          p.name.toLowerCase().includes(lower) ||
          p.tags.some((t) => t.toLowerCase().includes(lower))
      );
    }
    if (filters.brandSlug) {
      const brand = DEMO_BRANDS.find((b) => b.slug === filters.brandSlug);
      list = brand ? list.filter((p) => p.brandName === brand.name) : [];
    }
    if (filters.minPrice !== undefined) list = list.filter((p) => effectivePrice(p) >= filters.minPrice!);
    if (filters.maxPrice !== undefined) list = list.filter((p) => effectivePrice(p) <= filters.maxPrice!);
    if (filters.categorySlug) {
      // mirror resolveCategoryIds: a child slug allows only itself; a parent
      // slug allows itself + all children
      const allow = new Set<string>();
      const asChild = DEMO_CATEGORIES.flatMap((c) => c.children).find((c) => c.slug === filters.categorySlug);
      const asRoot = DEMO_CATEGORIES.find((c) => c.slug === filters.categorySlug);
      if (asChild) {
        allow.add(asChild.slug);
      } else if (asRoot) {
        allow.add(asRoot.slug);
        asRoot.children.forEach((ch) => allow.add(ch.slug));
      }
      list = allow.size > 0 ? list.filter((p) => allow.has(p.categorySlug)) : [];
    }
    return sortProducts(list, filters.sort);
  };

  if (!isDatabaseConfigured()) {
    const list = applyJsFilters(DEMO_PRODUCTS);
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    return { products: list.slice((safePage - 1) * pageSize, safePage * pageSize), total, page: safePage, pageSize, totalPages };
  }

  try {
    const where: Prisma.ProductWhereInput = { isActive: true };

    if (filters.q) {
      where.OR = [
        { nameBn: { contains: filters.q, mode: "insensitive" } },
        { name: { contains: filters.q, mode: "insensitive" } },
        { tags: { has: filters.q } },
      ];
    }
    if (filters.categorySlug) {
      const ids = await resolveCategoryIds(filters.categorySlug);
      if (!ids) return { products: [], total: 0, page: 1, pageSize, totalPages: 1 };
      where.categoryId = { in: ids };
    }
    if (filters.brandSlug) {
      where.brand = { is: { slug: filters.brandSlug, isActive: true } };
    }
    // effective price range: (salePrice ?? regularPrice) within [min,max]
    const priceCond: Prisma.IntFilter | Prisma.FloatFilter = {};
    if (filters.minPrice !== undefined) priceCond.gte = filters.minPrice;
    if (filters.maxPrice !== undefined) priceCond.lte = filters.maxPrice;
    if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
      where.AND = [
        {
          OR: [
            { salePrice: null, regularPrice: priceCond },
            { salePrice: { not: null, ...priceCond } },
          ],
        },
      ];
    }
    // attribute filters: product must own variants linked to the chosen values
    if (filters.attributes && Object.keys(filters.attributes).length > 0) {
      const attrSlugs = Object.keys(filters.attributes);
      const attributes = await prisma.attribute.findMany({
        where: { slug: { in: attrSlugs } },
        select: { id: true, slug: true, values: { select: { id: true, value: true } } },
      });
      for (const attr of attributes) {
        const wanted = filters.attributes[attr.slug] ?? [];
        if (wanted.length === 0) continue;
        const valueIds = attr.values.filter((v) => wanted.includes(v.value)).map((v) => v.id);
        if (valueIds.length === 0) {
          // unknown value → impossible filter
          return { products: [], total: 0, page: 1, pageSize, totalPages: 1 };
        }
        where.AND = [
          ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
          { variants: { some: { variantValues: { some: { attributeValueId: { in: valueIds } } } } } },
        ];
      }
    }

    // Fetch all matching rows (card-sized select), then sort/paginate in memory:
    // effective price (coalesce) ordering isn't expressible in Prisma orderBy and
    // catalog size for a D2C organic store stays comfortably small.
    const rows = await prisma.product.findMany({ where, select: PRODUCT_CARD_SELECT });
    const list = sortProducts(rows.map((r) => mapCard(r)), filters.sort);
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    return { products: list.slice((safePage - 1) * pageSize, safePage * pageSize), total, page: safePage, pageSize, totalPages };
  } catch (error) {
    console.error("[storefront] getShopProducts:", error);
    const list = applyJsFilters(DEMO_PRODUCTS);
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    return { products: list.slice((safePage - 1) * pageSize, safePage * pageSize), total, page: safePage, pageSize, totalPages };
  }
}

function sortProducts(list: StoreProductCard[], sort?: ShopFilters["sort"]): StoreProductCard[] {
  const arr = [...list];
  switch (sort) {
    case "price-asc":
      return arr.sort((a, b) => effectivePrice(a) - effectivePrice(b));
    case "price-desc":
      return arr.sort((a, b) => effectivePrice(b) - effectivePrice(a));
    case "rating":
      return arr.sort((a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount);
    case "popular":
      return arr.sort((a, b) => b.soldCount - a.soldCount);
    case "new":
    default:
      return arr.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }
}

export interface ShopFacets {
  brands: StoreBrand[];
  categories: StoreCategory[];
  priceMin: number;
  priceMax: number;
  /** filterable attributes with their distinct values */
  attributeGroups: { slug: string; name: string; nameBn: string | null; values: { value: string; valueBn: string | null }[] }[];
}

export async function getShopFacets(): Promise<ShopFacets> {
  const fallback: ShopFacets = {
    brands: DEMO_BRANDS,
    categories: DEMO_CATEGORIES,
    priceMin: 100,
    priceMax: 2500,
    attributeGroups: [
      { slug: "weight", name: "Weight", nameBn: "ওজন", values: [
        { value: "250gm", valueBn: "২৫০ গ্রাম" },
        { value: "500gm", valueBn: "৫০০ গ্রাম" },
        { value: "1kg", valueBn: "১ কেজি" },
        { value: "2kg", valueBn: "২ কেজি" },
      ] },
    ],
  };
  if (!isDatabaseConfigured()) return fallback;
  try {
    const [brands, categories, priceAgg, attributes] = await Promise.all([
      prisma.brand.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, nameBn: true, slug: true, logoUrl: true } }),
      getStoreCategories(),
      prisma.product.findMany({
        where: { isActive: true },
        select: { regularPrice: true, salePrice: true },
      }),
      prisma.attribute.findMany({
        where: { isFilterable: true },
        orderBy: { sortOrder: "asc" },
        select: { slug: true, name: true, nameBn: true, values: { orderBy: { sortOrder: "asc" }, select: { value: true, valueBn: true } } },
      }),
    ]);
    const prices = priceAgg.map((p) => effectivePrice({ regularPrice: p.regularPrice, salePrice: p.salePrice }));
    return {
      brands,
      categories,
      priceMin: prices.length ? Math.floor(Math.min(...prices)) : fallback.priceMin,
      priceMax: prices.length ? Math.ceil(Math.max(...prices)) : fallback.priceMax,
      attributeGroups: attributes.map((a) => ({ slug: a.slug, name: a.name, nameBn: a.nameBn, values: a.values })),
    };
  } catch (error) {
    console.error("[storefront] getShopFacets:", error);
    return fallback;
  }
}

/* ═══════════════════════ Checkout operational data ════════════════════════ */

export async function getDeliveryZones(): Promise<StoreZone[]> {
  if (!isDatabaseConfigured()) return DEMO_ZONES;
  try {
    const rows = await prisma.deliveryZone.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });
    if (rows.length === 0) return DEMO_ZONES;
    return rows.map((z) => ({
      id: z.id,
      name: z.name,
      nameBn: z.nameBn,
      charge: z.charge,
      estimatedDays: z.estimatedDays,
      freeDeliveryThreshold: z.freeDeliveryThreshold,
    }));
  } catch (error) {
    console.error("[storefront] getDeliveryZones:", error);
    return DEMO_ZONES;
  }
}

export async function getPaymentMethods(): Promise<StorePaymentMethod[]> {
  if (!isDatabaseConfigured()) return DEMO_PAYMENT_METHODS;
  try {
    const rows = await prisma.paymentMethod.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });
    if (rows.length === 0) return DEMO_PAYMENT_METHODS;
    return rows.map((m) => ({
      id: m.id,
      code: m.code,
      name: m.name,
      nameBn: m.nameBn,
      instructions: m.instructions,
      accountNumber: m.accountNumber,
      isOnline: m.isOnline,
    }));
  } catch (error) {
    console.error("[storefront] getPaymentMethods:", error);
    return DEMO_PAYMENT_METHODS;
  }
}

/* ═══════════════════════════ Invoice (printable) ══════════════════════════ */

export interface InvoiceOrder {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  deliveryZoneName: string;
  deliveryCharge: number;
  subtotal: number;
  discountAmount: number;
  couponCode: string | null;
  referralDiscount: number;
  rewardDiscount: number;
  total: number;
  paymentMethodCode: string | null;
  paymentStatus: string;
  paymentTrxId: string | null;
  status: string;
  createdAt: string;
  customerNote: string | null;
  items: {
    productName: string;
    variantTitle: string | null;
    sku: string | null;
    unitPrice: number;
    quantity: number;
    subtotal: number;
  }[];
}

/**
 * Order lookup for the printable invoice page — the `phone` (or its last 4
 * digits) must match the order's customer phone, so a bare order number is
 * not enough to open someone else's invoice.
 */
export async function getInvoiceOrder(
  orderNumber: string,
  phoneProof: string
): Promise<InvoiceOrder | null> {
  const normalized = orderNumber.trim().toUpperCase();
  if (!normalized || !phoneProof) return null;

  if (!isDatabaseConfigured()) {
    // demo access guard mirrors production: full number or last-4 must match
    const proof = phoneProof.replace(/\D/g, "");
    if (!proof.endsWith("5678")) return null;
    const demo = DEMO_PRODUCTS.slice(0, 1);
    return {
      orderNumber: normalized,
      customerName: "রহিম উদ্দিন",
      customerPhone: phoneProof.endsWith("5678") ? "01812345678" : phoneProof,
      customerAddress: "বাড়ি ২৪, লেন ৩, মিরপুর ডিওএইচএস, ঢাকা-১২১৬",
      deliveryZoneName: "Inside Dhaka",
      deliveryCharge: 60,
      subtotal: 1030,
      discountAmount: 100,
      couponCode: "FIRST10",
      referralDiscount: 0,
      rewardDiscount: 0,
      total: 990,
      paymentMethodCode: "COD",
      paymentStatus: "PENDING",
      paymentTrxId: null,
      status: "PENDING",
      createdAt: new Date().toISOString(),
      customerNote: null,
      items: demo.map((p) => ({
        productName: p.nameBn,
        variantTitle: p.variants[0]?.title ?? null,
        sku: p.variants[0]?.sku ?? p.slug,
        unitPrice: p.salePrice ?? p.regularPrice,
        quantity: 1,
        subtotal: p.salePrice ?? p.regularPrice,
      })),
    };
  }

  try {
    const order = await prisma.order.findUnique({
      where: { orderNumber: normalized },
      include: { items: true },
    });
    if (!order) return null;
    const proof = phoneProof.replace(/\D/g, "");
    const last4 = order.customerPhone.slice(-4);
    if (proof !== order.customerPhone.replace(/^\+880/, "0") && proof !== last4) return null;

    return {
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      customerAddress: order.customerAddress,
      deliveryZoneName: order.deliveryZoneName,
      deliveryCharge: order.deliveryCharge,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      couponCode: order.couponCode,
      referralDiscount: order.referralDiscount,
      rewardDiscount: order.rewardDiscount,
      total: order.total,
      paymentMethodCode: order.paymentMethodCode,
      paymentStatus: order.paymentStatus,
      paymentTrxId: order.paymentTrxId,
      status: order.status,
      createdAt: order.createdAt.toISOString(),
      customerNote: order.customerNote,
      items: order.items.map((i) => ({
        productName: i.productName,
        variantTitle: i.variantTitle,
        sku: i.sku,
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        subtotal: i.subtotal,
      })),
    };
  } catch (error) {
    console.error("[storefront] getInvoiceOrder:", error);
    return null;
  }
}
