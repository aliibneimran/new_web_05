"use client";

import { useMemo, useState, useTransition } from "react";
import { GripVertical, Loader2, Pencil, Plus, Search, SlidersHorizontal, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import {
  deleteAttribute,
  getAttributesForManager,
  saveAttribute,
  type AttributeManagerRow,
} from "@/lib/admin/actions/attributes";
import { slugify, randomSlugSuffix } from "@/lib/validations/catalog";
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
import { Switch } from "@/components/ui/switch";

interface AttributeValueRow {
  /** existing AttributeValue id (keep) or undefined (new) */
  id?: string;
  value: string;
  valueBn: string;
  sortOrder: number;
}

interface AttributeFormState {
  id?: string;
  name: string;
  nameBn: string;
  slug: string;
  slugTouched: boolean;
  isVariantOption: boolean;
  isFilterable: boolean;
  isRequired: boolean;
  sortOrder: string;
  values: AttributeValueRow[];
}

const EMPTY_FORM: AttributeFormState = {
  name: "",
  nameBn: "",
  slug: "",
  slugTouched: false,
  isVariantOption: true,
  isFilterable: true,
  isRequired: false,
  sortOrder: "0",
  values: [],
};

export function AttributeManager({
  initialAttributes,
  canWrite,
}: {
  initialAttributes: AttributeManagerRow[];
  canWrite: boolean;
}) {
  const [attributes, setAttributes] = useState(initialAttributes);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<AttributeFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<AttributeManagerRow | null>(null);
  const [saving, startSaving] = useTransition();
  const [deleting, startDeleting] = useTransition();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return attributes;
    return attributes.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        (a.nameBn ?? "").toLowerCase().includes(q) ||
        a.slug.includes(q) ||
        a.values.some((v) => v.value.toLowerCase().includes(q))
    );
  }, [attributes, search]);

  const refresh = () => {
    void getAttributesForManager().then((res) => {
      if (res.ok && res.attributes) setAttributes(res.attributes);
      else if (res.error) toast.error(res.error);
    });
  };

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setDialogOpen(true);
  };

  const openEdit = (attribute: AttributeManagerRow) => {
    setForm({
      id: attribute.id,
      name: attribute.name,
      nameBn: attribute.nameBn ?? "",
      slug: attribute.slug,
      slugTouched: true,
      isVariantOption: attribute.isVariantOption,
      isFilterable: attribute.isFilterable,
      isRequired: attribute.isRequired,
      sortOrder: String(attribute.sortOrder),
      values: attribute.values.map((v) => ({
        id: v.id,
        value: v.value,
        valueBn: v.valueBn ?? "",
        sortOrder: v.sortOrder,
      })),
    });
    setFieldErrors({});
    setDialogOpen(true);
  };

  const submit = () => {
    if (!canWrite) return;
    setFieldErrors({});
    const payload = {
      id: form.id,
      name: form.name,
      nameBn: form.nameBn || null,
      slug: form.slug || `${slugify(form.name) || "attribute"}-${randomSlugSuffix()}`,
      isVariantOption: form.isVariantOption,
      isFilterable: form.isFilterable,
      isRequired: form.isRequired,
      sortOrder: Number(form.sortOrder) || 0,
      values: form.values
        .filter((v) => v.value.trim())
        .map((v, i) => ({
          id: v.id,
          value: v.value.trim(),
          valueBn: v.valueBn.trim() || null,
          sortOrder: i,
        })),
    };
    startSaving(async () => {
      const res = await saveAttribute(payload);
      if (res.ok) {
        toast.success(form.id ? "অ্যাট্রিবিউট আপডেট হয়েছে।" : "নতুন অ্যাট্রিবিউট তৈরি হয়েছে।");
        setDialogOpen(false);
        refresh();
      } else {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        toast.error(res.error ?? "সেভ করা যায়নি।");
      }
    });
  };

  const confirmDelete = () => {
    if (!deleteTarget || !canWrite) return;
    startDeleting(async () => {
      const res = await deleteAttribute(deleteTarget.id);
      setDeleteTarget(null);
      if (res.ok) {
        toast.success("অ্যাট্রিবিউট মুছে ফেলা হয়েছে।");
        refresh();
      } else {
        toast.error(res.error ?? "মুছতে ব্যর্থ।");
      }
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="অ্যাট্রিবিউট বা ভ্যালু খুঁজুন..." className="pl-8" />
        </div>
        {canWrite && (
          <Button onClick={openCreate} className="ml-auto">
            <Plus className="h-4 w-4" />
            নতুন অ্যাট্রিবিউট
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {filtered.length === 0 ? (
          <Card className="border-cream-200 lg:col-span-2 xl:col-span-3">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              {search ? "কোনো অ্যাট্রিবিউট মেলেনি।" : "এখনো কোনো অ্যাট্রিবিউট নেই — যেমন Weight (ওজন), Packaging (প্যাকেজিং) তৈরি করুন।"}
            </CardContent>
          </Card>
        ) : (
          filtered.map((attribute) => (
            <Card key={attribute.id} className="border-cream-200">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">
                      {attribute.nameBn ?? attribute.name}
                      {attribute.nameBn && (
                        <span className="ml-1.5 text-xs font-normal text-muted-foreground">{attribute.name}</span>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted-foreground" dir="ltr">
                      /{attribute.slug}
                    </p>
                  </div>
                  {canWrite && (
                    <div className="flex shrink-0 gap-1">
                      <Button variant="outline" size="iconSm" title="সম্পাদনা" onClick={() => openEdit(attribute)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="iconSm"
                        title="মুছুন"
                        className="border-terracotta-200 text-terracotta-700 hover:bg-terracotta-100"
                        onClick={() => setDeleteTarget(attribute)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {attribute.isVariantOption && <Badge variant="success" className="text-[10px]">ভ্যারিয়েন্ট অপশন</Badge>}
                  {attribute.isFilterable && <Badge variant="secondary" className="text-[10px]">ফিল্টার</Badge>}
                  {attribute.isRequired && <Badge variant="warning" className="text-[10px]">আবশ্যক</Badge>}
                  <Badge variant="outline" className="text-[10px]">{attribute.productCount} পণ্যে ব্যবহৃত</Badge>
                </div>

                <div className="mt-3 space-y-1.5">
                  {attribute.values.length === 0 ? (
                    <p className="text-xs text-muted-foreground">কোনো ভ্যালু নেই</p>
                  ) : (
                    attribute.values.map((v) => (
                      <div key={v.id} className="flex items-center gap-2 rounded-lg bg-cream-50 px-2.5 py-1.5 text-[13px]">
                        <GripVertical className="h-3.5 w-3.5 shrink-0 text-cream-400" />
                        <span className="min-w-0 flex-1 truncate font-medium">{v.value}</span>
                        {v.valueBn && <span className="shrink-0 text-xs text-muted-foreground">{v.valueBn}</span>}
                        {v.variantUsage > 0 && (
                          <Badge variant="outline" className="shrink-0 px-1.5 text-[10px]" title="ভ্যারিয়েন্টে ব্যবহৃত">
                            {v.variantUsage}
                          </Badge>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Create/Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{form.id ? "অ্যাট্রিবিউট সম্পাদনা" : "নতুন অ্যাট্রিবিউট"}</DialogTitle>
            <DialogDescription>
              যেমন: Weight (ওজন) → 500gm / 1kg / 2kg। ভ্যারিয়েন্ট অপশন চালু থাকলে এই ভ্যালুগুলো দিয়ে
              পণ্য ভ্যারিয়েন্ট ম্যাট্রিক্স তৈরি হবে।
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="attr-name">
                  নাম (ইংরেজি) <span className="text-terracotta-600">*</span>
                </Label>
                <Input
                  id="attr-name"
                  value={form.name}
                  onChange={(e) =>
                    setForm((p) => {
                      const next = { ...p, name: e.target.value };
                      if (!next.slugTouched) next.slug = slugify(next.name);
                      return next;
                    })
                  }
                  placeholder="Weight"
                />
                {fieldErrors.name && <p className="text-xs text-terracotta-600">{fieldErrors.name}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="attr-name-bn">নাম (বাংলা)</Label>
                <Input
                  id="attr-name-bn"
                  value={form.nameBn}
                  onChange={(e) => setForm((p) => ({ ...p, nameBn: e.target.value }))}
                  placeholder="ওজন"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="attr-slug">
                  স্লাগ <span className="text-terracotta-600">*</span>
                </Label>
                <Input
                  id="attr-slug"
                  dir="ltr"
                  value={form.slug}
                  onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value, slugTouched: true }))}
                  placeholder="weight"
                  className="font-mono text-xs"
                />
                {fieldErrors.slug && <p className="text-xs text-terracotta-600">{fieldErrors.slug}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="attr-order">সর্ট অর্ডার</Label>
                <Input
                  id="attr-order"
                  type="number"
                  min={0}
                  value={form.sortOrder}
                  onChange={(e) => setForm((p) => ({ ...p, sortOrder: e.target.value }))}
                  className="no-spinner"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex items-center justify-between rounded-lg border border-cream-200 px-3 py-2.5">
                <Label htmlFor="attr-variant" className="text-xs font-normal leading-tight">
                  ভ্যারিয়েন্ট অপশন
                </Label>
                <Switch
                  id="attr-variant"
                  checked={form.isVariantOption}
                  onCheckedChange={(v) => setForm((p) => ({ ...p, isVariantOption: v }))}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-cream-200 px-3 py-2.5">
                <Label htmlFor="attr-filter" className="text-xs font-normal leading-tight">
                  শপ ফিল্টারে দেখাও
                </Label>
                <Switch
                  id="attr-filter"
                  checked={form.isFilterable}
                  onCheckedChange={(v) => setForm((p) => ({ ...p, isFilterable: v }))}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-cream-200 px-3 py-2.5">
                <Label htmlFor="attr-required" className="text-xs font-normal leading-tight">
                  আবশ্যক
                </Label>
                <Switch
                  id="attr-required"
                  checked={form.isRequired}
                  onCheckedChange={(v) => setForm((p) => ({ ...p, isRequired: v }))}
                />
              </div>
            </div>

            {/* Values repeater */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>
                  ভ্যালুসমূহ <span className="text-terracotta-600">*</span>
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setForm((p) => ({ ...p, values: [...p.values, { value: "", valueBn: "", sortOrder: p.values.length }] }))}
                  disabled={!canWrite}
                >
                  <Plus className="h-3.5 w-3.5" />
                  ভ্যালু যোগ করুন
                </Button>
              </div>
              {fieldErrors.values && <p className="text-xs text-terracotta-600">{fieldErrors.values}</p>}
              {form.values.length === 0 ? (
                <p className="rounded-lg border border-dashed border-cream-300 bg-cream-50/60 px-3 py-3 text-center text-xs text-muted-foreground">
                  যেমন: 500gm, 1kg, 2kg — প্রতিটি ভ্যালু আলাদা সারিতে
                </p>
              ) : (
                <div className="space-y-2">
                  {form.values.map((v, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <span className="w-6 text-center text-xs text-muted-foreground">{index + 1}.</span>
                      <Input
                        value={v.value}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            values: p.values.map((row, i) => (i === index ? { ...row, value: e.target.value } : row)),
                          }))
                        }
                        placeholder="ভ্যালু (1kg)"
                        className="flex-1"
                      />
                      <Input
                        value={v.valueBn}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            values: p.values.map((row, i) => (i === index ? { ...row, valueBn: e.target.value } : row)),
                          }))
                        }
                        placeholder="বাংলা (১ কেজি)"
                        className="flex-1"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="iconSm"
                        className="shrink-0 border-terracotta-200 text-terracotta-700 hover:bg-terracotta-100"
                        title="ভ্যালু মুছুন"
                        onClick={() =>
                          setForm((p) => ({ ...p, values: p.values.filter((_, i) => i !== index) }))
                        }
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              বাতিল
            </Button>
            <Button onClick={submit} disabled={saving || !canWrite}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {form.id ? "আপডেট করুন" : "তৈরি করুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>অ্যাট্রিবিউট মুছবেন?</DialogTitle>
            <DialogDescription>
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                <SlidersHorizontal className="h-4 w-4" />
                {deleteTarget?.nameBn ?? deleteTarget?.name}
              </span>{" "}
              ও এর সব ভ্যালু মুছে ফেলা হবে।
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
