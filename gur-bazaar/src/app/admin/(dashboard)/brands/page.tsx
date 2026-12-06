import type { Metadata } from "next";
import { getBrandsForManager } from "@/lib/admin/actions/brands";
import { BrandManager } from "@/components/admin/brand-manager";

export const metadata: Metadata = { title: "ব্র্যান্ড ম্যানেজমেন্ট" };
export const dynamic = "force-dynamic";

export default async function AdminBrandsPage() {
  const result = await getBrandsForManager();

  if (!result.ok || !result.brands) {
    return (
      <div className="rounded-xl border border-terracotta-200 bg-terracotta-50 p-6 text-sm text-terracotta-800">
        {result.error ?? "ডেটা লোড করা যায়নি।"}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold sm:text-xl">ব্র্যান্ড ম্যানেজমেন্ট</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          সরবরাহকারী/প্রস্তুতকারক ব্র্যান্ডের তালিকা — লোগো, বিবরণ ও ওয়েবসাইট লিংকসহ।
        </p>
      </div>
      <BrandManager initialBrands={result.brands} canWrite={Boolean(result.canWrite)} />
    </div>
  );
}
