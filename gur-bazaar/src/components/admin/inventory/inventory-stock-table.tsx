"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowDownToLine,
  History,
  Loader2,
  Package,
  PackageX,
  Search,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";

import { adjustStock, getRowLogs, type RowLogEntry } from "@/lib/admin/actions/inventory";
import type { InventoryRow } from "@/lib/admin/queries";
import { INVENTORY_ADJUST_LABELS, type InventoryAdjustType } from "@/lib/validations/catalog";
import { formatDateTime } from "@/lib/format";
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
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const ADJUSTABLE_TYPES: InventoryAdjustType[] = ["PURCHASE", "DAMAGE", "RETURN", "ADJUSTMENT"];

interface StockTableProps {
  rows: InventoryRow[];
  canManage: boolean;
  initialFilter: string;
}

export function InventoryStockTable({ rows, canManage, initialFilter }: StockTableProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(initialFilter); // all | low | out
  const [adjustTarget, setAdjustTarget] = useState<InventoryRow | null>(null);
  const [historyTarget, setHistoryTarget] = useState<InventoryRow | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter === "low" && !(row.stockQty <= row.lowStockThreshold && row.stockQty > 0)) return false;
      if (filter === "out" && row.stockQty !== 0) return false;
      if (!q) return true;
      return (
        row.productName.toLowerCase().includes(q) ||
        row.productNameBn.includes(q) ||
        row.sku.toLowerCase().includes(q) ||
        (row.variantTitle ?? "").includes(q)
      );
    });
  }, [rows, search, filter]);

  const counts = useMemo(
    () => ({
      total: rows.length,
      low: rows.filter((r) => r.stockQty <= r.lowStockThreshold && r.stockQty > 0).length,
      out: rows.filter((r) => r.stockQty === 0).length,
    }),
    [rows]
  );

  const stockBadge = (row: InventoryRow) => {
    if (row.stockQty === 0) return <Badge variant="destructive">স্টক শেষ</Badge>;
    if (row.stockQty <= row.lowStockThreshold)
      return (
        <Badge variant="warning">
          <TriangleAlert className="h-3 w-3" />
          লো-স্টক
        </Badge>
      );
    return <Badge variant="success">নিরাপদ</Badge>;
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="পণ্য বা SKU খুঁজুন..."
            className="pl-8"
          />
        </div>
        <div className="flex gap-1.5">
          {[
            { key: "all", label: `সব (${counts.total})` },
            { key: "low", label: `লো-স্টক (${counts.low})` },
            { key: "out", label: `স্টক শেষ (${counts.out})` },
          ].map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setFilter(option.key)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                filter === option.key
                  ? "border-forest-600 bg-forest-600 text-white"
                  : "border-cream-300 bg-card hover:border-forest-400"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <Card className="border-cream-200">
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-14">
              <PackageX className="h-10 w-10 text-cream-300" />
              <p className="text-sm text-muted-foreground">
                {rows.length === 0
                  ? "কোনো পণ্য/ভ্যারিয়েন্ট নেই — আগে পণ্য তৈরি করুন।"
                  : "ফিল্টারে কোনো রো মেলেনি।"}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[260px]">পণ্য / ভ্যারিয়েন্ট</TableHead>
                  <TableHead className="hidden sm:table-cell">SKU</TableHead>
                  <TableHead className="hidden lg:table-cell">কস্ট ৳</TableHead>
                  <TableHead className="text-center">স্টক</TableHead>
                  <TableHead className="hidden md:table-cell">সীমা</TableHead>
                  <TableHead>স্ট্যাটাস</TableHead>
                  <TableHead className="text-right">অ্যাকশন</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row) => (
                  <TableRow key={row.key}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        {row.imageUrl ? (
                          <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-cream-200">
                            <Image src={row.imageUrl} alt={row.productNameBn} fill sizes="40px" className="object-cover" />
                          </span>
                        ) : (
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-cream-100 text-cream-500">
                            <Package className="h-4 w-4" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-semibold">
                            {row.productNameBn}
                            {row.variantTitle && (
                              <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                                ({row.variantTitle})
                              </span>
                            )}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">{row.productName}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden font-mono text-xs sm:table-cell" dir="ltr">
                      {row.sku}
                    </TableCell>
                    <TableCell className="hidden text-[13px] lg:table-cell">
                      {row.costPrice != null ? row.costPrice : "—"}
                    </TableCell>
                    <TableCell className="text-center">
                      <span
                        className={cn(
                          "inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-sm font-bold",
                          row.stockQty === 0
                            ? "bg-terracotta-100 text-terracotta-700"
                            : row.stockQty <= row.lowStockThreshold
                              ? "bg-gold-100 text-gold-800"
                              : "bg-forest-100 text-forest-800"
                        )}
                      >
                        {row.stockQty}
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-center text-[13px] text-muted-foreground md:table-cell">
                      {row.lowStockThreshold}
                    </TableCell>
                    <TableCell>{stockBadge(row)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!canManage}
                          title={canManage ? "স্টক এন্ট্রি" : "inventory.manage অনুমতি প্রয়োজন"}
                          onClick={() => setAdjustTarget(row)}
                        >
                          <ArrowDownToLine className="h-3.5 w-3.5" />
                          রিস্টক / এডজাস্ট
                        </Button>
                        <Button
                          variant="outline"
                          size="iconSm"
                          title="এই রো-এর মুভমেন্ট হিস্ট্রি"
                          onClick={() => setHistoryTarget(row)}
                        >
                          <History className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {adjustTarget && (
        <AdjustDialog
          row={adjustTarget}
          open={Boolean(adjustTarget)}
          onClose={() => setAdjustTarget(null)}
          onDone={() => {
            setAdjustTarget(null);
            router.refresh();
          }}
          canManage={canManage}
        />
      )}

      {historyTarget && (
        <HistoryDialog row={historyTarget} open onClose={() => setHistoryTarget(null)} />
      )}
    </div>
  );
}

/* ───────────────────────────── adjust dialog ───────────────────────────── */

function AdjustDialog({
  row,
  open,
  onClose,
  onDone,
  canManage,
}: {
  row: InventoryRow;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
  canManage: boolean;
}) {
  const [type, setType] = useState<InventoryAdjustType>("PURCHASE");
  const [quantity, setQuantity] = useState("");
  const [absoluteStock, setAbsoluteStock] = useState(String(row.stockQty));
  const [note, setNote] = useState("");
  const [submitting, startSubmitting] = useTransition();

  const sign = INVENTORY_ADJUST_LABELS[type].sign;

  const previewAfter = useMemo(() => {
    const current = row.stockQty;
    if (type === "ADJUSTMENT") {
      const parsed = Number(absoluteStock);
      return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null;
    }
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) return null;
    const delta = type === "DAMAGE" ? -Math.round(qty) : Math.round(qty);
    const after = current + delta;
    return after < 0 ? -1 : after;
  }, [type, quantity, absoluteStock, row.stockQty]);

  const submit = () => {
    if (!canManage) return;
    startSubmitting(async () => {
      const res = await adjustStock({
        variantId: row.variantId,
        productId: row.variantId ? null : row.productId,
        type,
        quantity: type === "ADJUSTMENT" ? 0 : Number(quantity) || 0,
        absoluteStock: type === "ADJUSTMENT" ? Number(absoluteStock) || 0 : null,
        note: note.trim() || null,
      });
      if (res.ok) {
        toast.success(`স্টক আপডেট হয়েছে — নতুন স্টক: ${res.stockAfter}`);
        setQuantity("");
        setNote("");
        onDone();
      } else {
        toast.error(res.error ?? "স্টক আপডেট ব্যর্থ।");
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>স্টক এন্ট্রি</DialogTitle>
          <DialogDescription>
            <span className="font-semibold text-foreground">
              {row.productNameBn}
              {row.variantTitle && ` — ${row.variantTitle}`}
            </span>
            <span className="ml-2 inline-flex items-center gap-1 text-xs">
              স্টক {row.stockQty} বর্তমানে · <span className="font-mono">{row.sku}</span>
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {ADJUSTABLE_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={cn(
                  "rounded-lg border p-2.5 text-left transition-colors",
                  type === t ? "border-forest-600 bg-forest-50 ring-1 ring-forest-300" : "border-cream-200 hover:border-forest-300"
                )}
              >
                <p className="flex items-center gap-1.5 text-[13px] font-bold">
                  <span
                    className={cn(
                      "flex h-5 w-5 items-center justify-center rounded text-[11px] font-black",
                      sign === "+" ? "bg-forest-100 text-forest-700" : sign === "-" ? "bg-terracotta-100 text-terracotta-700" : "bg-gold-100 text-gold-800"
                    )}
                  >
                    {INVENTORY_ADJUST_LABELS[t].sign}
                  </span>
                  {INVENTORY_ADJUST_LABELS[t].bn}
                </p>
                <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{INVENTORY_ADJUST_LABELS[t].desc}</p>
              </button>
            ))}
          </div>

          {type === "ADJUSTMENT" ? (
            <div className="space-y-1.5">
              <Label htmlFor="inv-absolute">
                সঠিক স্টক সংখ্যা (ফিজিক্যাল গণনা) <span className="text-terracotta-600">*</span>
              </Label>
              <Input
                id="inv-absolute"
                value={absoluteStock}
                onChange={(e) => setAbsoluteStock(e.target.value)}
                inputMode="numeric"
                className="no-spinner"
              />
              <p className="text-xs text-muted-foreground">
                সিস্টেমে {row.stockQty} আছে — গণনা ভিন্ন হলে সঠিক সংখ্যা লিখুন, পার্থক্য অটো-ক্যালকুলেট হবে।
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="inv-qty">
                পরিমাণ <span className="text-terracotta-600">*</span>
              </Label>
              <Input
                id="inv-qty"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                inputMode="numeric"
                className="no-spinner"
                placeholder={type === "DAMAGE" ? "যতটি নষ্ট হয়েছে" : "যতটি এসেছে"}
              />
            </div>
          )}

          {previewAfter !== null && (
            <p
              className={cn(
                "rounded-lg px-3 py-2 text-sm font-semibold",
                previewAfter === -1
                  ? "bg-terracotta-50 text-terracotta-700"
                  : previewAfter > row.stockQty
                    ? "bg-forest-50 text-forest-700"
                    : previewAfter < row.stockQty
                      ? "bg-gold-50 text-gold-800"
                      : "bg-muted text-muted-foreground"
              )}
            >
              {previewAfter === -1
                ? "স্টক ঋণাত্মক হবে — এত বেশি এন্ট্রি দেওয়া যাবে না।"
                : `প্রিভিউ: ${row.stockQty} ${sign === "=" ? "→" : sign === "+" ? "+" : "−"} ${
                    type === "ADJUSTMENT" ? Math.abs(previewAfter - row.stockQty) : Number(quantity) || 0
                  } → ${previewAfter}`}
            </p>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="inv-note">নোট (ঐচ্ছিক)</Label>
            <Textarea
              id="inv-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={type === "PURCHASE" ? "সাপ্লায়ারের নাম / চালান নম্বর..." : "কারণ ব্যাখ্যা..."}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            বাতিল
          </Button>
          <Button onClick={submit} disabled={submitting || !canManage}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            এন্ট্রি কনফার্ম করুন
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────────── history dialog ───────────────────────────── */

const LOG_TYPE_LABELS: Record<string, { label: string; tone: "success" | "danger" | "warning" | "secondary" | "gold" }> = {
  OPENING: { label: "ওপেনিং", tone: "secondary" },
  PURCHASE: { label: "ক্রয়", tone: "success" },
  SALE: { label: "বিক্রয়", tone: "gold" },
  DAMAGE: { label: "ড্যামেজ", tone: "danger" },
  RETURN: { label: "রিটার্ন", tone: "warning" },
  ADJUSTMENT: { label: "কারেকশন", tone: "warning" },
  ORDER_CANCEL: { label: "অর্ডার বাতিল", tone: "secondary" },
};

function HistoryDialog({
  row,
  open,
  onClose,
}: {
  row: InventoryRow;
  open: boolean;
  onClose: () => void;
}) {
  const [logs, setLogs] = useState<RowLogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    setLogs(null);
    void getRowLogs({ variantId: row.variantId ?? undefined, productId: row.variantId ? undefined : row.productId })
      .then((res) => {
        if (res.ok && res.logs) setLogs(res.logs);
        else setError(res.error ?? "লগ লোড ব্যর্থ।");
      })
      .finally(() => setLoading(false));
  }, [open, row]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>স্টক মুভমেন্ট হিস্ট্রি</DialogTitle>
          <DialogDescription>
            <span className="font-semibold text-foreground">
              {row.productNameBn}
              {row.variantTitle && ` — ${row.variantTitle}`}
            </span>{" "}
            · সর্বশেষ ১৫টি এন্ট্রি
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> লোড হচ্ছে...
            </div>
          )}
          {error && !loading && <p className="py-4 text-center text-sm text-terracotta-600">{error}</p>}
          {!loading && !error && logs && logs.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">এই রো-এর কোনো মুভমেন্ট লগ নেই।</p>
          )}
          {!loading &&
            !error &&
            logs?.map((log) => {
              const badge = LOG_TYPE_LABELS[log.type] ?? { label: log.type, tone: "secondary" as const };
              return (
                <div key={log.id} className="flex items-center gap-3 rounded-lg border border-cream-100 bg-cream-50/50 p-2.5">
                  <Badge variant={badge.tone} className="shrink-0 font-normal">
                    {badge.label}
                  </Badge>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold">
                      <span className={log.quantity > 0 ? "text-forest-600" : log.quantity < 0 ? "text-terracotta-600" : ""}>
                        {log.quantity > 0 ? `+${log.quantity}` : log.quantity}
                      </span>
                      <span className="ml-2 text-xs font-normal text-muted-foreground">→ স্টক {log.stockAfter}</span>
                    </p>
                    {log.note && <p className="truncate text-xs text-muted-foreground">{log.note}</p>}
                    <p className="text-[11px] text-muted-foreground">
                      {formatDateTime(log.createdAt)}
                      {log.userName && ` · ${log.userName}`}
                    </p>
                  </div>
                </div>
              );
            })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
