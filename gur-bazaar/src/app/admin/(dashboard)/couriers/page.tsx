import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ExternalLink } from "lucide-react";

import { requireStaff, hasPermission } from "@/lib/auth/rbac";
import { getCourierPageData, getPendingConsignmentOrders, getRecentConsignments } from "@/lib/admin/queries/couriers";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  BulkPushPanel,
  CourierConfigCards,
  CourierWebhookCard,
  DeliveryZoneManager,
  RecentConsignments,
} from "@/components/admin/couriers/courier-manager";

export const metadata: Metadata = { title: "কুরিয়ার ব্যবস্থাপনা" };
export const dynamic = "force-dynamic";

export default async function AdminCouriersPage() {
  const staff = await requireStaff("/admin/couriers");
  const canManage = hasPermission(staff, "couriers.manage");

  const [pageData, pending, recent] = await Promise.all([
    getCourierPageData(),
    getPendingConsignmentOrders(),
    getRecentConsignments(),
  ]);

  if (!pageData.configured) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>ডেটাবেজ কনফিগার করা হয়নি</AlertTitle>
        <AlertDescription>
          কুরিয়ার কনফিগের জন্য DATABASE_URL সেট করে <code>npm run db:seed</code> চালান।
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
            কুরিয়ার কনফিগ পরিবর্তনে <code>couriers.manage</code> পারমিশন প্রয়োজন।
          </AlertDescription>
        </Alert>
      )}

      <CourierConfigCards couriers={pageData.couriers} canManage={canManage} />

      <CourierWebhookCard webhookUrl={pageData.webhookUrl} secretSet={pageData.webhookSecretSet} />

      <BulkPushPanel orders={pending.rows} canManage={canManage} />

      <DeliveryZoneManager zones={pageData.zones} canManage={canManage} />

      <RecentConsignments
        rows={recent.rows.map((r) => ({
          id: r.id,
          orderNumber: r.orderNumber,
          customerName: r.customerName,
          courierTrackingCode: r.courierTrackingCode,
          courierStatus: r.courierStatus,
          courierSyncedAt: r.courierSyncedAt,
          status: r.status,
          provider: r.courierConfig?.provider ?? null,
          providerName: r.courierConfig?.name ?? null,
        }))}
      />

      <p className="text-[11px] text-muted-foreground">
        কুরিয়ার API ডকুমেন্টেশন:{" "}
        <Link href="https://portal.steadfast.com.bd" target="_blank" rel="noopener" className="inline-flex items-center gap-0.5 text-forest-700 hover:underline">
          Steadfast <ExternalLink className="h-3 w-3" />
        </Link>{" "}
        ·{" "}
        <Link href="https://merchant.pathao.com" target="_blank" rel="noopener" className="inline-flex items-center gap-0.5 text-forest-700 hover:underline">
          Pathao <ExternalLink className="h-3 w-3" />
        </Link>{" "}
        ·{" "}
        <Link href="https://app.redx.com.bd" target="_blank" rel="noopener" className="inline-flex items-center gap-0.5 text-forest-700 hover:underline">
          RedX <ExternalLink className="h-3 w-3" />
        </Link>
      </p>
    </div>
  );
}
