import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";

import { requireStaff, hasPermission } from "@/lib/auth/rbac";
import { getSettingsPageData, getTrackingEventLogs } from "@/lib/admin/queries/settings";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { SettingsManager } from "@/components/admin/settings/settings-manager";

export const metadata: Metadata = { title: "স্টোর সেটিংস" };
export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const staff = await requireStaff("/admin/settings");
  const canManage = hasPermission(staff, "settings.manage");
  const [data, trackingLogs] = await Promise.all([getSettingsPageData(), getTrackingEventLogs()]);

  if (!data.configured) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>ডেটাবেজ কনফিগার করা হয়নি</AlertTitle>
        <AlertDescription>
          সেটিংসের জন্য DATABASE_URL সেট করে <code>npm run db:seed</code> চালান।
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      {!canManage && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle className="text-sm">শুধু দেখার অনুমতি</AlertTitle>
          <AlertDescription className="text-xs">
            সেটিংস পরিবর্তনে <code>settings.manage</code> পারমিশন প্রয়োজন।
          </AlertDescription>
        </Alert>
      )}

      <SettingsManager data={data} trackingLogs={trackingLogs} canManage={canManage} />
    </div>
  );
}
