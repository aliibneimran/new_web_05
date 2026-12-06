import type { Metadata } from "next";
import Link from "next/link";
import { Copy, Users, UsersRound } from "lucide-react";

import { requireStaff, hasPermission } from "@/lib/auth/rbac";
import { getCustomersPage } from "@/lib/admin/queries/customers";
import { CUSTOMER_TAG_LABELS, type CustomerTagOption } from "@/lib/validations/customers";
import { formatBDT, formatBDPhone, formatDate } from "@/lib/format";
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

export const metadata: Metadata = { title: "কাস্টমার" };
export const dynamic = "force-dynamic";

const RISK_BADGES: Record<string, { label: string; tone: "success" | "warning" | "danger" }> = {
  LOW: { label: "নিরাপদ", tone: "success" },
  MEDIUM: { label: "সতর্কতা", tone: "warning" },
  HIGH: { label: "ঝুঁকি", tone: "danger" },
};

interface PageProps {
  searchParams: Promise<{ search?: string; tag?: string; risk?: string; page?: string }>;
}

export default async function AdminCustomersPage({ searchParams }: PageProps) {
  const staff = await requireStaff("/admin/customers");
  const canManage = hasPermission(staff, "customers.manage");
  const params = await searchParams;

  const data = await getCustomersPage({
    search: params.search,
    tag: params.tag,
    risk: params.risk,
    page: Math.max(1, Number(params.page ?? 1) || 1),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold sm:text-xl">কাস্টমার ডিরেক্টরি</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            LTV, অর্ডার সফলতা/বাতিল রেশিও (ফ্রড রিস্ক), ট্যাগ, রিওয়ার্ড ব্যালেন্স ও রেফারেল ট্রি।
          </p>
        </div>
        <Badge variant="outline" className="gap-1 px-3 py-1 text-xs">
          <Users className="h-3.5 w-3.5" />
          {data.configured ? `${data.total} জন` : "—"}
        </Badge>
      </div>

      {!data.configured && (
        <div className="rounded-xl border border-gold-200 bg-gold-50 p-6 text-sm text-gold-900">
          ডেটাবেজ কনফিগার করা হয়নি — <code className="mx-1 rounded bg-gold-100 px-1.5 py-0.5">.env.local</code> এ
          <code className="mx-1 rounded bg-gold-100 px-1.5 py-0.5">DATABASE_URL</code> সেট করে seed চালান।
        </div>
      )}

      {/* Filters */}
      <form
        action="/admin/customers"
        method="get"
        className="flex flex-wrap items-center gap-2.5 rounded-xl border border-cream-200 bg-card p-3"
      >
        <div className="min-w-0 flex-1 sm:max-w-xs">
          <Input name="search" defaultValue={params.search ?? ""} placeholder="নাম / ফোন / ইমেইল খুঁজুন..." />
        </div>
        <Select name="tag" defaultValue={params.tag ?? "ALL"}>
          <SelectTrigger className="w-[160px]">
            <SelectValue placeholder="ট্যাগ" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">সব ট্যাগ</SelectItem>
            {(Object.keys(CUSTOMER_TAG_LABELS) as CustomerTagOption[]).map((t) => (
              <SelectItem key={t} value={t}>
                {CUSTOMER_TAG_LABELS[t].bn}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select name="risk" defaultValue={params.risk ?? "ALL"}>
          <SelectTrigger className="w-[150px]">
            <SelectValue placeholder="রিস্ক" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">সব রিস্ক</SelectItem>
            <SelectItem value="LOW">নিরাপদ</SelectItem>
            <SelectItem value="MEDIUM">সতর্কতা</SelectItem>
            <SelectItem value="HIGH">ঝুঁকি</SelectItem>
          </SelectContent>
        </Select>
        <Button type="submit" variant="outline" size="sm">
          ফিল্টার
        </Button>
        {(params.search || params.tag || params.risk) && (
          <Button type="button" variant="ghost" size="sm" asChild>
            <Link href="/admin/customers">রিসেট</Link>
          </Button>
        )}
      </form>

      {/* Table */}
      {data.configured && (
        <Card className="border-cream-200">
          <CardContent className="p-0">
            {data.rows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-14">
                <UsersRound className="h-10 w-10 text-cream-300" />
                <p className="text-sm text-muted-foreground">কোনো কাস্টমার পাওয়া যায়নি।</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>গ্রাহক</TableHead>
                    <TableHead className="hidden md:table-cell">ট্যাগ</TableHead>
                    <TableHead className="text-center">অর্ডার</TableHead>
                    <TableHead className="text-right">LTV</TableHead>
                    <TableHead className="text-center">সফলতা</TableHead>
                    <TableHead className="hidden lg:table-cell">রেফারেল কোড</TableHead>
                    <TableHead className="text-right">রিওয়ার্ড</TableHead>
                    <TableHead className="hidden sm:table-cell">জয়েন</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.rows.map((c) => {
                    const risk = RISK_BADGES[c.riskLevel];
                    return (
                      <TableRow key={c.id} className="hover:bg-cream-50/60">
                        <TableCell>
                          <Link href={`/admin/customers/${c.id}`} className="group">
                            <p className="text-[13px] font-semibold text-forest-700 group-hover:underline">
                              {c.name}
                              {c.isBlocked && (
                                <Badge variant="secondary" className="ml-1.5 px-1.5 py-0 text-[10px]">
                                  ব্লকড
                                </Badge>
                              )}
                            </p>
                            <p className="text-xs text-muted-foreground" dir="ltr">
                              {formatBDPhone(c.phone)}
                            </p>
                          </Link>
                          <div className="mt-1 flex gap-1 md:hidden">
                            {c.tags.slice(0, 2).map((t) => (
                              <Badge key={t} variant="secondary" className="px-1.5 py-0 text-[10px]">
                                {CUSTOMER_TAG_LABELS[t as CustomerTagOption]?.bn ?? t}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <div className="flex flex-wrap gap-1">
                            {c.tags.length === 0 && <span className="text-xs text-muted-foreground">—</span>}
                            {c.tags.map((t) => (
                              <Badge
                                key={t}
                                variant={CUSTOMER_TAG_LABELS[t as CustomerTagOption]?.tone ?? "secondary"}
                                className="px-1.5 py-0 text-[10px]"
                              >
                                {CUSTOMER_TAG_LABELS[t as CustomerTagOption]?.bn ?? t}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          <p className="text-[13px] font-semibold">{c.totalOrders}</p>
                          {c.cancelledOrders > 0 && (
                            <p className="text-[10px] text-red-600">{c.cancelledOrders} বাতিল</p>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-bold">{formatBDT(c.totalSpent)}</TableCell>
                        <TableCell className="text-center">
                          <Badge variant={risk.tone} className="font-normal">
                            {risk.label}
                          </Badge>
                          <p className="mt-0.5 text-[10px] text-muted-foreground">{c.successRatio}% সফল</p>
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          {c.referralCode ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-forest-700">
                              <Copy className="h-3 w-3 opacity-50" />
                              {c.referralCode}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {c.rewardBalance > 0 ? (
                            <span className="font-semibold text-forest-700">{formatBDT(c.rewardBalance)}</span>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                          {formatDate(c.createdAt)}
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
            পৃষ্ঠা {data.page} / {data.pageCount} · মোট {data.total} জন
          </p>
          <div className="flex gap-1.5">
            {data.page > 1 ? (
              <Button variant="outline" size="sm" asChild>
                <Link
                  href={`/admin/customers?page=${data.page - 1}${params.search ? `&search=${encodeURIComponent(params.search)}` : ""}${params.tag ? `&tag=${params.tag}` : ""}${params.risk ? `&risk=${params.risk}` : ""}`}
                >
                  আগের
                </Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>আগের</Button>
            )}
            {data.page < data.pageCount ? (
              <Button variant="outline" size="sm" asChild>
                <Link
                  href={`/admin/customers?page=${data.page + 1}${params.search ? `&search=${encodeURIComponent(params.search)}` : ""}${params.tag ? `&tag=${params.tag}` : ""}${params.risk ? `&risk=${params.risk}` : ""}`}
                >
                  পরের
                </Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>পরের</Button>
            )}
          </div>
        </div>
      )}

      {!canManage && data.configured && (
        <p className="text-xs text-muted-foreground">
          ভিউ-অনলি পারমিশন — ট্যাগ/ব্লক/রিওয়ার্ড সমন্বয়ের জন্য customers.manage পারমিশন দরকার।
        </p>
      )}
    </div>
  );
}
