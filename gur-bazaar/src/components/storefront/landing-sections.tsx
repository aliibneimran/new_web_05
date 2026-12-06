import Link from "next/link";
import {
  Award,
  Check,
  Clock,
  FlaskConical,
  HeartHandshake,
  Leaf,
  PlayCircle,
  Recycle,
  ShieldCheck,
  Sprout,
  Star,
  Truck,
  Wallet,
} from "lucide-react";

import { RatingStars } from "@/components/storefront/rating-stars";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { formatDate } from "@/lib/format";
import { TRUST_POINT_ICONS } from "@/lib/landing-content";
import type { LandingContent } from "@/lib/landing-content";
import type { StoreProductDetail, StoreReview } from "@/lib/storefront/types";

/**
 * Product Landing Page storytelling blocks — rendered between the purchase
 * panel and the #instant-checkout form from the admin Landing Builder JSON
 * (Product.landingContent).
 */

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  "shield-check": ShieldCheck,
  truck: Truck,
  wallet: Wallet,
  leaf: Leaf,
  sprout: Sprout,
  award: Award,
  "flask-conical": FlaskConical,
  recycle: Recycle,
  "heart-handshake": HeartHandshake,
  clock: Clock,
};

function TrustIcon({ name }: { name: string }) {
  const Icon = ICON_MAP[name] ?? ShieldCheck;
  return <Icon className="h-5 w-5" />;
}

/** Extract a YouTube embed src from any common share URL shape. */
function youtubeEmbedSrc(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("youtube.com")) {
      const v = parsed.searchParams.get("v");
      if (v) return `https://www.youtube.com/embed/${v}`;
      if (parsed.pathname.startsWith("/embed/")) return url;
      if (parsed.pathname.startsWith("/shorts/")) {
        return `https://www.youtube.com/embed/${parsed.pathname.split("/")[2]}`;
      }
    }
    if (parsed.hostname === "youtu.be") {
      return `https://www.youtube.com/embed${parsed.pathname}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function LandingSections({
  landing,
  description,
  shortDescription,
  productName,
  reviews,
  ratingAvg,
  ratingCount,
}: {
  landing: LandingContent;
  description: string | null;
  shortDescription: string | null;
  productName: string;
  reviews: StoreReview[];
  ratingAvg: number;
  ratingCount: number;
}) {
  const hasAny =
    landing.heroHighlights.length > 0 ||
    landing.bulletBenefits.length > 0 ||
    landing.trustPoints.length > 0 ||
    landing.productionProcess.length > 0 ||
    landing.nutritionalBenefits.length > 0 ||
    landing.videoUrl !== null ||
    landing.faqs.length > 0 ||
    Boolean(description);

  if (!hasAny && reviews.length === 0) return null;

  const embedSrc = landing.videoUrl ? youtubeEmbedSrc(landing.videoUrl) : null;

  return (
    <div className="flex flex-col gap-10 sm:gap-14">
      {/* Hero highlights */}
      {landing.heroHighlights.length > 0 && (
        <section className="grid gap-3 sm:grid-cols-3">
          {landing.heroHighlights.map((h) => (
            <div key={h.title} className="rounded-xl border border-gold-200 bg-gold-50/70 p-4">
              <p className="flex items-center gap-2 text-sm font-bold text-forest-900">
                <Star className="h-4 w-4 fill-gold-500 text-gold-500" />
                {h.title}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-forest-900/80">{h.desc}</p>
            </div>
          ))}
        </section>
      )}

      {/* Description */}
      {(shortDescription || description) && (
        <section>
          <h2 className="text-xl font-bold sm:text-2xl">
            {productName} — বিস্তারিত
          </h2>
          {shortDescription && (
            <p className="mt-3 text-base font-medium leading-relaxed text-forest-900">{shortDescription}</p>
          )}
          {description && (
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
              {description}
            </p>
          )}
        </section>
      )}

      {/* Benefits */}
      {landing.bulletBenefits.length > 0 && (
        <section className="rounded-xl border border-cream-200 bg-cream-50/60 p-5 sm:p-6">
          <h2 className="text-xl font-bold sm:text-2xl">কেন এই পণ্যটি নেবেন?</h2>
          <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {landing.bulletBenefits.map((b) => (
              <li key={b} className="flex items-start gap-2.5 text-sm leading-relaxed">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-forest-100">
                  <Check className="h-3 w-3 text-forest-700" strokeWidth={3} />
                </span>
                {b}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Trust points */}
      {landing.trustPoints.length > 0 && (
        <section className="grid gap-3 sm:grid-cols-3">
          {landing.trustPoints.map((t) => (
            <div key={t.title} className="rounded-xl border border-cream-200 bg-card p-4 shadow-soft">
              <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-lg bg-forest-100 text-forest-700">
                <TrustIcon name={t.icon} />
              </span>
              <p className="text-sm font-bold">{t.title}</p>
              {t.desc && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t.desc}</p>}
            </div>
          ))}
        </section>
      )}

      {/* Production process */}
      {landing.productionProcess.length > 0 && (
        <section>
          <h2 className="text-xl font-bold sm:text-2xl">পিওরিটি ও উৎপাদন প্রক্রিয়া</h2>
          <ol className="mt-4 space-y-3">
            {landing.productionProcess.map((step, i) => (
              <li key={step} className="flex items-start gap-3.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest-700 text-sm font-bold text-cream-50">
                  {i + 1}
                </span>
                <p className="pt-1.5 text-sm leading-relaxed sm:text-[15px]">{step}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Nutrition chips */}
      {landing.nutritionalBenefits.length > 0 && (
        <section className="rounded-xl border border-forest-200 bg-forest-50/70 p-5 sm:p-6">
          <h2 className="text-xl font-bold sm:text-2xl">পুষ্টিগুণ</h2>
          <div className="mt-3.5 flex flex-wrap gap-2">
            {landing.nutritionalBenefits.map((n) => (
              <span key={n} className="rounded-full border border-forest-200 bg-card px-3.5 py-1.5 text-xs font-medium text-forest-900 sm:text-sm">
                <Leaf className="mr-1.5 inline h-3.5 w-3.5 text-forest-600" />
                {n}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Video */}
      {landing.videoUrl && (
        <section>
          <h2 className="flex items-center gap-2 text-xl font-bold sm:text-2xl">
            <PlayCircle className="h-6 w-6 text-terracotta-600" />
            ভিডিওতে দেখে নিন
          </h2>
          <div className="mt-4 overflow-hidden rounded-xl border border-cream-200 bg-black shadow-soft">
            {embedSrc ? (
              <div className="aspect-video">
                <iframe
                  src={embedSrc}
                  title={`${productName} ভিডিও`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  loading="lazy"
                  className="h-full w-full"
                />
              </div>
            ) : (
              <a
                href={landing.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex aspect-video flex-col items-center justify-center gap-2 text-cream-100"
              >
                <PlayCircle className="h-12 w-12" />
                <span className="text-sm font-semibold underline">ভিডিওটি দেখুন</span>
              </a>
            )}
          </div>
        </section>
      )}

      {/* Verified reviews */}
      <section id="reviews">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-xl font-bold sm:text-2xl">
            ভেরিফাইড রিভিউ
            <span className="ml-2 align-middle">
              <RatingStars rating={ratingAvg} count={ratingCount} />
            </span>
          </h2>
          {reviews.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {ratingCount} টি রিভিউ · গড় {ratingAvg.toFixed(1)}/৫
            </p>
          )}
        </div>
        {reviews.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-cream-300 bg-cream-50/50 p-6 text-center text-sm text-muted-foreground">
            এখনো কোনো রিভিউ নেই — আপনি অর্ডার করে প্রথম রিভিউটি লিখুন!
          </p>
        ) : (
          <ul className="mt-4 grid gap-3.5 sm:grid-cols-2">
            {reviews.map((r) => (
              <li key={r.id} className="rounded-xl border border-cream-200 bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-forest-100 text-sm font-bold text-forest-700">
                      {r.customerName.charAt(0)}
                    </span>
                    <div>
                      <p className="text-sm font-bold">{r.customerName}</p>
                      <p className="text-[11px] text-muted-foreground">{formatDate(r.createdAt)}</p>
                    </div>
                  </div>
                  <RatingStars rating={r.rating} showCount={false} />
                </div>
                {r.title && <p className="mt-2.5 text-sm font-bold text-forest-900">{r.title}</p>}
                {r.comment && <p className="mt-1 text-sm leading-relaxed text-foreground/85">{r.comment}</p>}
                {r.isVerifiedPurchase && (
                  <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-forest-50 px-2 py-0.5 text-[10px] font-bold text-forest-700">
                    <ShieldCheck className="h-3 w-3" />
                    ভেরিফাইড ক্রেতা
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* FAQs */}
      {landing.faqs.length > 0 && (
        <section id="faq">
          <h2 className="text-xl font-bold sm:text-2xl">সাধারণ প্রশ্ন (FAQ)</h2>
          <Accordion type="single" collapsible className="mt-4">
            {landing.faqs.map((f, i) => (
              <AccordionItem key={f.q} value={`faq-${i}`}>
                <AccordionTrigger className="text-left text-sm font-semibold sm:text-base">
                  {f.q}
                </AccordionTrigger>
                <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                  {f.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>
      )}

      {/* related CTA */}
      <div className="rounded-xl bg-forest-deep p-5 text-center text-cream-100 sm:p-6">
        <p className="text-lg font-bold text-cream-50">আপনার পছন্দের প্যাকটি অর্ডার করুন এখনই</p>
        <p className="mt-1 text-sm text-cream-200/85">
          নিচের ইনস্ট্যান্ট অর্ডার ফর্ম পূরণ করুন — ক্যাশ অন ডেলিভারিতে পণ্য হাতে পেয়ে টাকা দিন
        </p>
        <a
          href="#instant-checkout"
          className="mt-4 inline-flex h-11 items-center gap-2 rounded-md bg-gold-400 px-6 text-sm font-bold text-forest-950 shadow-lifted transition-colors hover:bg-gold-300"
        >
          অর্ডার ফর্মে যান ↓
        </a>
      </div>
    </div>
  );
}

/** Small helper re-export for breadcrumb category links. */
export function CategoryLink({ name, slug }: { name: string; slug: string }) {
  return (
    <Link href={`/category/${slug}`} className="transition-colors hover:text-forest-700">
      {name}
    </Link>
  );
}
