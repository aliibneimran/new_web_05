import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, PackageSearch, Plus } from "lucide-react";

import { requireStaff, hasPermission } from "@/lib/auth/rbac";
import { getOrdersPage } from "@/lib/admin/queries/orders";
import {
  ORDER_SOURCE_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_CODE_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/constants";
import { ORDER_STATUSES } from "@/lib/validations/orders";
import { formatBDT, formatBDPhone, formatDateTime } from "@/lib/format";
import type { OrderSource, OrderStatus, PaymentCode, PaymentStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "অর্ডার ম্যানেজমেন্ট" };
export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{
    status?: string;
    source?: string;
    search?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
}

export default async function AdminOrdersPage({ searchParams }: PageProps) {
  const staff = await requireStaff("/admin/orders");
  const canManage = hasPermission(staff, "orders.manage");
  const canPos = hasPermission(staff, "pos.access");
  const params = await searchParams;

  const data = await getOrdersPage({
    status: params.status,
    source: params.source,
    search: params.search,
    from: params.from,
    to: params.to,
    page: Math.max(1, Number(params.page ?? 1) || 1),
  });

  const activeStatus = params.status ?? "ALL";
  const totalAll = Object.values(data.statusCounts).reduce((s, n) => s + n, 0);

  const buildUrl = (overrides: Record<string, string | undefined>) => {
    const merged: Record<string, string> = {
      status: activeStatus === "ALL" ? "ALL" : activeStatus,
      ...(params.source ? { source: params.source } : {}),
      ...(params.search ? { search: params.search } : {}),
      ...(params.from ? { from: params.from } : {}),
      ...(params.to ? { to: params.to } : {}),
    };
    for (const [k, v] of Object.entries(overrides)) {
      if (v === undefined) delete merged[k];
      else merged[k] = v;
    }
    const qs = new URLSearchParams(merged).toString();
    return `/admin/orders${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold sm:text-xl">অর্ডার ম্যানেজমেন্ট</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            ওয়েবসাইট, POS ও ম্যানুয়াল অর্ডার — স্ট্যাটাস ওয়ার্কফ্লো, ইনভয়েস ও থার্মাল রিসিট।
          </p>
        </div>
        {canPos && (
          <Button size="sm" asChild>
            <Link href="/admin/pos">
              <Plus className="h-4 w-4" />
              POS / ম্যানুয়াল অর্ডার
            </Link>
          </Button>
        )}
      </div>

      {!data.configured && (
        <div className="rounded-xl border border-gold-200 bg-gold-50 p-6 text-sm text-gold-900">
          ডেটাবেজ কনফিগার করা হয়নি — <code className="mx-1 rounded bg-gold-100 px-1.5 py-0.5">.env.local</code> এ
          <code className="mx-1 rounded bg-gold-100 px-1.5 py-0.5">DATABASE_URL</code> সেট করে seed চালান।
        </div>
      )}

      {/* Status tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { key: "ALL", label: `সব (${totalAll})` },
          ...ORDER_STATUSES.map((s) => ({
            key: s,
            label: `${ORDER_STATUS_LABELS[s].bn} (${data.statusCounts[s] ?? 0})`,
          })),
        ].map((tab) => (
          <Link
            key={tab.key}
            href={buildUrl({ status: tab.key === "ALL" ? undefined : tab.key, page: undefined })}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeStatus === tab.key
                ? "border-forest-600 bg-forest-600 text-white"
                : "border-cream-300 bg-card hover:border-forest-400"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {/* Filters */}
      <form
        action="/admin/orders"
        method="get"
        className="flex flex-wrap items-center gap-2.5 rounded-xl border border-cream-200 bg-card p-3"
      >
        <input type="hidden" name="status" value={activeStatus === "ALL" ? "" : activeStatus} />
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          <Input
            name="search"
            defaultValue={params.search ?? ""}
            placeholder="অর্ডার নং / ফোন / নাম খুঁজুন..."
            className="pr-3"
          />
        </div>
        <Select name="source" defaultValue={params.source ?? "ALL"}>
          <SelectTrigger className="w-[190px]">
            <SelectValue placeholder="অর্ডার সোর্স" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">সব সোর্স</SelectItem>
            {(Object.keys(ORDER_SOURCE_LABELS) as OrderSource[]).map((s) => (
              <SelectItem key={s} value={s}>
                {ORDER_SOURCE_LABELS[s].bn}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="whitespace-nowrap">তারিখ:</span>
          <Input
            type="date"
            name="from"
            defaultValue={params.from ?? ""}
            className="w-[150px]"
            aria-label="শুরুর তারিখ"
          />
          <span>—</span>
          <Input
            type="date"
            name="to"
            defaultValue={params.to ?? ""}
            className="w-[150px]"
            aria-label="শেষ তারিখ"
          />
        </div>
        <Button type="submit" variant="outline" size="sm">
          ফিল্টার
        </Button>
        {(params.search || params.source || params.from || params.to) && (
          <Button type="button" variant="ghost" size="sm" asChild>
            <Link href="/admin/orders">রিসেট</Link>
          </Button>
        )}
      </form>

      {/* Table */}
      {data.configured && (
        <Card className="border-cream-200">
          <CardContent className="p-0">
            {data.rows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-14">
                <PackageSearch className="h-10 w-10 text-cream-300" />
                <p className="text-sm text-muted-foreground">
                  কোনো অর্ডার পাওয়া যায়নি — ফিল্টার বদলে দেখুন বা POS থেকে নতুন অর্ডার নিন।
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>অর্ডার</TableHead>
                    <TableHead>গ্রাহক</TableHead>
                    <TableHead className="hidden md:table-cell">সোর্স</TableHead>
                    <TableHead className="text-center">আইটেম</TableHead>
                    <TableHead className="text-right">মোট</TableHead>
                    <TableHead className="hidden lg:table-cell">পেমেন্ট</TableHead>
                    <TableHead>স্ট্যাটাস</TableHead>
                    <TableHead className="hidden sm:table-cell">তারিখ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.rows.map((o) => {
                    const status = ORDER_STATUS_LABELS[o.status as OrderStatus];
                    return (
                      <TableRow key={o.id} className="hover:bg-cream-50/60">
                        <TableCell>
                          <Link
                            href={`/admin/orders/${o.id}`}
                            className="font-mono text-[13px] font-bold text-forest-700 hover:underline"
                          >
                            {o.orderNumber}
                          </Link>
                          {o.hasReferral && (
                            <Badge variant="gold" className="ml-1.5 px-1.5 py-0 text-[10px]">
                              রেফারেল
                            </Badge>
                          )}
                          <p className="text-[11px] text-muted-foreground">{o.deliveryZoneName}</p>
                        </TableCell>
                        <TableCell>
                          <p className="text-[13px] font-medium">{o.customerName}</p>
                          <p className="text-xs text-muted-foreground" dir="ltr">
                            {formatBDPhone(o.customerPhone)}
                          </p>
                        </TableCell>
                        <TableCell className="hidden text-[13px] md:table-cell">
                          {ORDER_SOURCE_LABELS[o.source as OrderSource]?.bn ?? o.source}
                        </TableCell>
                        <TableCell className="text-center">{o.itemCount}</TableCell>
                        <TableCell className="text-right font-bold">{formatBDT(o.total)}</TableCell>
                        <TableCell className="hidden text-xs lg:table-cell">
                          {o.paymentMethodCode
                            ? PAYMENT_CODE_LABELS[o.paymentMethodCode as PaymentCode]?.bn ?? o.paymentMethodCode
                            : "—"}
                          <span className="block text-[11px] text-muted-foreground">
                            {PAYMENT_STATUS_LABELS[o.paymentStatus as PaymentStatus]?.bn ?? o.paymentStatus}
                          </span>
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
                            {status?.bn ?? o.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                          {formatDateTime(o.createdAt)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Pagination */}
      {data.configured && data.pageCount > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            পৃষ্ঠা {data.page} / {data.pageCount} · মোট {data.total} অর্ডার
          </p>
          <div className="flex gap-1.5">
            {data.page > 1 ? (
              <Button variant="outline" size="sm" asChild>
                <Link href={buildUrl({ page: String(data.page - 1) })}>আগের</Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>আগের</Button>
            )}
            {data.page < data.pageCount ? (
              <Button variant="outline" size="sm" asChild>
                <Link href={buildUrl({ page: String(data.page + 1) })}>পরের</Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>পরের</Button>
            )}
          </div>
        </div>
      )}

      {!canManage && data.configured && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ClipboardList className="h-3.5 w-3.5" />
          আপনার রোলে শুধু ভিউ পারমিশন আছে — স্ট্যাটাস পরিবর্তন করতে orders.manage পারমিশন দরকার।
        </p>
      )}
    </div>
  );
}
