import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";

import { requireStaff, hasPermission } from "@/lib/auth/rbac";
import { getUsersPageData } from "@/lib/admin/queries/users";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { UsersPageClient } from "@/components/admin/users/users-manager";

export const metadata: Metadata = { title: "স্টাফ, রোল ও অ্যাক্টিভিটি" };
export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const staff = await requireStaff("/admin/users");
  const canManage = hasPermission(staff, "users.manage");
  const data = await getUsersPageData();

  if (!data.configured) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>ডেটাবেজ কনফিগার করা হয়নি</AlertTitle>
        <AlertDescription>
          ইউজার ব্যবস্থাপনার জন্য DATABASE_URL সেট করে <code>npm run db:seed</code> চালান।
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
            স্টাফ ও রোল পরিবর্তনে <code>users.manage</code> পারমিশন প্রয়োজন।
          </AlertDescription>
        </Alert>
      )}

      <UsersPageClient data={data} canManage={canManage} />
    </div>
  );
}
