import type { Metadata } from "next";
import { getAttributesForManager } from "@/lib/admin/actions/attributes";
import { AttributeManager } from "@/components/admin/attribute-manager";

export const metadata: Metadata = { title: "অ্যাট্রিবিউট ম্যানেজমেন্ট" };
export const dynamic = "force-dynamic";

export default async function AdminAttributesPage() {
  const result = await getAttributesForManager();

  if (!result.ok || !result.attributes) {
    return (
      <div className="rounded-xl border border-terracotta-200 bg-terracotta-50 p-6 text-sm text-terracotta-800">
        {result.error ?? "ডেটা লোড করা যায়নি।"}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold sm:text-xl">অ্যাট্রিবিউট ম্যানেজমেন্ট</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          পণ্যের বৈশিষ্ট্য ও ভ্যারিয়েন্ট অপশন — যেমন Weight: 500gm / 1kg / 2kg। এখানকার ভ্যালু দিয়েই
          পণ্য ফর্মে ভ্যারিয়েন্ট ম্যাট্রিক্স জেনারেট হয়।
        </p>
      </div>
      <AttributeManager initialAttributes={result.attributes} canWrite={Boolean(result.canWrite)} />
    </div>
  );
}
