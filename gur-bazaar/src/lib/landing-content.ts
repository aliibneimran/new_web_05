/**
 * Landing Page Content Builder — structured JSON stored on `Product.landingContent`.
 *
 * Shape mirrors prisma/seed.ts `LandingContent` — the storefront product page
 * (/product/[slug], Phase 3) renders every section from this single object:
 *
 *   heroHighlights      → hero bullet chips (title + desc)
 *   bulletBenefits      → "কেন খাবেন" list
 *   trustPoints         → icon trust badges (purity / delivery / COD)
 *   productionProcess   → purity & process numbered steps
 *   nutritionalBenefits → nutrition / value chips
 *   videoUrl            → embedded YouTube / Facebook video URL
 *   faqs                → accordion Q&A
 */

import { z } from "zod";

export interface LandingHeroHighlight {
  title: string;
  desc: string;
}

export interface LandingTrustPoint {
  /** lucide icon key from TRUST_POINT_ICONS, e.g. "shield-check" */
  icon: string;
  title: string;
  desc: string;
}

export interface LandingFaq {
  q: string;
  a: string;
}

export interface LandingContent {
  heroHighlights: LandingHeroHighlight[];
  bulletBenefits: string[];
  trustPoints: LandingTrustPoint[];
  productionProcess: string[];
  nutritionalBenefits: string[];
  videoUrl: string | null;
  faqs: LandingFaq[];
}

/** Icon catalogue offered in the Landing Builder trust-point editor. */
export const TRUST_POINT_ICONS = [
  "shield-check",
  "truck",
  "wallet",
  "leaf",
  "sprout",
  "award",
  "flask-conical",
  "recycle",
  "heart-handshake",
  "clock",
] as const;

const heroHighlightSchema = z.object({
  title: z.string().trim().min(1).max(80),
  desc: z.string().trim().min(1).max(220),
});

const trustPointSchema = z.object({
  icon: z.string().trim().max(40),
  title: z.string().trim().min(1).max(80),
  desc: z.string().trim().max(200),
});

const faqSchema = z.object({
  q: z.string().trim().min(1).max(200),
  a: z.string().trim().min(1).max(1200),
});

export const landingContentSchema = z.object({
  heroHighlights: z.array(heroHighlightSchema).max(6).default([]),
  bulletBenefits: z.array(z.string().trim().min(1).max(200)).max(12).default([]),
  trustPoints: z.array(trustPointSchema).max(6).default([]),
  productionProcess: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
  nutritionalBenefits: z.array(z.string().trim().min(1).max(200)).max(10).default([]),
  videoUrl: z
    .string()
    .trim()
    .max(500)
    .url("সঠিক ভিডিও লিংক দিন (https:// দিয়ে শুরু হতে হবে)।")
    .nullable()
    .or(z.literal("").transform(() => null))
    .default(null),
  faqs: z.array(faqSchema).max(15).default([]),
});

export type LandingContentInput = z.input<typeof landingContentSchema>;

/**
 * Coerce arbitrary JSON (from the DB or the builder form) into a complete
 * `LandingContent` — fills missing sections with empty arrays so the
 * storefront renderer never has to null-check every field.
 */
export function normalizeLandingContent(raw: unknown): LandingContent {
  const obj = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;

  const cleanString = (value: unknown, max = 300): string =>
    typeof value === "string" ? value.trim().slice(0, max) : "";

  const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

  return {
    heroHighlights: arr(obj.heroHighlights)
      .map((item) => {
        const it = (item ?? {}) as Record<string, unknown>;
        return { title: cleanString(it.title, 80), desc: cleanString(it.desc, 220) };
      })
      .filter((it) => it.title && it.desc)
      .slice(0, 6),
    bulletBenefits: arr(obj.bulletBenefits)
      .map((v) => cleanString(v, 200))
      .filter(Boolean)
      .slice(0, 12),
    trustPoints: arr(obj.trustPoints)
      .map((item) => {
        const it = (item ?? {}) as Record<string, unknown>;
        return {
          icon: cleanString(it.icon, 40) || "shield-check",
          title: cleanString(it.title, 80),
          desc: cleanString(it.desc, 200),
        };
      })
      .filter((it) => it.title)
      .slice(0, 6),
    productionProcess: arr(obj.productionProcess)
      .map((v) => cleanString(v, 300))
      .filter(Boolean)
      .slice(0, 10),
    nutritionalBenefits: arr(obj.nutritionalBenefits)
      .map((v) => cleanString(v, 200))
      .filter(Boolean)
      .slice(0, 10),
    videoUrl: cleanString(obj.videoUrl, 500) || null,
    faqs: arr(obj.faqs)
      .map((item) => {
        const it = (item ?? {}) as Record<string, unknown>;
        return { q: cleanString(it.q, 200), a: cleanString(it.a, 1200) };
      })
      .filter((it) => it.q && it.a)
      .slice(0, 15),
  };
}

/** True when nothing meaningful was entered — lets the UI show an empty-state hint. */
export function isEmptyLandingContent(content: LandingContent): boolean {
  return (
    content.heroHighlights.length === 0 &&
    content.bulletBenefits.length === 0 &&
    content.trustPoints.length === 0 &&
    content.productionProcess.length === 0 &&
    content.nutritionalBenefits.length === 0 &&
    !content.videoUrl &&
    content.faqs.length === 0
  );
}
