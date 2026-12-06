import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { Breadcrumb, ProductDetailClient } from "@/components/storefront/product-detail-client";
import { LandingSections } from "@/components/storefront/landing-sections";
import { SectionHeading } from "@/components/storefront/section-heading";
import { ProductRow } from "@/components/storefront/product-row";
import {
  getDeliveryZones,
  getPaymentMethods,
  getProductBySlug,
  getProductReviews,
  getRelatedProducts,
} from "@/lib/storefront/queries";
import { getPublicSettings } from "@/lib/storefront/settings";
import { formatBDT } from "@/lib/format";

/**
 * /product/[slug] — the ALL-IN-ONE page: purchase panel (gallery + variant
 * selector) → Landing Page storytelling blocks → embedded Instant Checkout
 * form (#instant-checkout) → related products. No /checkout route exists;
 * conversion happens right here (plus Quick Checkout inside the cart drawer).
 */

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "পণ্যটি পাওয়া যায়নি" };
  return {
    title: product.nameBn,
    description: product.metaDescription ?? product.shortDescription ?? undefined,
    openGraph: {
      title: `${product.nameBn} — ${formatBDT(product.salePrice ?? product.regularPrice)}`,
      description: product.shortDescription ?? undefined,
      images: product.imageUrl ? [product.imageUrl] : undefined,
      type: "website",
    },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const [reviews, related, zones, paymentMethods, settings] = await Promise.all([
    getProductReviews(product.id, 10),
    getRelatedProducts(product, 6),
    getDeliveryZones(),
    getPaymentMethods(),
    getPublicSettings(),
  ]);

  return (
    <div className="container py-6 sm:py-8">
      <Breadcrumb
        items={[
          { label: "হোম", href: "/" },
          { label: product.categoryName, href: `/category/${product.categorySlug}` },
          { label: product.nameBn },
        ]}
      />

      <div className="mt-4 sm:mt-6">
        <ProductDetailClient
          product={product}
          zones={zones}
          paymentMethods={paymentMethods}
          freeDeliveryThreshold={settings.freeDeliveryThreshold}
          referralRules={{
            refereeDiscountType: settings.referral.refereeDiscountType,
            refereeDiscountValue: settings.referral.refereeDiscountValue,
            minOrder: settings.referral.minOrder,
          }}
          hotline={settings.hotline}
          whatsappNumber={settings.whatsappNumber}
        >
          <LandingSections
            landing={product.landing}
            description={product.description}
            shortDescription={product.shortDescription}
            productName={product.nameBn}
            reviews={reviews}
            ratingAvg={product.ratingAvg}
            ratingCount={product.ratingCount}
          />
        </ProductDetailClient>
      </div>

      {/* Related products */}
      {related.length > 0 && (
        <section className="mt-14 border-t border-cream-200 pt-10 sm:mt-16">
          <SectionHeading
            title="এই পণ্যগুলোও দেখুন"
            subtitle="কাস্টমাররা সাথে সাথে এগুলোও অর্ডার করে"
          />
          <ProductRow products={related} />
        </section>
      )}
    </div>
  );
}
