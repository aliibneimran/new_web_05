"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { ExternalLink, Loader2, Package, Pencil, Plus, Search, Tags, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deleteBrand, getBrandsForManager, saveBrand, type BrandManagerRow } from "@/lib/admin/actions/brands";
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
import { Textarea } from "@/components/ui/textarea";
import { ImageUploader, type UploadedImage } from "@/components/admin/image-uploader";

interface BrandFormState {
  id?: string;
  name: string;
  nameBn: string;
  slug: string;
  slugTouched: boolean;
  description: string;
  website: string;
  isActive: boolean;
  logos: UploadedImage[];
}

const EMPTY_FORM: BrandFormState = {
  name: "",
  nameBn: "",
  slug: "",
  slugTouched: false,
  description: "",
  website: "",
  isActive: true,
  logos: [],
};

export function BrandManager({ initialBrands, canWrite }: { initialBrands: BrandManagerRow[]; canWrite: boolean }) {
  const [brands, setBrands] = useState(initialBrands);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<BrandFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<BrandManagerRow | null>(null);
  const [saving, startSaving] = useTransition();
  const [deleting, startDeleting] = useTransition();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return brands;
    return brands.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        (b.nameBn ?? "").toLowerCase().includes(q) ||
        b.slug.includes(q)
    );
  }, [brands, search]);

  const refresh = () => {
    void getBrandsForManager().then((res) => {
      if (res.ok && res.brands) setBrands(res.brands);
      else if (res.error) toast.error(res.error);
    });
  };

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setDialogOpen(true);
  };

  const openEdit = (brand: BrandManagerRow) => {
    setForm({
      id: brand.id,
      name: brand.name,
      nameBn: brand.nameBn ?? "",
      slug: brand.slug,
      slugTouched: true,
      description: brand.description ?? "",
      website: brand.website ?? "",
      isActive: brand.isActive,
      logos: brand.logoUrl ? [{ id: "keep", url: brand.logoUrl, alt: brand.name }] : [],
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
      slug: form.slug || `${slugify(form.name) || "brand"}-${randomSlugSuffix()}`,
      description: form.description || null,
      logoUrl: form.logos[0]?.url ?? null,
      website: form.website || null,
      isActive: form.isActive,
    };
    startSaving(async () => {
      const res = await saveBrand(payload);
      if (res.ok) {
        toast.success(form.id ? "ব্র্যান্ড আপডেট হয়েছে।" : "নতুন ব্র্যান্ড তৈরি হয়েছে।");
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
      const res = await deleteBrand(deleteTarget.id);
      setDeleteTarget(null);
      if (res.ok) {
        toast.success("ব্র্যান্ড মুছে ফেলা হয়েছে।");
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
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ব্র্যান্ড খুঁজুন..." className="pl-8" />
        </div>
        {canWrite && (
          <Button
            onClick={() => {
              openCreate();
            }}
            className="ml-auto"
          >
            <Plus className="h-4 w-4" />
            নতুন ব্র্যান্ড
          </Button>
        )}
      </div>

      <Card className="border-cream-200">
        <CardContent className="p-4 sm:p-5">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {search ? "কোনো ব্র্যান্ড মেলেনি।" : "এখনো কোনো ব্র্যান্ড নেই — নতুন ব্র্যান্ড যোগ করুন।"}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((brand) => (
                <div key={brand.id} className="flex items-start gap-3 rounded-xl border border-cream-200 bg-cream-50/60 p-3">
                  {brand.logoUrl ? (
                    <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-cream-200 bg-white">
                      <Image src={brand.logoUrl} alt={brand.name} fill sizes="44px" className="object-contain p-1" />
                    </span>
                  ) : (
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-forest-100 text-forest-600">
                      <Tags className="h-5 w-5" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold">{brand.nameBn ?? brand.name}</p>
                      <Badge variant={brand.isActive ? "success" : "outline"} className="shrink-0 px-1.5 py-0 text-[10px]">
                        {brand.isActive ? "সক্রিয়" : "নিষ্ক্রিয়"}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-muted-foreground" dir="ltr">
                      {brand.nameBn ? brand.name : `/${brand.slug}`}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Package className="h-3 w-3" /> {brand.productCount} পণ্য
                      </span>
                      {brand.website && (
                        <a
                          href={brand.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-forest-700 hover:underline"
                          dir="ltr"
                        >
                          <ExternalLink className="h-3 w-3" /> ওয়েবসাইট
                        </a>
                      )}
                    </div>
                    {canWrite && (
                      <div className="mt-2 flex gap-1.5">
                        <Button variant="outline" size="sm" onClick={() => openEdit(brand)}>
                          <Pencil className="h-3 w-3" />
                          সম্পাদনা
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="border-terracotta-200 text-terracotta-700 hover:bg-terracotta-100"
                          onClick={() => setDeleteTarget(brand)}
                        >
                          <Trash2 className="h-3 w-3" />
                          মুছুন
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create/Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{form.id ? "ব্র্যান্ড সম্পাদনা" : "নতুন ব্র্যান্ড"}</DialogTitle>
            <DialogDescription>ব্র্যান্ড পণ্য কার্ড ও শপ ফিল্টারে দেখানো হয়।</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="brand-name">
                  নাম (ইংরেজি) <span className="text-terracotta-600">*</span>
                </Label>
                <Input
                  id="brand-name"
                  value={form.name}
                  onChange={(e) =>
                    setForm((p) => {
                      const next = { ...p, name: e.target.value };
                      if (!next.slugTouched) next.slug = slugify(next.name);
                      return next;
                    })
                  }
                  placeholder="Khati Bazar"
                />
                {fieldErrors.name && <p className="text-xs text-terracotta-600">{fieldErrors.name}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="brand-name-bn">নাম (বাংলা)</Label>
                <Input
                  id="brand-name-bn"
                  value={form.nameBn}
                  onChange={(e) => setForm((p) => ({ ...p, nameBn: e.target.value }))}
                  placeholder="খাঁটি বাজার"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="brand-slug">
                  স্লাগ (URL) <span className="text-terracotta-600">*</span>
                </Label>
                <Input
                  id="brand-slug"
                  dir="ltr"
                  value={form.slug}
                  onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value, slugTouched: true }))}
                  placeholder="khati-bazar"
                  className="font-mono text-xs"
                />
                {fieldErrors.slug && <p className="text-xs text-terracotta-600">{fieldErrors.slug}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="brand-site">ওয়েবসাইট</Label>
                <Input
                  id="brand-site"
                  dir="ltr"
                  value={form.website}
                  onChange={(e) => setForm((p) => ({ ...p, website: e.target.value }))}
                  placeholder="https://example.com"
                />
                {fieldErrors.website && <p className="text-xs text-terracotta-600">{fieldErrors.website}</p>}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="brand-desc">বিবরণ</Label>
              <Textarea
                id="brand-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label>ব্র্যান্ড লোগো</Label>
              <ImageUploader
                value={form.logos}
                onChange={(logos) => setForm((p) => ({ ...p, logos }))}
                folder="brands"
                multiple={false}
                disabled={!canWrite}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-cream-200 px-3 py-2.5">
              <Label htmlFor="brand-active" className="text-sm font-normal">
                সক্রিয়
              </Label>
              <Switch
                id="brand-active"
                checked={form.isActive}
                onCheckedChange={(v) => setForm((p) => ({ ...p, isActive: v }))}
              />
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
            <DialogTitle>ব্র্যান্ড মুছবেন?</DialogTitle>
            <DialogDescription>
              <span className="font-semibold text-foreground">“{deleteTarget?.nameBn ?? deleteTarget?.name}”</span> মুছে
              ফেলা হবে। এটি ফিরিয়ে আনা যাবে না।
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
