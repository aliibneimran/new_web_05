"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Layers,
  Loader2,
  Package,
  Plus,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { deleteProduct, toggleProductActive, type ProductListRow } from "@/lib/admin/actions/products";
import { formatBDT } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface ProductsTableProps {
  rows: ProductListRow[];
  total: number;
  pageCount: number;
  page: number;
  categories: { id: string; label: string }[];
  canWrite: boolean;
  currentFilters: { q: string; category: string; status: string };
}

const STATUS_OPTIONS = [
  { value: "all", label: "সব পণ্য" },
  { value: "active", label: "সক্রিয়" },
  { value: "inactive", label: "নিষ্ক্রিয়" },
  { value: "low", label: "লো-স্টক" },
];

export function ProductsTable({ rows, total, pageCount, page, categories, canWrite, currentFilters }: ProductsTableProps) {
  const router = useRouter();
  const [search, setSearch] = useState(currentFilters.q);
  const [deleteTarget, setDeleteTarget] = useState<ProductListRow | null>(null);
  const [deleting, startDeleting] = useTransition();
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const navigate = (updates: Partial<{ q: string; category: string; status: string; page: string }>) => {
    const next = { ...currentFilters, page: String(page), ...updates };
    const qs = new URLSearchParams();
    if (next.q) qs.set("q", next.q);
    if (next.category) qs.set("category", next.category);
    if (next.status && next.status !== "all") qs.set("status", next.status);
    if (next.page && next.page !== "1") qs.set("page", next.page);
    router.push(`/admin/products${qs.toString() ? `?${qs.toString()}` : ""}`);
  };

  const onToggleActive = (row: ProductListRow, active: boolean) => {
    if (!canWrite) return;
    setTogglingId(row.id);
    void toggleProductActive(row.id, active).then((res) => {
      setTogglingId(null);
      if (res.ok) {
        toast.success(active ? "পণ্য সক্রিয় করা হয়েছে।" : "পণ্য নিষ্ক্রিয় করা হয়েছে।");
        router.refresh();
      } else {
        toast.error(res.error ?? "স্ট্যাটাস পরিবর্তন ব্যর্থ।");
      }
    });
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    startDeleting(async () => {
      const res = await deleteProduct(deleteTarget.id);
      setDeleteTarget(null);
      if (res.ok) {
        toast.success("পণ্য মুছে ফেলা হয়েছে।");
        router.refresh();
      } else {
        toast.error(res.error ?? "মুছতে ব্যর্থ।");
      }
    });
  };

  const stockBadge = (row: ProductListRow) => {
    if (row.stockQty === 0) return <Badge variant="destructive">স্টক শেষ</Badge>;
    if (row.stockQty <= row.lowStockThreshold) return <Badge variant="warning">{row.stockQty} বাকি</Badge>;
    return <Badge variant="secondary">{row.stockQty}</Badge>;
  };

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <form
          className="relative min-w-0 flex-1 sm:max-w-xs"
          onSubmit={(e) => {
            e.preventDefault();
            navigate({ q: search, page: "1" });
          }}
        >
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="নাম বা SKU খুঁজুন..." className="pl-8 pr-8" />
          {search && (
            <button
              type="submit"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-forest-700 hover:underline"
            >
              খুঁজুন
            </button>
          )}
        </form>

        <Select value={currentFilters.status || "all"} onValueChange={(v) => navigate({ status: v, page: "1" })}>
          <SelectTrigger className="w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={currentFilters.category || "all"} onValueChange={(v) => navigate({ category: v === "all" ? "" : v, page: "1" })}>
          <SelectTrigger className="w-[190px]">
            <SelectValue placeholder="ক্যাটাগরি" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">সব ক্যাটাগরি</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <Card className="border-cream-200">
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-14">
              <Package className="h-10 w-10 text-cream-300" />
              <p className="text-sm text-muted-foreground">কোনো পণ্য পাওয়া যায়নি।</p>
              {canWrite && (
                <Button asChild variant="outline" size="sm">
                  <Link href="/admin/products/new">
                    <Plus className="h-4 w-4" /> প্রথম পণ্য যোগ করুন
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[260px]">পণ্য</TableHead>
                  <TableHead className="hidden md:table-cell">ক্যাটাগরি</TableHead>
                  <TableHead>প্রাইস</TableHead>
                  <TableHead>স্টক</TableHead>
                  <TableHead className="hidden lg:table-cell">বিক্রি</TableHead>
                  <TableHead className="hidden sm:table-cell">স্ট্যাটাস</TableHead>
                  {canWrite && <TableHead className="text-right">অ্যাকশন</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        {row.imageUrl ? (
                          <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-cream-200">
                            <Image src={row.imageUrl} alt={row.nameBn} fill sizes="44px" className="object-cover" />
                          </span>
                        ) : (
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-cream-100 text-cream-500">
                            <Package className="h-5 w-5" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-semibold">{row.nameBn}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {row.name}
                            {row.variantCount > 0 && (
                              <span className="ml-1.5 inline-flex items-center gap-0.5 text-forest-700">
                                <Layers className="h-3 w-3" />
                                {row.variantCount} SKU
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <p className="text-[13px]">{row.categoryNameBn ?? row.categoryName}</p>
                      {row.brandName && <p className="text-xs text-muted-foreground">{row.brandName}</p>}
                    </TableCell>
                    <TableCell>
                      <p className="text-[13px] font-semibold">
                        {row.minPrice === row.maxPrice
                          ? formatBDT(row.minPrice)
                          : `${formatBDT(row.minPrice)} – ${formatBDT(row.maxPrice)}`}
                      </p>
                      {row.hasDiscount && (
                        <Badge variant="danger" className="mt-0.5 px-1.5 py-0 text-[10px]">
                          -{row.discountPercent}%
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{stockBadge(row)}</TableCell>
                    <TableCell className="hidden text-[13px] lg:table-cell">{row.soldCount}</TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <div className="flex items-center gap-2">
                        {togglingId === row.id ? (
                          <Loader2 className="h-4 w-4 animate-spin text-forest-600" />
                        ) : (
                          <Switch
                            checked={row.isActive}
                            disabled={!canWrite}
                            onCheckedChange={(v) => onToggleActive(row, v)}
                            aria-label={row.isActive ? "নিষ্ক্রিয় করুন" : "সক্রিয় করুন"}
                          />
                        )}
                        <span className="text-xs text-muted-foreground">{row.isActive ? "সক্রিয়" : "নিষ্ক্রিয়"}</span>
                        {row.isFeatured && <Badge variant="gold" className="px-1.5 py-0 text-[10px]">ফিচার্ড</Badge>}
                      </div>
                    </TableCell>
                    {canWrite && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button variant="outline" size="iconSm" title="সম্পাদনা" asChild>
                            <Link href={`/admin/products/${row.id}/edit`}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                          <Button variant="outline" size="iconSm" title="স্টোরফ্রন্টে দেখুন" asChild>
                            <Link href={`/product/${row.slug}`} target="_blank" rel="noopener">
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                          <Button
                            variant="outline"
                            size="iconSm"
                            title="মুছে ফেলুন"
                            className="border-terracotta-200 text-terracotta-700 hover:bg-terracotta-100"
                            onClick={() => setDeleteTarget(row)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Pagination */}
      {pageCount > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            পৃষ্ঠা {page} / {pageCount} · মোট {total} পণ্য
          </p>
          <div className="flex gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => navigate({ page: String(page - 1) })}
            >
              <ChevronLeft className="h-4 w-4" />
              আগের
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pageCount}
              onClick={() => navigate({ page: String(page + 1) })}
            >
              পরের
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>পণ্য মুছবেন?</DialogTitle>
            <DialogDescription>
              <span className="font-semibold text-foreground">“{deleteTarget?.nameBn}”</span> ও এর সব ভ্যারিয়েন্ট,
              ইমেজ মুছে ফেলা হবে। অর্ডার আছে এমন পণ্য মুছতে দেওয়া হবে না।
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              বাতিল
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
              মুছে ফেলুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
