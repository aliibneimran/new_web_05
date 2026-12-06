import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/rbac";
import { AdminShell } from "@/components/admin/admin-shell";

/**
 * Admin area shell layout — wraps every /admin/** page EXCEPT /admin/login
 * (which lives outside the `(dashboard)` route group).
 *
 * • `requireStaff` redirects to /admin/login without an active staff session.
 * • Nav items inside the shell are filtered by the staff member's permissions.
 */
export const metadata: Metadata = {
  title: { default: "অ্যাডমিন প্যানেল", template: "%s | অ্যাডমিন প্যানেল" },
  robots: { index: false, follow: false },
};

export default async function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff("/admin");

  return (
    <AdminShell
      staffName={staff.name}
      staffRole={staff.role.name}
      staffRoleBn={staff.role.nameBn}
      permissions={staff.permissions.map((p) => p.key)}
    >
      {children}
    </AdminShell>
  );
}
