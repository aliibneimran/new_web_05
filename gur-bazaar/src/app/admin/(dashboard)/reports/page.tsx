import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";

import { requireStaff, hasPermission } from "@/lib/auth/rbac";
import { defaultReportRange, getReportsData } from "@/lib/admin/queries/reports";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ReportsClient } from "@/components/admin/reports/reports-client";

export const metadata: Metadata = { title: "রিপোর্ট ও অ্যানালিটিক্স" };
export const dynamic = "force-dynamic";

function parseDate(value: string | undefined, fallback: Date): Date {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback;
  const d = new Date(`${value}T00:00:00+06:00`);
  return Number.isNaN(d.getTime()) ? fallback : d;
}

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const staff = await requireStaff("/admin/reports");
  const canView = hasPermission(staff, "reports.view");

  const { from: fromParam, to: toParam } = await searchParams;
  const defaults = defaultReportRange();
  const range = {
    from: parseDate(fromParam, defaults.from),
    to: parseDate(toParam, defaults.to),
  };
  // include the whole end day
  range.to.setHours(23, 59, 59, 999);

  const data = await getReportsData(range);

  if (!data.configured) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>ডেটাবেজ কনফিগার করা হয়নি</AlertTitle>
        <AlertDescription>
          রিপোর্টের জন্য DATABASE_URL সেট করে <code>npm run db:seed</code> চালান।
        </AlertDescription>
      </Alert>
    );
  }

  if (!canView) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle className="text-sm">অনুমতি নেই</AlertTitle>
        <AlertDescription className="text-xs">
          রিপোর্ট দেখতে <code>reports.view</code> পারমিশন প্রয়োজন।
        </AlertDescription>
      </Alert>
    );
  }

  return <ReportsClient data={data} />;
}
