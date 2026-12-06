import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  PackageCheck,
  ShoppingCart,
  Users,
  Wallet,
} from "lucide-react";

import { getDashboardData } from "@/lib/admin/queries";
import { requireStaff, hasPermission } from "@/lib/auth/rbac";
import { ORDER_SOURCE_LABELS, ORDER_STATUS_LABELS } from "@/lib/constants";
import { formatBDT, formatDate, formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatCard } from "@/components/admin/dashboard/stat-card";
import { RevenueChart } from "@/components/admin/dashboard/revenue-chart";
import { OrderSourceChart } from "@/components/admin/dashboard/order-source-chart";

export const metadata: Metadata = { title: "ড্যাশবোর্ড" };
export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const staff = await requireStaff("/admin");
  const data = await getDashboardData();
  const { kpis } = data;
  const canManageInventory = hasPermission(staff, "inventory.manage");

  if (!data.configured) {
    return (
      <div className="mx-auto max-w-2xl py-16 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-gold-500" />
        <h2 className="mt-4 text-xl font-bold">ডেটাবেজ কনফিগার করা হয়নি</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          <code className="rounded bg-muted px-1.5 py-0.5">.env.local</code> ফাইলে
          <code className="mx-1 rounded bg-muted px-1.5 py-0.5">DATABASE_URL</code> সেট করে
          <code className="mx-1 rounded bg-muted px-1.5 py-0.5">npm run db:push && npm run db:seed</code>{" "}
          চালান — তারপর লাইভ KPI ও চার্ট এখানে দেখা যাবে।
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold sm:text-2xl">
            আজকের <span className="text-gradient-forest">ব্যবসার চিত্র</span>
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            রেভিনিউ, অর্ডার ও স্টক — সব লাইভ ডেটা {formatDate(new Date())}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/products/new">
              <PackageCheck className="h-4 w-4" />
              নতুন পণ্য
            </Link>
          </Button>
          {canManageInventory && (
            <Button variant="outline" size="sm" asChild>
              <Link href="/admin/inventory">ইনভেন্টরি</Link>
            </Button>
          )}
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Revenue"
          titleBn="মোট রেভিনিউ (বাতিল বাদে)"
          value={formatBDT(kpis.revenueTotal)}
          sub={`আজ ${formatBDT(kpis.revenueToday)} · ৩০ দিনে ${formatBDT(kpis.revenueLast30)}`}
          icon={Wallet}
          tone="forest"
        />
        <StatCard
          title="Orders"
          titleBn="মোট অর্ডার"
          value={String(kpis.ordersTotal)}
          sub={`আজ ${kpis.ordersToday}টি · অপেক্ষমাণ ${kpis.ordersPending}টি`}
          icon={ShoppingCart}
          tone="gold"
        />
        <StatCard
          title="Customers"
          titleBn="মোট কাস্টমার"
          value={String(kpis.customersTotal)}
          sub={`এই মাসে নতুন ${kpis.customersNewMonth} জন`}
          icon={Users}
          tone="terracotta"
        />
        <StatCard
          title="Low Stock"
          titleBn="লো-স্টক সতর্কতা"
          value={String(kpis.lowStockCount)}
          sub={kpis.lowStockCount > 0 ? "রিস্টক করার সময় হয়েছে" : "সব পণ্য নিরাপদ লেভেলে"}
          icon={AlertTriangle}
          tone={kpis.lowStockCount > 0 ? "terracotta" : "blue"}
          href="/admin/inventory?filter=low"
        />
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="border-cream-200 lg:col-span-3">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">গত ১৪ দিনের রেভিনিউ ও অর্ডার</CardTitle>
            <CardDescription>দৈনিক বুকিং (এশিয়া/ঢাকা টাইমজোন) — বার: অর্ডার সংখ্যা, লাইন: রেভিনিউ</CardDescription>
          </CardHeader>
          <CardContent>
            <RevenueChart data={data.dailySeries} />
          </CardContent>
        </Card>

        <Card className="border-cream-200 lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">অর্ডার সোর্স (গত ৩০ দিন)</CardTitle>
            <CardDescription>
              কোন চ্যানেল থেকে অর্ডার আসছে · COD শেয়ার {kpis.codShare}%
            </CardDescription>
          </CardHeader>
          <CardContent>
            <OrderSourceChart data={data.sourceSeries} />
          </CardContent>
        </Card>
      </div>

      {/* Low stock + recent orders */}
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="border-cream-200 lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle className="text-base">লো-স্টক পণ্যসমূহ</CardTitle>
              <CardDescription>স্টক সীমা পার হয়ে ফেলেছে — দ্রুত রিস্টক করুন</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild className="text-forest-700">
              <Link href="/admin/inventory?filter=low">
                সব দেখুন
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.lowStock.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                দারুণ! কোনো পণ্য লো-স্টক অবস্থায় নেই।
              </p>
            ) : (
              <ul className="divide-y divide-cream-100">
                {data.lowStock.map((item) => (
                  <li key={item.variantId ?? item.productId} className="flex items-center gap-3 py-2.5">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        item.stockQty === 0 ? "bg-terracotta-100 text-terracotta-700" : "bg-gold-100 text-gold-700"
                      }`}
                    >
                      <AlertTriangle className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">
                        {item.nameBn}
                        {item.variantTitle && (
                          <span className="ml-1.5 text-xs text-muted-foreground">({item.variantTitle})</span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        SKU {item.sku} · সীমা {item.threshold}
                      </p>
                    </div>
                    <Badge variant={item.stockQty === 0 ? "destructive" : "warning"} className="shrink-0">
                      {item.stockQty === 0 ? "স্টক শেষ" : `${item.stockQty} বাকি`}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="border-cream-200 lg:col-span-3">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle className="text-base">সাম্প্রতিক অর্ডার</CardTitle>
              <CardDescription>সর্বশেষ ৮টি অর্ডার — সব চ্যানেল মিলিয়ে</CardDescription>
            </div>
            <Button variant="outline" size="sm" disabled title="Phase 3 এ আসছে">
              <ClipboardList className="h-3.5 w-3.5" />
              অর্ডার ম্যানেজার
            </Button>
          </CardHeader>
          <CardContent>
            {data.recentOrders.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                এখনো কোনো অর্ডার আসেনি। প্রথম অর্ডারের অপেক্ষায়!
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>অর্ডার</TableHead>
                    <TableHead className="hidden sm:table-cell">কাস্টমার</TableHead>
                    <TableHead>মোট</TableHead>
                    <TableHead className="hidden md:table-cell">সোর্স</TableHead>
                    <TableHead>স্ট্যাটাস</TableHead>
                    <TableHead className="hidden lg:table-cell">সময়</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.recentOrders.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell className="font-mono text-[13px] font-semibold">{order.orderNumber}</TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <p className="text-[13px] font-medium">{order.customerName}</p>
                        <p className="text-xs text-muted-foreground" dir="ltr">
                          {order.customerPhone}
                        </p>
                      </TableCell>
                      <TableCell className="font-semibold">{formatBDT(order.total)}</TableCell>
                      <TableCell className="hidden md:table-cell">
                        <Badge variant="outline" className="font-normal">
                          {ORDER_SOURCE_LABELS[order.source].bn}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            order.status === "DELIVERED"
                              ? "success"
                              : order.status === "CANCELLED" || order.status === "RETURNED"
                                ? "danger"
                                : order.status === "PENDING"
                                  ? "warning"
                                  : "secondary"
                          }
                          className="font-normal"
                        >
                          {ORDER_STATUS_LABELS[order.status].bn}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden text-xs text-muted-foreground lg:table-cell">
                        {formatDateTime(order.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
