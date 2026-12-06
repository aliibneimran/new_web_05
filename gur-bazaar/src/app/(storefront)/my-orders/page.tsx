import type { Metadata } from "next";

import { SectionHeading } from "@/components/storefront/section-heading";
import { MyOrdersClient } from "@/components/storefront/my-orders-client";

export const metadata: Metadata = {
  title: "আমার অর্ডার ও রেফারেল",
  description: "মোবাইল নম্বর দিয়ে অর্ডার হিস্ট্রি, ইনভয়েস ও রেফারেল রিওয়ার্ড দেখুন।",
};

export default function MyOrdersPage() {
  return (
    <div className="container py-8 sm:py-12">
      <SectionHeading
        title="আমার অর্ডার ও রেফারেল"
        subtitle="অর্ডার হিস্ট্রি, প্রিন্টেবল ইনভয়েস, রেফারেল কোড ও রিওয়ার্ড ব্যালেন্স — সব এক জায়গায়"
        align="center"
      />
      <MyOrdersClient />
    </div>
  );
}
