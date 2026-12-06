import type { Metadata } from "next";
import { AlertTriangle, Info } from "lucide-react";

import { requireStaff, hasPermission } from "@/lib/auth/rbac";
import { getPaymentsPageData } from "@/lib/admin/queries/payments";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { PaymentMethodCards } from "@/components/admin/payments/payment-manager";

export const metadata: Metadata = { title: "পেমেন্ট মেথড" };
export const dynamic = "force-dynamic";

export default async function AdminPaymentsPage() {
  const staff = await requireStaff("/admin/payments");
  const canManage = hasPermission(staff, "payments.manage");
  const data = await getPaymentsPageData();

  if (!data.configured) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>ডেটাবেজ কনফিগার করা হয়নি</AlertTitle>
        <AlertDescription>
          পেমেন্ট কনফিগের জন্য DATABASE_URL সেট করে <code>npm run db:seed</code> চালান।
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-5">
      {!canManage && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle className="text-sm">শুধু দেখার অনুমতি</AlertTitle>
          <AlertDescription className="text-xs">
            পরিবর্তনের জন্য <code>payments.manage</code> পারমিশন প্রয়োজন।
          </AlertDescription>
        </Alert>
      )}

      <Alert className="border-forest-200 bg-forest-50/60">
        <Info className="h-4 w-4 text-forest-600" />
        <AlertTitle className="text-sm">অর্ডার ফ্লো</AlertTitle>
        <AlertDescription className="text-xs leading-relaxed">
          সক্রিয় মেথডগুলো ইনস্ট্যান্ট চেকআউট ও Quick Checkout এ দেখা যাবে। SSLCommerz চালু থাকলে
          /my-orders থেকে অপরিশোধিত SSLCommerz অর্ডারের <b>Pay Now</b> বাটনে গেটওয়ে খুলবে
          (<code>/api/payments/sslcommerz/init</code> → callback এ ভ্যালিডেশন → PAID)।
        </AlertDescription>
      </Alert>

      <PaymentMethodCards methods={data.methods} canManage={canManage} />
    </div>
  );
}
