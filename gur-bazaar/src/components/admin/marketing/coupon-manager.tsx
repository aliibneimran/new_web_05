"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Power, Tag, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deleteCoupon, saveCoupon, toggleCoupon } from "@/lib/admin/actions/marketing";
import type { AdminCouponRow } from "@/lib/admin/queries/marketing";
import { formatBDT, formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const PHASE_BADGES: Record<string, { label: string; tone: "success" | "warning" | "secondary" | "danger" }> = {
  ACTIVE: { label: "চলমান", tone: "success" },
  SCHEDULED: { label: "শিডিউলড", tone: "warning" },
  EXPIRED: { label: "মেয়াদোত্তীর্ণ", tone: "secondary" },
  EXHAUSTED: { label: "সীমা শেষ", tone: "danger" },
};

const DISCOUNT_LABELS: Record<string, string> = {
  PERCENTAGE: "পার্সেন্টেজ (%)",
  FIXED: "ফিক্সড (৳)",
  FREE_SHIPPING: "ফ্রি ডেলিভারি",
};

interface FormState {
  id?: string;
  code: string;
  description: string;
  discountType: "PERCENTAGE" | "FIXED" | "FREE_SHIPPING";
  value: string;
  minOrderAmount: string;
  maxDiscountAmount: string;
  usageLimit: string;
  perUserLimit: string;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
}

function emptyForm(): FormState {
  return {
    code: "",
    description: "",
    discountType: "PERCENTAGE",
    value: "",
    minOrderAmount: "0",
    maxDiscountAmount: "",
    usageLimit: "",
    perUserLimit: "",
    startsAt: "",
    expiresAt: "",
    isActive: true,
  };
}

export function CouponManager({ coupons, canManage }: { coupons: AdminCouponRow[]; canManage: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [form, setForm] = useState<FormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminCouponRow | null>(null);

  const openEdit = (c: AdminCouponRow) =>
    setForm({
      id: c.id,
      code: c.code,
      description: c.description ?? "",
      discountType: c.discountType as FormState["discountType"],
      value: String(c.value),
      minOrderAmount: String(c.minOrderAmount),
      maxDiscountAmount: c.maxDiscountAmount ? String(c.maxDiscountAmount) : "",
      usageLimit: c.usageLimit ? String(c.usageLimit) : "",
      perUserLimit: c.perUserLimit ? String(c.perUserLimit) : "",
      startsAt: c.startsAt ? c.startsAt.slice(0, 16) : "",
      expiresAt: c.expiresAt ? c.expiresAt.slice(0, 16) : "",
      isActive: c.isActive,
    });

  const save = () => {
    if (!form) return;
    startTransition(async () => {
      const result = await saveCoupon({
        ...(form.id ? { id: form.id } : {}),
        code: form.code,
        description: form.description || null,
        discountType: form.discountType,
        value: Number(form.value) || 0,
        minOrderAmount: Number(form.minOrderAmount) || 0,
        maxDiscountAmount: form.maxDiscountAmount ? Number(form.maxDiscountAmount) : null,
        usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
        perUserLimit: form.perUserLimit ? Number(form.perUserLimit) : null,
        startsAt: form.startsAt || null,
        expiresAt: form.expiresAt || null,
        isActive: form.isActive,
      });
      if (result.ok) {
        toast.success(form.id ? "কুপন আপডেট হয়েছে।" : `"${form.code}" কুপন তৈরি হয়েছে।`);
        setForm(null);
        router.refresh();
      } else {
        toast.error(result.error ?? "সেভ ব্যর্থ।");
      }
    });
  };

  const toggleActive = (c: AdminCouponRow) =>
    startTransition(async () => {
      const result = await toggleCoupon({ id: c.id, isActive: !c.isActive });
      if (result.ok) {
        toast.success(c.isActive ? "কুপন নিষ্ক্রিয় হয়েছে।" : "কুপন সক্রিয় হয়েছে।");
        router.refresh();
      } else toast.error(result.error ?? "পরিবর্তন ব্যর্থ।");
    });

  const confirmDelete = () => {
    if (!deleteTarget) return;
    startTransition(async () => {
      const result = await deleteCoupon({ id: deleteTarget.id });
      if (result.ok) {
        toast.success("কুপন ডিলিট হয়েছে।");
        setDeleteTarget(null);
        router.refresh();
      } else toast.error(result.error ?? "ডিলিট ব্যর্থ।");
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          কুপন কোড ইনস্ট্যান্ট চেকআউট ও POS — দুই জায়গাতেই কাজ করে।
        </p>
        {canManage && (
          <Button size="sm" onClick={() => setForm(emptyForm())} className="gap-1.5">
            <Plus className="h-4 w-4" />
            নতুন কুপন
          </Button>
        )}
      </div>

      {coupons.length === 0 ? (
        <Card className="border-cream-200">
          <CardContent className="flex flex-col items-center gap-2 py-12">
            <Tag className="h-10 w-10 text-cream-300" />
            <p className="text-sm text-muted-foreground">কোনো কুপন নেই।</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {coupons.map((c) => {
            const phase = PHASE_BADGES[c.phase];
            return (
              <Card key={c.id} className={cn("border-cream-200", !c.isActive && "opacity-70")}>
                <CardContent className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-base font-bold tracking-wide text-forest-800">{c.code}</p>
                      {c.description && <p className="mt-0.5 text-xs text-muted-foreground">{c.description}</p>}
                    </div>
                    <Badge variant={phase.tone} className="font-normal">{phase.label}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <Badge variant="gold" className="font-normal">{DISCOUNT_LABELS[c.discountType]}</Badge>
                    {c.discountType !== "FREE_SHIPPING" && (
                      <span className="font-bold text-terracotta-700">
                        {c.discountType === "PERCENTAGE" ? `${c.value}%` : formatBDT(c.value)}
                        {c.maxDiscountAmount ? ` (সর্বোচ্চ ${formatBDT(c.maxDiscountAmount)})` : ""}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    সর্বনিম্ন অর্ডার {formatBDT(c.minOrderAmount)} · ব্যবহার {c.usedCount}
                    {c.usageLimit ? `/${c.usageLimit}` : ""}
                    {c.perUserLimit ? ` · ইউজারপ্রতি ${c.perUserLimit}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {c.startsAt ? formatDate(c.startsAt) : "…"} — {c.expiresAt ? formatDate(c.expiresAt) : "মেয়াদহীন"}
                  </p>
                  {canManage && (
                    <div className="flex gap-1.5 pt-1">
                      <Button variant="outline" size="sm" onClick={() => openEdit(c)} className="gap-1">
                        <Pencil className="h-3.5 w-3.5" /> এডিট
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => toggleActive(c)} className="gap-1">
                        <Power className="h-3.5 w-3.5" /> {c.isActive ? "বন্ধ" : "চালু"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(c)}
                        className="ml-auto gap-1 text-red-600 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create/edit dialog */}
      <Dialog open={form !== null} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{form?.id ? "কুপন এডিট" : "নতুন কুপন"}</DialogTitle>
            <DialogDescription>কুপন কোড সাবটোটালের উপর প্রয়োগ হয় (ডেলিভারি চার্জের আগে)।</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>কোড *</Label>
                  <Input
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="FIRST10"
                    dir="ltr"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>ডিসকাউন্ট টাইপ</Label>
                  <Select value={form.discountType} onValueChange={(v) => setForm({ ...form, discountType: v as FormState["discountType"] })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PERCENTAGE">পার্সেন্টেজ (%)</SelectItem>
                      <SelectItem value="FIXED">ফিক্সড (৳)</SelectItem>
                      <SelectItem value="FREE_SHIPPING">ফ্রি ডেলিভারি</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>বর্ণনা</Label>
                <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="প্রথম অর্ডারে ১০% ছাড়" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {form.discountType !== "FREE_SHIPPING" && (
                  <div className="space-y-1.5">
                    <Label>ভ্যালু *</Label>
                    <Input type="number" min={0} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
                  </div>
                )}
                {form.discountType === "PERCENTAGE" && (
                  <div className="space-y-1.5">
                    <Label>সর্বোচ্চ ছাড় (৳)</Label>
                    <Input
                      type="number"
                      min={0}
                      value={form.maxDiscountAmount}
                      onChange={(e) => setForm({ ...form, maxDiscountAmount: e.target.value })}
                      placeholder="ঐচ্ছিক"
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label>সর্বনিম্ন অর্ডার (৳)</Label>
                  <Input type="number" min={0} value={form.minOrderAmount} onChange={(e) => setForm({ ...form, minOrderAmount: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>মোট ব্যবহার সীমা</Label>
                  <Input type="number" min={1} value={form.usageLimit} onChange={(e) => setForm({ ...form, usageLimit: e.target.value })} placeholder="অসীম" />
                </div>
                <div className="space-y-1.5">
                  <Label>ইউজারপ্রতি সীমা</Label>
                  <Input type="number" min={1} value={form.perUserLimit} onChange={(e) => setForm({ ...form, perUserLimit: e.target.value })} placeholder="অসীম" />
                </div>
                <div className="space-y-1.5">
                  <Label>শুরু</Label>
                  <Input type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>মেয়াদ শেষ</Label>
                  <Input type="datetime-local" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm font-medium">
                <Checkbox checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v === true })} />
                সক্রিয়
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)} disabled={pending}>বাতিল</Button>
            <Button onClick={save} disabled={pending} className="gap-1.5">
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              সেভ করুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <Dialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>কুপন ডিলিট?</DialogTitle>
            <DialogDescription>
              {deleteTarget?.code} — ব্যবহৃত কুপন ডিলিট করা যাবে না (নিষ্ক্রিয় করুন)।
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={pending}>বাতিল</Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={pending} className="gap-1.5">
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              ডিলিট করুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
