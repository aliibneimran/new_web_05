import type { Metadata } from "next";
import {
  BarChart3,
  Boxes,
  ClipboardList,
  LayoutDashboard,
  Megaphone,
  Package,
  Settings,
  Truck,
  Users,
  ShieldCheck,
} from "lucide-react";
import { requireStaff } from "@/lib/auth/rbac";
import { signOut } from "@/lib/auth/actions";
import { Logo } from "@/components/shared/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RBAC_PERMISSIONS } from "@/lib/constants";

export const metadata: Metadata = {
  title: "অ্যাডমিন ড্যাশবোর্ড",
  robots: { index: false, follow: false },
};

const UPCOMING_MODULES = [
  { icon: LayoutDashboard, key: "dashboard", label: "ড্যাশবোর্ড", phase: "Phase 4" },
  { icon: Package, key: "products", label: "পণ্য ও ক্যাটাগরি", phase: "Phase 4" },
  { icon: Boxes, key: "inventory", label: "ইনভেন্টরি", phase: "Phase 4" },
  { icon: ClipboardList, key: "orders", label: "অর্ডার ম্যানেজমেন্ট", phase: "Phase 4" },
  { icon: Megaphone, key: "marketing", label: "মার্কেটিং ইঞ্জিন", phase: "Phase 5" },
  { icon: Truck, key: "couriers", label: "কুরিয়ার ম্যানেজমেন্ট", phase: "Phase 5" },
  { icon: BarChart3, key: "reports", label: "রিপোর্ট ও অ্যানালিটিক্স", phase: "Phase 5" },
  { icon: Settings, key: "settings", label: "সেটিংস ও পিক্সেল", phase: "Phase 5" },
  { icon: Users, key: "users", label: "ইউজার ম্যানেজমেন্ট", phase: "Phase 5" },
];

export default async function AdminHomePage() {
  const staff = await requireStaff("/admin");

  // The permission catalogue order is used to display exactly what this role can access
  const permissionLabels = new Map<string, string>(
    RBAC_PERMISSIONS.map((p) => [p.key as string, p.nameBn as string])
  );
  const myPermissions = staff.permissions
    .map((p) => ({ key: p.key, label: permissionLabels.get(p.key) ?? p.key }))
    .sort((a, b) => a.key.localeCompare(b.key));

  return (
    <div className="flex min-h-screen flex-col bg-cream-50">
      {/* Topbar */}
      <header className="bg-forest-deep">
        <div className="container flex h-16 items-center justify-between">
          <Logo variant="light" />
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-cream-50">{staff.name}</p>
              <p className="text-xs text-cream-300">{staff.role.nameBn ?? staff.role.name}</p>
            </div>
            <form action={signOut}>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                className="border-forest-500/50 bg-transparent text-cream-100 hover:bg-forest-700 hover:text-cream-50"
              >
                লগআউট
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="container py-10">
        <div className="mb-8">
          <h1 className="text-2xl font-bold sm:text-3xl">
            অ্যাডমিন প্যানেল — <span className="text-gradient-forest">অথেনটিকেশন সফল</span>
          </h1>
          <p className="mt-2 text-sm text-muted-foreground sm:text-base">
            Phase 1 ফাউন্ডেশন সম্পন্ন: RBAC সেশন, পারমিশন গার্ড ও অডিট লগিং সক্রিয়। পূর্ণাঙ্গ ড্যাশবোর্ড
            মডিউলগুলো পরবর্তী ফেজে বিল্ড হবে।
          </p>
        </div>

        {/* Session verification card */}
        <Card className="mb-8 border-forest-200">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <ShieldCheck className="h-5 w-5 text-forest-600" />
              RBAC সেশন যাচাই
            </CardTitle>
            <CardDescription>
              আপনার সেশন সফলভাবে Supabase Auth ও ডেটাবেজ স্টাফ রেকর্ডের সাথে যাচাই হয়েছে।
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-muted/60 p-3">
                <p className="text-xs text-muted-foreground">স্টাফ নাম</p>
                <p className="mt-1 font-semibold">{staff.name}</p>
              </div>
              <div className="rounded-lg bg-muted/60 p-3">
                <p className="text-xs text-muted-foreground">ইমেইল</p>
                <p className="mt-1 font-semibold" dir="ltr">{staff.email}</p>
              </div>
              <div className="rounded-lg bg-muted/60 p-3">
                <p className="text-xs text-muted-foreground">ভূমিকা (Role)</p>
                <p className="mt-1 font-semibold">
                  {staff.role.nameBn ?? staff.role.name}{" "}
                  <span className="text-xs font-normal text-muted-foreground">({staff.role.name})</span>
                </p>
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">গ্র্যানুলার পারমিশন ({myPermissions.length})</p>
              <div className="flex flex-wrap gap-1.5">
                {myPermissions.map((p) => (
                  <Badge key={p.key} variant="success" className="font-normal">
                    {p.label} <span className="text-[10px] opacity-70">· {p.key}</span>
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Upcoming modules */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">আসন্ন মডিউলসমূহ</CardTitle>
            <CardDescription>প্রতিটি মডিউল আপনার রোল পারমিশন অনুযায়ী লক/আনলক হবে</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {UPCOMING_MODULES.map((m) => (
                <div
                  key={m.key}
                  className="flex items-center gap-3 rounded-lg border border-dashed border-cream-300 bg-cream-50/70 p-3"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest-100 text-forest-700">
                    <m.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{m.label}</p>
                    <p className="text-xs text-muted-foreground">{m.phase} এ আসছে</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
