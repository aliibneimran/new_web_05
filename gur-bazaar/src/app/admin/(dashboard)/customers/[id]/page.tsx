import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowLeftRight,
  CalendarClock,
  Gift,
  MapPin,
  Network,
  PackageSearch,
  Phone,
  ShoppingBag,
  Wallet,
} from "lucide-react";

import { requireStaff, hasPermission } from "@/lib/auth/rbac";
import { getCustomerDetail } from "@/lib/admin/queries/customers";
import { CUSTOMER_TAG_LABELS, type CustomerTagOption } from "@/lib/validations/customers";
import { ORDER_SOURCE_LABELS, ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/constants";
import { formatBDT, formatBDPhone, formatDateTime } from "@/lib/format";
import type { OrderSource, OrderStatus, PaymentStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CustomerManagePanel } from "@/components/admin/customers/customer-manage-panel";

export const metadata: Metadata = { title: "কাস্টমার প্রোফাইল" };
export const dynamic = "force-dynamic";

const RISK_BADGES: Record<string, { label: string; tone: "success" | "warning" | "danger" }> = {
  LOW: { label: "নিরাপদ", tone: "success" },
  MEDIUM: { label: "সতর্কতা", tone: "warning" },
  HIGH: { label: "ঝুঁকি", tone: "danger" },
};

const REFERRAL_STATUS: Record<string, { bn: string; tone: "warning" | "success" | "danger" }> = {
  PENDING: { bn: "অপেক্ষমাণ", tone: "warning" },
  CREDITED: { bn: "ক্রেডিট হয়েছে", tone: "success" },
  CANCELLED: { bn: "বাতিল", tone: "danger" },
};

export default async function AdminCustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff("/admin/customers");
  const canManage = hasPermission(staff, "customers.manage");
  const { id } = await params;
  const data = await getCustomerDetail(id);

  if (!data.configured || !data.customer) notFound();
  const c = data.customer;
  const risk = RISK_BADGES[c.riskLevel];
  const netSuccessRatio = c.totalOrders > 0 ? Math.round((c.successfulOrders / c.totalOrders) * 100) : 100;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Button variant="ghost" size="sm" asChild className="-ml-2 mb-1 text-muted-foreground">
            <Link href="/admin/customers">
              <ArrowLeft className="h-4 w-4" />
              সব কাস্টমার
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold">{c.name}</h2>
            {c.isBlocked && <Badge variant="secondary">ব্লকড</Badge>}
            {c.tags.map((t) => (
              <Badge key={t} variant={CUSTOMER_TAG_LABELS[t as CustomerTagOption]?.tone ?? "secondary"} className="font-normal">
                {CUSTOMER_TAG_LABELS[t as CustomerTagOption]?.bn ?? t}
              </Badge>
            ))}
            <Badge variant={risk.tone} className="font-normal">
              {risk.label}
            </Badge>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1" dir="ltr">
              <Phone className="h-3.5 w-3.5" /> {formatBDPhone(c.phone)}
            </span>
            {c.zone && (
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {c.zone}
              </span>
            )}
            <span className="flex items-center gap-1">
              <CalendarClock className="h-3.5 w-3.5" /> জয়েন: {formatDateTime(c.createdAt)}
            </span>
          </p>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: "মোট অর্ডার", value: String(c.totalOrders), icon: ShoppingBag },
          { label: "LTV", value: formatBDT(c.totalSpent), icon: Wallet },
          { label: "সফল ডেলিভারি", value: `${c.successfulOrders} (${netSuccessRatio}%)`, icon: ArrowLeftRight },
          { label: "বাতিল/ফেরত", value: String(c.cancelledOrders), icon: PackageSearch },
          {
            label: "রিওয়ার্ড ব্যালেন্স",
            value: formatBDT(c.rewardBalance),
            icon: Gift,
            highlight: c.rewardBalance > 0,
          },
        ].map((kpi) => (
          <Card key={kpi.label} className={kpi.highlight ? "border-gold-200 bg-gold-50/50" : "border-cream-200"}>
            <CardContent className="p-3">
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <kpi.icon className="h-3.5 w-3.5" />
                {kpi.label}
              </p>
              <p className="mt-1 text-base font-bold">{kpi.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        {/* Left: orders + referral tree */}
        <div className="space-y-4">
          {/* Order history */}
          <Card className="border-cream-200">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold">অর্ডার হিস্ট্রি ({c.orders.length})</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {c.orders.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">কোনো অর্ডার নেই।</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>অর্ডার</TableHead>
                      <TableHead>সোর্স</TableHead>
                      <TableHead>স্ট্যাটাস</TableHead>
                      <TableHead>পেমেন্ট</TableHead>
                      <TableHead className="text-right">মোট</TableHead>
                      <TableHead className="hidden sm:table-cell">তারিখ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {c.orders.map((o) => (
                      <TableRow key={o.id}>
                        <TableCell>
                          <Link
                            href={`/admin/orders/${o.id}`}
                            className="font-mono text-[13px] font-bold text-forest-700 hover:underline"
                          >
                            {o.orderNumber}
                          </Link>
                          <p className="text-[10px] text-muted-foreground">{o.itemCount} আইটেম</p>
                        </TableCell>
                        <TableCell className="text-xs">
                          {ORDER_SOURCE_LABELS[o.source as OrderSource]?.bn ?? o.source}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              o.status === "DELIVERED"
                                ? "success"
                                : o.status === "CANCELLED"
                                  ? "destructive"
                                  : o.status === "RETURNED"
                                    ? "danger"
                                    : o.status === "PENDING"
                                      ? "warning"
                                      : "secondary"
                            }
                            className="font-normal"
                          >
                            {ORDER_STATUS_LABELS[o.status as OrderStatus]?.bn ?? o.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          {PAYMENT_STATUS_LABELS[o.paymentStatus as PaymentStatus]?.bn ?? o.paymentStatus}
                        </TableCell>
                        <TableCell className="text-right font-semibold">{formatBDT(o.total)}</TableCell>
                        <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                          {formatDateTime(o.createdAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Referral tree */}
          <Card className="border-cream-200">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
                <Network className="h-4 w-4 text-forest-600" />
                রেফারেল ট্রি
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-cream-200 p-2.5">
                  <p className="text-[11px] text-muted-foreground">রেফারেল কোড (এই গ্রাহকের)</p>
                  <p className="font-mono font-bold text-forest-700">{c.referralCode ?? "— (প্রথম অর্ডারে তৈরি হবে)"}</p>
                </div>
                <div className="rounded-lg border border-cream-200 p-2.5">
                  <p className="text-[11px] text-muted-foreground">কে রেফার করেছে</p>
                  {c.referredBy ? (
                    <Link href={`/admin/customers/${c.referredBy.id}`} className="font-semibold text-forest-700 hover:underline">
                      {c.referredBy.name} ({formatBDPhone(c.referredBy.phone)})
                    </Link>
                  ) : (
                    <p className="text-muted-foreground">—</p>
                  )}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold">
                  রেফার করা গ্রাহক ({c.referredCustomers.length})
                </p>
                {c.referredCustomers.length === 0 ? (
                  <p className="text-xs text-muted-foreground">এখনো কেউ এই কোড ব্যবহার করেননি।</p>
                ) : (
                  <ul className="space-y-1">
                    {c.referredCustomers.map((r) => (
                      <li key={r.id} className="flex items-center justify-between rounded-lg border border-cream-200 px-2.5 py-1.5 text-xs">
                        <Link href={`/admin/customers/${r.id}`} className="font-medium text-forest-700 hover:underline">
                          {r.name} · {formatBDPhone(r.phone)}
                        </Link>
                        <span className="text-muted-foreground">
                          {r.totalOrders} অর্ডার · {formatBDT(r.totalSpent)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold">রেফারেল আর্নিং লগ</p>
                {c.referralEarnings.length === 0 ? (
                  <p className="text-xs text-muted-foreground">কোনো রেফারেল আর্নিং নেই।</p>
                ) : (
                  <ul className="space-y-1">
                    {c.referralEarnings.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-cream-200 px-2.5 py-1.5 text-xs">
                        <span>
                          {r.orderNumber ? (
                            <span className="font-mono font-semibold">{r.orderNumber}</span>
                          ) : (
                            <span className="text-muted-foreground">অর্ডার মুছে গেছে</span>
                          )}
                          <span className="ml-2 text-muted-foreground">রেফারি: {formatBDPhone(r.refereePhone)}</span>
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Badge variant={REFERRAL_STATUS[r.status]?.tone ?? "secondary"} className="font-normal">
                            {REFERRAL_STATUS[r.status]?.bn ?? r.status}
                          </Badge>
                          <span className="font-semibold text-forest-700">
                            {r.status === "CREDITED" ? formatBDT(r.rewardAmount) : `প্রত্যাশিত ${formatBDT(r.rewardValue)}`}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: CRM manage panel */}
        <div>
          <CustomerManagePanel
            customer={{
              id: c.id,
              name: c.name,
              email: c.email,
              address: c.address,
              tags: c.tags,
              notes: c.notes,
              isBlocked: c.isBlocked,
              rewardBalance: c.rewardBalance,
            }}
            canManage={canManage}
          />
        </div>
      </div>
    </div>
  );
}
