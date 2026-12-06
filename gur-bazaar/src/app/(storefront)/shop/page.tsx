import type { Metadata } from "next";
import { Suspense } from "react";

import { ShopView } from "@/components/storefront/shop-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "সব পণ্য",
  description: "খেজুরের গুড়, খাঁটি মধু, ঘানি ঘি ও অর্গানিক পণ্যের সম্পূর্ণ কালেকশন — সারা দেশে হোম ডেলিভারি।",
};

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolved = await searchParams;
  return (
    <Suspense fallback={null}>
      <ShopView searchParams={resolved} />
    </Suspense>
  );
}
