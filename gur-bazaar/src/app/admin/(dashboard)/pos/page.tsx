import type { Metadata } from "next";
import { AlertTriangle, Store } from "lucide-react";

import { requireStaff } from "@/lib/auth/rbac";
import { getPosBootstrapData } from "@/lib/admin/queries/pos";
import { PosTerminal } from "@/components/admin/pos/pos-terminal";

export const metadata: Metadata = { title: "POS / ম্যানুয়াল অর্ডার" };
export const dynamic = "force-dynamic";

export default async function AdminPosPage() {
  await requireStaff("/admin/pos");
  const data = await getPosBootstrapData();

  if (!data.configured) {
    return (
      <div className="mx-auto max-w-2xl py-16 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-gold-500" />
        <h2 className="mt-4 text-xl font-bold">ডেটাবেজ কনফিগার করা হয়নি</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          <code className="rounded bg-muted px-1.5 py-0.5">.env.local</code> ফাইলে
          <code className="mx-1 rounded bg-muted px-1.5 py-0.5">DATABASE_URL</code> সেট করে
          <code className="mx-1 rounded bg-muted px-1.5 py-0.5">npm run db:push && npm run db:seed</code>{" "}
          চালান — POS টার্মিনাল তখন পণ্য গ্রিড ও চেকআউট লোড করবে।
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl">
            <Store className="h-5 w-5 text-forest-600" />
            POS / ম্যানুয়াল অর্ডার এন্ট্রি
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            দোকান কাউন্টার, ফোন কল, মেসেঞ্জার ও হোয়াটসঅ্যাপ অর্ডার — দ্রুত এন্ট্রি, রিওয়ার্ড রিডিম ও সাথে সাথে রিসিট।
          </p>
        </div>
      </div>

      <PosTerminal products={data.products} zones={data.zones} paymentMethods={data.paymentMethods} />
    </div>
  );
}
