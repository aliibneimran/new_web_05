import type { Metadata } from "next";
import Link from "next/link";
import { Boxes, History } from "lucide-react";

import { getStaffSession, hasPermission } from "@/lib/auth/rbac";
import { getInventoryData, getMovementLogs, getInventoryProductOptions } from "@/lib/admin/queries";
import { INVENTORY_ADJUST_TYPES, INVENTORY_ADJUST_LABELS, type InventoryAdjustType } from "@/lib/validations/catalog";
import { formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { InventoryStockTable } from "@/components/admin/inventory/inventory-stock-table";

export const metadata: Metadata = { title: "ইনভেন্টরি" };
export const dynamic = "force-dynamic";

const MOVEMENT_TYPE_BADGES: Record<string, { label: string; tone: "success" | "danger" | "warning" | "secondary" | "gold" }> = {
  OPENING: { label: "ওপেনিং", tone: "secondary" },
  PURCHASE: { label: "ক্রয়", tone: "success" },
  SALE: { label: "বিক্রয়", tone: "gold" },
  DAMAGE: { label: "ড্যামেজ", tone: "danger" },
  RETURN: { label: "রিটার্ন", tone: "warning" },
  ADJUSTMENT: { label: "কারেকশন", tone: "warning" },
  ORDER_CANCEL: { label: "অর্ডার বাতিল", tone: "secondary" },
};

interface PageProps {
  searchParams: Promise<{ tab?: string; filter?: string; page?: string; type?: string; product?: string }>;
}

export default async function AdminInventoryPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const staff = await getStaffSession();
  const canManage = hasPermission(staff, "inventory.manage");
  const activeTab = params.tab === "logs" ? "logs" : "stock";

  const [inventory, logPage, productOptions] = await Promise.all([
    activeTab === "stock" ? getInventoryData() : Promise.resolve({ configured: true, rows: [] }),
    activeTab === "logs"
      ? getMovementLogs({
          page: Math.max(1, Number(params.page ?? 1) || 1),
          type: params.type,
          productId: params.product,
        })
      : Promise.resolve({ rows: [], total: 0, page: 1, pageCount: 1 }),
    activeTab === "logs" ? getInventoryProductOptions() : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold sm:text-xl">ইনভেন্টরি ব্যবস্থাপনা</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            ভ্যারিয়েন্ট-লেভেল স্টক, দ্রুত রিস্টক/ড্যামেজ/কারেকশন এন্ট্রি ও পূর্ণাঙ্গ স্টক মুভমেন্ট হিস্ট্রি।
          </p>
        </div>
        <div className="flex gap-1.5">
          <Button variant={activeTab === "stock" ? "default" : "outline"} size="sm" asChild>
            <Link href="/admin/inventory">
              <Boxes className="h-4 w-4" />
              চলতি স্টক
            </Link>
          </Button>
          <Button variant={activeTab === "logs" ? "default" : "outline"} size="sm" asChild>
            <Link href="/admin/inventory?tab=logs">
              <History className="h-4 w-4" />
              স্টক মুভমেন্ট লগ
            </Link>
          </Button>
        </div>
      </div>

      {!inventory.configured && (
        <div className="rounded-xl border border-gold-200 bg-gold-50 p-6 text-sm text-gold-900">
          ডেটাবেজ কনফিগার করা হয়নি — <code className="mx-1 rounded bg-gold-100 px-1.5 py-0.5">.env.local</code> এ
          <code className="mx-1 rounded bg-gold-100 px-1.5 py-0.5">DATABASE_URL</code> সেট করে seed চালান।
        </div>
      )}

      {activeTab === "stock" && inventory.configured && (
        <InventoryStockTable rows={inventory.rows} canManage={canManage} initialFilter={params.filter ?? "all"} />
      )}

      {activeTab === "logs" && (
        <div className="space-y-4">
          {/* Filters */}
          <form className="flex flex-wrap items-center gap-2.5" action="/admin/inventory" method="get">
            <input type="hidden" name="tab" value="logs" />
            <Select name="type" defaultValue={params.type ?? "ALL"}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="লগ টাইপ" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">সব টাইপ</SelectItem>
                {INVENTORY_ADJUST_TYPES.map((t: InventoryAdjustType) => (
                  <SelectItem key={t} value={t}>
                    {INVENTORY_ADJUST_LABELS[t].bn}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select name="product" defaultValue={params.product ?? "ALL"}>
              <SelectTrigger className="w-[220px]">
                <SelectValue placeholder="পণ্য" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">সব পণ্য</SelectItem>
                {productOptions.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nameBn ?? p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="submit" variant="outline" size="sm">
              ফিল্টার করুন
            </Button>
          </form>

          <Card className="border-cream-200">
            <CardContent className="p-0">
              {logPage.rows.length === 0 ? (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  কোনো স্টক মুভমেন্ট পাওয়া যায়নি — রিস্টক/বিক্রয় হলে এখানে লগ হবে।
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[220px]">পণ্য / ভ্যারিয়েন্ট</TableHead>
                      <TableHead>টাইপ</TableHead>
                      <TableHead className="text-center">পরিবর্তন</TableHead>
                      <TableHead className="text-center">স্টক পরে</TableHead>
                      <TableHead className="hidden md:table-cell">স্টাফ</TableHead>
                      <TableHead className="hidden lg:table-cell">নোট</TableHead>
                      <TableHead className="hidden sm:table-cell">সময়</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logPage.rows.map((log) => {
                      const badge = MOVEMENT_TYPE_BADGES[log.type] ?? { label: log.type, tone: "secondary" as const };
                      return (
                        <TableRow key={log.id}>
                          <TableCell>
                            <p className="text-[13px] font-medium">{log.productNameBn ?? log.productName ?? "—"}</p>
                            {log.variantTitle && <p className="text-xs text-muted-foreground">{log.variantTitle}</p>}
                            {log.sku && (
                              <p className="text-[11px] text-muted-foreground font-mono" dir="ltr">
                                {log.sku}
                              </p>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant={badge.tone} className="font-normal">
                              {badge.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-center">
                            <span
                              className={`font-bold ${
                                log.quantity > 0 ? "text-forest-600" : log.quantity < 0 ? "text-terracotta-600" : "text-muted-foreground"
                              }`}
                            >
                              {log.quantity > 0 ? `+${log.quantity}` : log.quantity}
                            </span>
                          </TableCell>
                          <TableCell className="text-center font-semibold">{log.stockAfter}</TableCell>
                          <TableCell className="hidden text-[13px] md:table-cell">{log.userName ?? "—"}</TableCell>
                          <TableCell className="hidden max-w-[220px] truncate text-xs text-muted-foreground lg:table-cell">
                            {log.note ?? "—"}
                          </TableCell>
                          <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                            {formatDateTime(log.createdAt)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Pagination */}
          {logPage.pageCount > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                পৃষ্ঠা {logPage.page} / {logPage.pageCount} · মোট {logPage.total} এন্ট্রি
              </p>
              <div className="flex gap-1.5">
                {logPage.page > 1 ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link
                      href={`/admin/inventory?tab=logs&page=${logPage.page - 1}${params.type ? `&type=${params.type}` : ""}${params.product ? `&product=${params.product}` : ""}`}
                    >
                      আগের
                    </Link>
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled>
                    আগের
                  </Button>
                )}
                {logPage.page < logPage.pageCount ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link
                      href={`/admin/inventory?tab=logs&page=${logPage.page + 1}${params.type ? `&type=${params.type}` : ""}${params.product ? `&product=${params.product}` : ""}`}
                    >
                      পরের
                    </Link>
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled>
                    পরের
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
