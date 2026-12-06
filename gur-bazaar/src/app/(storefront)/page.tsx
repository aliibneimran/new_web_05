import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Banknote,
  Handshake,
  Leaf,
  Quote,
  ShieldCheck,
  Sprout,
  Star,
  Truck,
  Zap,
} from "lucide-react";

import { HeroSlider } from "@/components/storefront/hero-slider";
import { Countdown } from "@/components/storefront/countdown";
import { ProductCard } from "@/components/storefront/product-card";
import { ProductRow } from "@/components/storefront/product-row";
import { ProductImage } from "@/components/storefront/product-image";
import { RatingStars } from "@/components/storefront/rating-stars";
import { SectionHeading } from "@/components/storefront/section-heading";
import { Badge } from "@/components/ui/badge";
import { formatBDT } from "@/lib/format";
import {
  getActiveFlashSale,
  getBestSellers,
  getFeaturedProducts,
  getHeroSlides,
  getStoreCategories,
  getTopReviews,
} from "@/lib/storefront/queries";
import { getPublicSettings } from "@/lib/storefront/settings";

/**
 * Home page — Hero slider, trust badges, category showcase, active flash sale
 * with live countdown, category-wise product rows, customer reviews and the
 * brand story section.
 */

export const dynamic = "force-dynamic";

const TRUST_BADGES = [
  { icon: Leaf, title: "১০০% খাঁটি গ্যারান্টি", desc: "ভেজাল মুক্ত, ল্যাব টেস্টেড" },
  { icon: Truck, title: "দ্রুত হোম ডেলিভারি", desc: "ঢাকায় ২৪-৪৮ ঘণ্টা" },
  { icon: Banknote, title: "ক্যাশ অন ডেলিভারি", desc: "পণ্য হাতে পেয়ে মূল্য দিন" },
  { icon: Handshake, title: "সহজ রিটার্ন", desc: "সমস্যা হলে রিপ্লেসমেন্ট" },
];

export default async function HomePage() {
  const [slides, categories, flashSale, featured, bestSellers, reviews, settings] = await Promise.all([
    getHeroSlides(),
    getStoreCategories(),
    getActiveFlashSale(),
    getFeaturedProducts(8),
    getBestSellers(8),
    getTopReviews(6),
    getPublicSettings(),
  ]);

  const showcaseCategories = categories.flatMap((c) => [c, ...c.children]).slice(0, 6);

  return (
    <div className="flex flex-col">
      <HeroSlider slides={slides} />

      {/* Trust badges */}
      <section className="border-b border-cream-200 bg-cream-50/70">
        <div className="container grid grid-cols-2 gap-3 py-5 sm:grid-cols-4 sm:gap-4">
          {TRUST_BADGES.map((b) => (
            <div key={b.title} className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-forest-100 text-forest-700">
                <b.icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight">{b.title}</p>
                <p className="truncate text-xs text-muted-foreground">{b.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Category showcase */}
      <section className="container py-10 sm:py-14">
        <SectionHeading
          title="ক্যাটাগরি অনুযায়ী কেনাকাটা"
          subtitle="গুড়, মধু, ঘি ও অর্গানিক নিত্যপণ্য — সব এক জায়গায়"
          action={
            <Link href="/shop" className="inline-flex items-center gap-1 text-sm font-semibold text-forest-700 hover:text-forest-800">
              সব দেখুন <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {showcaseCategories.map((cat, i) => (
            <Link
              key={cat.id}
              href={`/category/${cat.slug}`}
              className="group flex flex-col items-center gap-2.5 rounded-xl border border-cream-200 bg-card p-4 text-center shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lifted"
            >
              <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-cream-100 to-gold-100 text-2xl transition-transform group-hover:scale-105">
                {cat.imageUrl ? (
                  <ProductImage src={cat.imageUrl} alt={cat.nameBn} seed={cat.slug} className="h-full w-full" iconClassName="h-6 w-6" />
                ) : (
                  <span aria-hidden>{["🍯", "🫙", "🥄", "🌾", "🍯", "🌿"][i % 6]}</span>
                )}
              </span>
              <span className="text-sm font-bold leading-tight">{cat.nameBn}</span>
              <span className="line-clamp-1 text-[11px] text-muted-foreground">{cat.description}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Flash sale */}
      {flashSale && flashSale.products.length > 0 && (
        <section className="border-y border-gold-200 bg-gradient-to-b from-gold-50 to-cream-50 py-10 sm:py-14">
          <div className="container">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <Badge className="mb-2 gap-1 bg-terracotta-600 px-3 py-1 text-white hover:bg-terracotta-700">
                  <Zap className="h-3.5 w-3.5 fill-current" />
                  ফ্ল্যাশ সেল চলছে
                </Badge>
                <h2 className="text-2xl font-bold sm:text-3xl">{flashSale.campaign.nameBn ?? flashSale.campaign.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  সীমিত সময়ের অফার — {flashSale.campaign.discountValue}
                  {flashSale.campaign.discountType === "PERCENTAGE" ? "% পর্যন্ত ছাড়" : "৳ ফ্ল্যাট ছাড়"}
                </p>
              </div>
              <div className="flex flex-col items-start gap-1.5 sm:items-end">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  অফার শেষ হতে বাকি
                </span>
                <Countdown endsAt={flashSale.campaign.endsAt} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {flashSale.products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Featured */}
      {featured.length > 0 && (
        <section className="container py-10 sm:py-14">
          <SectionHeading
            title="আমাদের সেরা সংগ্রহ"
            subtitle="কারিগর নির্বাচিত প্রিমিয়াম পণ্য — প্রতিটি ব্যাচ যাচাই করা"
            action={
              <Link href="/shop?sort=popular" className="inline-flex items-center gap-1 text-sm font-semibold text-forest-700 hover:text-forest-800">
                সব দেখুন <ArrowRight className="h-4 w-4" />
              </Link>
            }
          />
          <ProductRow products={featured} />
        </section>
      )}

      {/* Best sellers */}
      {bestSellers.length > 0 && (
        <section className="bg-cream-50/70 py-10 sm:py-14">
          <div className="container">
            <SectionHeading
              title="বেস্ট সেলার — সবাই যা নিচ্ছে"
              subtitle="২০,০০০+ পরিবারের ভরসার কারণ"
              action={
                <Link href="/shop?sort=popular" className="inline-flex items-center gap-1 text-sm font-semibold text-forest-700 hover:text-forest-800">
                  সব দেখুন <ArrowRight className="h-4 w-4" />
                </Link>
              }
            />
            <ProductRow products={bestSellers} />
          </div>
        </section>
      )}

      {/* Customer reviews */}
      {reviews.length > 0 && (
        <section className="container py-10 sm:py-14">
          <SectionHeading
            title="কাস্টমার রিভিউ"
            subtitle="যারা অর্ডার করেছেন তাদের সত্যিকারের অভিজ্ঞতা"
            align="center"
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {reviews.map((review) => (
              <figure key={review.id} className="relative flex flex-col gap-3 rounded-xl border border-cream-200 bg-card p-5 shadow-soft">
                <Quote className="absolute right-4 top-4 h-6 w-6 text-cream-300" />
                <RatingStars rating={review.rating} showCount={false} />
                <blockquote className="text-sm leading-relaxed text-foreground/90">
                  {review.comment}
                </blockquote>
                <figcaption className="mt-auto flex items-center gap-2.5 border-t border-dashed border-cream-200 pt-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-forest-100 text-sm font-bold text-forest-700">
                    {review.customerName.charAt(0)}
                  </span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-sm font-bold">
                      {review.customerName}
                      {review.isVerifiedPurchase && (
                        <BadgeCheck className="h-3.5 w-3.5 text-forest-600" aria-label="ভেরিফাইড ক্রেতা" />
                      )}
                    </p>
                    {review.productSlug && (
                      <Link href={`/product/${review.productSlug}`} className="truncate text-xs text-muted-foreground hover:text-forest-700">
                        {review.productName}
                      </Link>
                    )}
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {/* Brand story */}
      <section className="border-t border-cream-200 bg-forest-deep py-12 text-cream-100 sm:py-16">
        <div className="container grid items-center gap-8 lg:grid-cols-2">
          <div>
            <Badge variant="outline" className="mb-4 gap-1.5 border-gold-300/40 bg-gold-400/10 px-3 py-1.5 text-xs font-semibold text-gold-300">
              <Sprout className="h-3.5 w-3.5" />
              আমাদের গল্প
            </Badge>
            <h2 className="text-2xl font-bold leading-snug text-cream-50 sm:text-3xl">
              চান্দপুরের এক গুড়-কারিগরের পরিবার থেকে শুরু
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-cream-200/90 sm:text-base">
              {settings.brandStory}
            </p>
            <div className="mt-6 grid grid-cols-3 gap-4">
              {[
                { value: "২০,০০০+", label: "সন্তুষ্ট পরিবার" },
                { value: "৬+", label: "বছরের অভিজ্ঞতা" },
                { value: "১০০%", label: "ভেজাল মুক্ত" },
              ].map((stat) => (
                <div key={stat.label} className="rounded-lg border border-cream-50/15 bg-cream-50/5 p-3 text-center">
                  <p className="text-xl font-bold text-gold-300">{stat.value}</p>
                  <p className="mt-0.5 text-[11px] text-cream-300/80">{stat.label}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/shop"
                className="inline-flex h-11 items-center gap-2 rounded-md bg-gold-400 px-6 text-sm font-bold text-forest-950 shadow-lifted transition-colors hover:bg-gold-300"
              >
                এখনই অর্ডার করুন
                <ArrowRight className="h-4 w-4" />
              </Link>
              <span className="inline-flex items-center gap-2 rounded-md border border-cream-50/25 px-4 text-sm font-medium text-cream-200">
                <ShieldCheck className="h-4 w-4 text-gold-300" />
                নয়তো টাকা ফেরত গ্যারান্টি
              </span>
            </div>
          </div>

          {/* story visual */}
          <div className="relative hidden h-80 overflow-hidden rounded-2xl border border-cream-50/15 lg:block">
            <div className="absolute inset-0 bg-gradient-to-br from-gold-400/25 via-transparent to-terracotta-500/25" />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-center">
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-gold-400/20 ring-2 ring-gold-300/50">
                <Leaf className="h-10 w-10 text-gold-300" />
              </span>
              <p className="max-w-xs text-sm leading-relaxed text-cream-200">
                &ldquo;প্রতিটি পাটালির পেছনে থাকে ভোর ৪টার রস সংগ্রহ আর পাঁচ ঘণ্টার কষা — আমরা সেই ধৈর্যের পথেই হাঁটি।&rdquo;
              </p>
              <p className="text-xs font-semibold uppercase tracking-widest text-gold-300">— প্রতিষ্ঠাতা, {settings.brandName}</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
