"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarRange, Loader2, Megaphone, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deleteCampaign, saveCampaign, toggleCampaign } from "@/lib/admin/actions/marketing";
import type { AdminCampaignRow } from "@/lib/admin/queries/marketing";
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

interface ProductOption {
  id: string;
  nameBn: string;
  name: string;
}

const PHASE_BADGES: Record<string, { label: string; tone: "success" | "warning" | "secondary" }> = {
  ACTIVE: { label: "চলমান", tone: "success" },
  SCHEDULED: { label: "শিডিউলড", tone: "warning" },
  ENDED: { label: "শেষ", tone: "secondary" },
};

const TYPE_LABELS: Record<string, string> = {
  FLASH_SALE: "ফ্ল্যাশ সেল",
  SEASONAL: "সিজনাল",
  REGULAR: "রেগুলার",
};

interface FormState {
  id?: string;
  name: string;
  nameBn: string;
  slug: string;
  type: "FLASH_SALE" | "SEASONAL" | "REGULAR";
  discountType: "PERCENTAGE" | "FIXED";
  discountValue: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  productIds: string[];
}

function emptyForm(): FormState {
  const now = new Date();
  const inThreeDays = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  const toLocalInput = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  return {
    name: "",
    nameBn: "",
    slug: "",
    type: "FLASH_SALE",
    discountType: "PERCENTAGE",
    discountValue: "",
    startsAt: toLocalInput(now),
    endsAt: toLocalInput(inThreeDays),
    isActive: true,
    productIds: [],
  };
}

export function CampaignManager({
  campaigns,
  productOptions,
  canManage,
}: {
  campaigns: AdminCampaignRow[];
  productOptions: ProductOption[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [form, setForm] = useState<FormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminCampaignRow | null>(null);

  const openEdit = (c: AdminCampaignRow) => {
    setForm({
      id: c.id,
      name: c.name,
      nameBn: c.nameBn ?? "",
      slug: c.slug,
      type: c.type as FormState["type"],
      discountType: c.discountType as FormState["discountType"],
      discountValue: String(c.discountValue),
      startsAt: c.startsAt.slice(0, 16),
      endsAt: c.endsAt.slice(0, 16),
      isActive: c.isActive,
      productIds: c.productIds,
    });
  };

  const toggleProduct = (id: string) =>
    setForm((f) =>
      f
        ? {
            ...f,
            productIds: f.productIds.includes(id) ? f.productIds.filter((p) => p !== id) : [...f.productIds, id],
          }
        : f
    );

  const save = () => {
    if (!form) return;
    startTransition(async () => {
      const result = await saveCampaign({
        ...(form.id ? { id: form.id } : {}),
        name: form.name,
        nameBn: form.nameBn || null,
        slug: form.slug || form.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || `campaign-${Date.now()}`,
        type: form.type,
        discountType: form.discountType,
        discountValue: Number(form.discountValue) || 0,
        bannerImageUrl: null,
        startsAt: new Date(form.startsAt).toISOString(),
        endsAt: new Date(form.endsAt).toISOString(),
        isActive: form.isActive,
        productIds: form.productIds,
      });
      if (result.ok) {
        toast.success(form.id ? "ক্যাম্পেইন আপডেট হয়েছে।" : "নতুন ক্যাম্পেইন তৈরি হয়েছে।");
        setForm(null);
        router.refresh();
      } else {
        toast.error(result.error ?? "সেভ ব্যর্থ।");
      }
    });
  };

  const toggleActive = (c: AdminCampaignRow) =>
    startTransition(async () => {
      const result = await toggleCampaign({ id: c.id, isActive: !c.isActive });
      if (result.ok) {
        toast.success(c.isActive ? "ক্যাম্পেইন নিষ্ক্রিয় করা হয়েছে।" : "ক্যাম্পেইন সক্রিয় করা হয়েছে।");
        router.refresh();
      } else toast.error(result.error ?? "পরিবর্তন ব্যর্থ।");
    });

  const confirmDelete = () => {
    if (!deleteTarget) return;
    startTransition(async () => {
      const result = await deleteCampaign({ id: deleteTarget.id });
      if (result.ok) {
        toast.success("ক্যাম্পেইন ডিলিট হয়েছে।");
        setDeleteTarget(null);
        router.refresh();
      } else toast.error(result.error ?? "ডিলিট ব্যর্থ।");
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          হোমপেজের ফ্ল্যাশ সেল সেকশন ও কাউন্টডাউন এখানকার চলমান ক্যাম্পেইন থেকে চলে।
        </p>
        {canManage && (
          <Button size="sm" onClick={() => setForm(emptyForm())} className="gap-1.5">
            <Plus className="h-4 w-4" />
            নতুন ক্যাম্পেইন
          </Button>
        )}
      </div>

      {campaigns.length === 0 ? (
        <Card className="border-cream-200">
          <CardContent className="flex flex-col items-center gap-2 py-12">
            <Megaphone className="h-10 w-10 text-cream-300" />
            <p className="text-sm text-muted-foreground">কোনো ক্যাম্পেইন নেই — নতুন ফ্ল্যাশ সেল তৈরি করুন।</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {campaigns.map((c) => {
            const phase = PHASE_BADGES[c.phase];
            return (
              <Card key={c.id} className={cn("border-cream-200", !c.isActive && "opacity-70")}>
                <CardContent className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold leading-tight">{c.nameBn ?? c.name}</p>
                      <p className="text-xs text-muted-foreground">{c.name}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge variant={phase.tone} className="font-normal">{phase.label}</Badge>
                      {!c.isActive && <Badge variant="outline" className="font-normal">নিষ্ক্রিয়</Badge>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <Badge variant="gold" className="font-normal">{TYPE_LABELS[c.type] ?? c.type}</Badge>
                    <span className="font-bold text-terracotta-700">
                      {c.discountType === "PERCENTAGE" ? `${c.discountValue}% ছাড়` : `${formatBDT(c.discountValue)} ছাড়`}
                    </span>
                  </div>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarRange className="h-3.5 w-3.5" />
                    {formatDate(c.startsAt)} — {formatDate(c.endsAt)}
                  </p>
                  <p className="text-xs text-muted-foreground">{c.productCount} পণ্য</p>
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
            <DialogTitle>{form?.id ? "ক্যাম্পেইন এডিট" : "নতুন ক্যাম্পেইন"}</DialogTitle>
            <DialogDescription>
              ডিসকাউন্ট পণ্যের সেল প্রাইসের উপর প্রয়োগ হয়; চলমান অবস্থায় হোমপেজ ফ্ল্যাশ সেলে দেখা যায়।
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>নাম (ইংরেজি) *</Label>
                  <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Eid Flash Sale" />
                </div>
                <div className="space-y-1.5">
                  <Label>নাম (বাংলা)</Label>
                  <Input value={form.nameBn} onChange={(e) => setForm({ ...form, nameBn: e.target.value })} placeholder="ঈদ ফ্ল্যাশ সেল" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>স্লাগ *</Label>
                  <Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="eid-flash-sale" dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label>টাইপ</Label>
                  <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as FormState["type"] })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="FLASH_SALE">ফ্ল্যাশ সেল</SelectItem>
                      <SelectItem value="SEASONAL">সিজনাল</SelectItem>
                      <SelectItem value="REGULAR">রেগুলার</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>ডিসকাউন্ট টাইপ</Label>
                  <Select value={form.discountType} onValueChange={(v) => setForm({ ...form, discountType: v as FormState["discountType"] })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PERCENTAGE">পার্সেন্টেজ (%)</SelectItem>
                      <SelectItem value="FIXED">ফিক্সড (৳)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>পরিমাণ *</Label>
                  <Input type="number" min={1} value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: e.target.value })} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>শুরু *</Label>
                  <Input type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>শেষ *</Label>
                  <Input type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>পণ্য নির্বাচন ({form.productIds.length} নির্বাচিত) *</Label>
                <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-cream-200 p-2">
                  {productOptions.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-cream-50">
                      <Checkbox checked={form.productIds.includes(p.id)} onCheckedChange={() => toggleProduct(p.id)} />
                      <span className="truncate">{p.nameBn}</span>
                    </label>
                  ))}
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
            <DialogTitle>ক্যাম্পেইন ডিলিট?</DialogTitle>
            <DialogDescription>
              {deleteTarget?.name} — পণ্য লিংকসহ মুছে যাবে। শুধু বন্ধ করতে চাইলে &quot;বন্ধ&quot; বাটন ব্যবহার করুন।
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
