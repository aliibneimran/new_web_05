import type { Metadata } from "next";
import { Suspense } from "react";

import { SectionHeading } from "@/components/storefront/section-heading";
import { TrackOrderClient } from "@/components/storefront/track-order-client";

export const metadata: Metadata = {
  title: "অর্ডার ট্র্যাকিং",
  description: "অর্ডার নম্বর দিয়ে লাইভ ডেলিভারি স্ট্যাটাস দেখুন — খাঁটি বাজার।",
};

export default function TrackOrderPage() {
  return (
    <div className="container py-8 sm:py-12">
      <SectionHeading
        title="অর্ডার ট্র্যাক করুন"
        subtitle="অর্ডার নম্বর দিয়ে লাইভ স্ট্যাটাস — প্লেসড থেকে ডেলিভারি পর্যন্ত"
        align="center"
      />
      <Suspense fallback={null}>
        <TrackOrderClient />
      </Suspense>
    </div>
  );
}
