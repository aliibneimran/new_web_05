import type { Metadata } from "next";

import { SectionHeading } from "@/components/storefront/section-heading";
import { WishlistClient } from "@/components/storefront/wishlist-client";

export const metadata: Metadata = {
  title: "উইশলিস্ট",
  description: "আপনার সেভ করা পছন্দের পণ্যের তালিকা — খাঁটি বাজার।",
};

export default function WishlistPage() {
  return (
    <div className="container py-8 sm:py-12">
      <SectionHeading
        title="আমার উইশলিস্ট"
        subtitle="পছন্দের পণ্য সেভ করে রাখুন — পরে সহজে অর্ডার করুন"
      />
      <WishlistClient />
    </div>
  );
}
