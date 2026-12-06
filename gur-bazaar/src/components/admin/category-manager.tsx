"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { FolderTree, Loader2, Package, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deleteCategory, getCategoriesForManager, saveCategory, type MutationResult } from "@/lib/admin/actions/categories";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ImageUploader, type UploadedImage } from "@/components/admin/image-uploader";

/* ─────────────────────────────── types ─────────────────────────────── */

export interface CategoryChildRow {
  id: string;
  parentId: string | null;
  name: string;
  nameBn: string | null;
  slug: string;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
}

export interface CategoryParentRow {
  id: string;
  parentId: string | null;
  name: string;
  nameBn: string | null;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
  metaTitle: string | null;
  metaDescription: string | null;
  productCount: number;
  children: CategoryChildRow[];
}

export interface CategoryManagerProps {
  initialCategories: CategoryParentRow[];
  canWrite: boolean;
}

/* ─────────────────────────────── form state ─────────────────────────────── */

interface CategoryFormState {
  id?: string;
  name: string;
  nameBn: string;
  slug: string;
  slugTouched: boolean;
  parentId: string; // "" = top level
  description: string;
  sortOrder: string;
  isActive: boolean;
  metaTitle: string;
  metaDescription: string;
  images: UploadedImage[];
}

const EMPTY_FORM: CategoryFormState = {
  name: "",
  nameBn: "",
  slug: "",
  slugTouched: false,
  parentId: "",
  description: "",
  sortOrder: "0",
  isActive: true,
  metaTitle: "",
  metaDescription: "",
  images: [],
};

/* ─────────────────────────────── component ─────────────────────────────── */

export function CategoryManager({ initialCategories, canWrite }: CategoryManagerProps) {
  const [categories, setCategories] = useState(initialCategories);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const [deleting, startDeleting] = useTransition();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories
      .map((parent) => {
        const parentHit =
          parent.name.toLowerCase().includes(q) ||
          (parent.nameBn ?? "").toLowerCase().includes(q) ||
          parent.slug.includes(q);
        const children = parent.children.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.nameBn ?? "").toLowerCase().includes(q) ||
            c.slug.includes(q)
        );
        if (parentHit) return { ...parent, children: parent.children };
        if (children.length > 0) return { ...parent, children };
        return null;
      })
      .filter((row): row is CategoryParentRow => row !== null);
  }, [categories, search]);

  const refresh = () => {
    void getCategoriesForManager().then((res) => {
      if (res.ok && res.categories) setCategories(res.categories as CategoryParentRow[]);
      else if (res.error) toast.error(res.error);
    });
  };

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setDialogOpen(true);
  };

  const openEdit = (row: CategoryParentRow | CategoryChildRow) => {
    const isParent = row.parentId === null;
    const parentRow = row as CategoryParentRow;
    setForm({
      id: row.id,
      name: row.name,
      nameBn: row.nameBn ?? "",
      slug: row.slug,
      slugTouched: true,
      parentId: isParent ? "" : (row.parentId ?? ""),
      description: ("description" in row && row.description) || "",
      sortOrder: String(row.sortOrder ?? 0),
      isActive: row.isActive,
      metaTitle: isParent ? parentRow.metaTitle ?? "" : "",
      metaDescription: isParent ? parentRow.metaDescription ?? "" : "",
      images: row.imageUrl ? [{ id: "keep", url: row.imageUrl, alt: row.nameBn ?? row.name }] : [],
    });
    setFieldErrors({});
    setDialogOpen(true);
  };

  const setNameFields = (updates: Partial<CategoryFormState>) => {
    setForm((prev) => {
      const next = { ...prev, ...updates };
      if (!next.slugTouched) {
        const generated = slugify(next.name) || slugify(next.nameBn);
        next.slug = generated ? `${generated}` : "";
      }
      return next;
    });
  };

  const submit = () => {
    if (!canWrite) return;
    setFieldErrors({});
    const payload = {
      id: form.id,
      name: form.name,
      nameBn: form.nameBn,
      slug: form.slug || `${slugify(form.name) || "category"}-${randomSlugSuffix()}`,
      parentId: form.parentId || null,
      description: form.description || null,
      imageUrl: form.images[0]?.url ?? null,
      icon: null,
      sortOrder: Number(form.sortOrder) || 0,
      isActive: form.isActive,
      metaTitle: form.metaTitle || null,
      metaDescription: form.metaDescription || null,
    };
    startSaving(async () => {
      const res: MutationResult = await saveCategory(payload);
      if (res.ok) {
        toast.success(form.id ? "ক্যাটাগরি আপডেট হয়েছে।" : "নতুন ক্যাটাগরি তৈরি হয়েছে।");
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
      const res = await deleteCategory(deleteTarget.id);
      if (res.ok) {
        toast.success("ক্যাটাগরি মুছে ফেলা হয়েছে।");
        setDeleteTarget(null);
        refresh();
      } else {
        toast.error(res.error ?? "মুছতে ব্যর্থ।");
        setDeleteTarget(null);
      }
    });
  };

  const renderRow = (row: CategoryParentRow | CategoryChildRow, isChild: boolean) => {
    const count = row.productCount;
    return (
      <div
        key={row.id}
        className={`flex flex-col gap-3 border-b border-cream-100 py-3 last:border-0 sm:flex-row sm:items-center ${
          isChild ? "sm:pl-10" : ""
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {isChild ? (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-cream-100 text-cream-700">
              <FolderTree className="h-4 w-4" />
            </span>
          ) : row.imageUrl ? (
            <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-cream-200">
              <Image src={row.imageUrl} alt={row.name} fill sizes="40px" className="object-cover" />
            </span>
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-forest-100 text-forest-600">
              <FolderTree className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {row.nameBn ?? row.name}
              {row.nameBn && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{row.name}</span>}
            </p>
            <p className="truncate text-xs text-muted-foreground" dir="ltr">
              /{row.slug}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <Badge variant={row.isActive ? "success" : "outline"} className="shrink-0">
            {row.isActive ? "সক্রিয়" : "নিষ্ক্রিয়"}
          </Badge>
          <Badge variant="secondary" className="shrink-0">
            <Package className="h-3 w-3" />
            {count} পণ্য
          </Badge>
          {canWrite && (
            <div className="ml-auto flex gap-1.5">
              <Button variant="outline" size="iconSm" title="সম্পাদনা" onClick={() => openEdit(row)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="iconSm"
                title="মুছে ফেলুন"
                className="border-terracotta-200 text-terracotta-700 hover:bg-terracotta-100"
                onClick={() => setDeleteTarget({ id: row.id, label: row.nameBn ?? row.name })}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ক্যাটাগরি খুঁজুন..."
            className="pl-8"
          />
        </div>
        {canWrite && (
          <Button onClick={openCreate} className="ml-auto">
            <Plus className="h-4 w-4" />
            নতুন ক্যাটাগরি
          </Button>
        )}
      </div>

      {/* List */}
      <Card className="border-cream-200">
        <CardContent className="p-4 sm:p-5">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {search ? "কোনো ক্যাটাগরি মেলেনি।" : "এখনো কোনো ক্যাটাগরি নেই — নতুন ক্যাটাগরি তৈরি করুন।"}
            </p>
          ) : (
            filtered.map((parent) => (
              <div key={parent.id} className="mb-2 last:mb-0">
                {renderRow(parent, false)}
                {parent.children.map((child) => renderRow(child, true))}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Create/Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{form.id ? "ক্যাটাগরি সম্পাদনা" : "নতুন ক্যাটাগরি"}</DialogTitle>
            <DialogDescription>
              ক্যাটাগরি স্টোরফ্রন্ট নেভিগেশন ও ফিল্টারে ব্যবহার হয়। সর্বোচ্চ ২ স্তর (প্যারেন্ট → সাব)।
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cat-name">
                  নাম (ইংরেজি) <span className="text-terracotta-600">*</span>
                </Label>
                <Input
                  id="cat-name"
                  value={form.name}
                  onChange={(e) => setNameFields({ name: e.target.value })}
                  placeholder="Date Palm Jaggery"
                />
                {fieldErrors.name && <p className="text-xs text-terracotta-600">{fieldErrors.name}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cat-name-bn">
                  নাম (বাংলা) <span className="text-terracotta-600">*</span>
                </Label>
                <Input
                  id="cat-name-bn"
                  value={form.nameBn}
                  onChange={(e) => setNameFields({ nameBn: e.target.value })}
                  placeholder="খেজুরের গুড়"
                />
                {fieldErrors.nameBn && <p className="text-xs text-terracotta-600">{fieldErrors.nameBn}</p>}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cat-slug">
                  স্লাগ (URL) <span className="text-terracotta-600">*</span>
                </Label>
                <Input
                  id="cat-slug"
                  dir="ltr"
                  value={form.slug}
                  onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value, slugTouched: true }))}
                  placeholder="khejurer-gur"
                  className="font-mono text-xs"
                />
                {fieldErrors.slug && <p className="text-xs text-terracotta-600">{fieldErrors.slug}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>প্যারেন্ট ক্যাটাগরি</Label>
                <Select
                  value={form.parentId || "top"}
                  onValueChange={(v) => setForm((p) => ({ ...p, parentId: v === "top" ? "" : v }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="সিলেক্ট করুন" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="top">— টপ লেভেল —</SelectItem>
                    {categories
                      .filter((c) => c.id !== form.id)
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.nameBn ?? c.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                {fieldErrors.parentId && <p className="text-xs text-terracotta-600">{fieldErrors.parentId}</p>}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-desc">বিবরণ</Label>
              <Textarea
                id="cat-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="ক্যাটাগরি সম্পর্কে সংক্ষিপ্ত বিবরণ..."
              />
            </div>

            <div className="space-y-1.5">
              <Label>ক্যাটাগরি ইমেজ</Label>
              <ImageUploader
                value={form.images}
                onChange={(images) => setForm((p) => ({ ...p, images }))}
                folder="categories"
                multiple={false}
                aspect="banner"
                disabled={!canWrite}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cat-order">সর্ট অর্ডার</Label>
                <Input
                  id="cat-order"
                  type="number"
                  min={0}
                  value={form.sortOrder}
                  onChange={(e) => setForm((p) => ({ ...p, sortOrder: e.target.value }))}
                  className="no-spinner"
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-cream-200 px-3 py-2.5">
                <Label htmlFor="cat-active" className="text-sm font-normal">
                  সক্রিয় (স্টোরফ্রন্টে দৃশ্যমান)
                </Label>
                <Switch
                  id="cat-active"
                  checked={form.isActive}
                  onCheckedChange={(v) => setForm((p) => ({ ...p, isActive: v }))}
                />
              </div>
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
            <DialogTitle>ক্যাটাগরি মুছবেন?</DialogTitle>
            <DialogDescription>
              <span className="font-semibold text-foreground">“{deleteTarget?.label}”</span> মুছে ফেলা হবে।
              এটি ফিরিয়ে আনা যাবে না।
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
