"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  FileText,
  Images,
  LayoutTemplate,
  Loader2,
  Package,
  Save,
  SlidersHorizontal,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { saveProduct, type MutationResult } from "@/lib/admin/actions/products";
import type { ProductEditData, AttributeOption } from "@/lib/admin/queries";
import { normalizeLandingContent, type LandingContent } from "@/lib/landing-content";
import { slugify, randomSlugSuffix } from "@/lib/validations/catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ImageUploader, type UploadedImage } from "@/components/admin/image-uploader";
import { VariantEditor, type VariantRow } from "@/components/admin/product/variant-editor";
import { LandingBuilder } from "@/components/admin/product/landing-builder";
import { cn } from "@/lib/utils";

/* ─────────────────────────────── types ─────────────────────────────── */

interface ProductFormProps {
  categories: { id: string; label: string; slug: string }[];
  brands: { id: string; label: string; name: string }[];
  attributes: AttributeOption[];
  initial: ProductEditData | null;
  canWrite: boolean;
}

const UNIT_OPTIONS = [
  { value: "pcs", labelBn: "পিস" },
  { value: "kg", labelBn: "কেজি" },
  { value: "gm", labelBn: "গ্রাম" },
  { value: "litre", labelBn: "লিটার" },
  { value: "jar", labelBn: "জার" },
  { value: "pack", labelBn: "প্যাক" },
];

function num(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed.replace(/,/g, ""));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function intOrZero(value: string): number {
  const parsed = num(value);
  return parsed === null ? 0 : Math.round(parsed);
}

function errorText(errors: Record<string, string>, key: string): string | undefined {
  return errors[key];
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs font-medium text-terracotta-600">{message}</p>;
}

/* ─────────────────────────────── component ─────────────────────────────── */

export function ProductForm({ categories, brands, attributes, initial, canWrite }: ProductFormProps) {
  const router = useRouter();
  const isEdit = Boolean(initial?.id);

  const [name, setName] = useState(initial?.name ?? "");
  const [nameBn, setNameBn] = useState(initial?.nameBn ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(isEdit);
  const [sku, setSku] = useState(initial?.sku ?? "");
  const [type, setType] = useState<"SIMPLE" | "VARIABLE">(initial?.type ?? "SIMPLE");
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  const [brandId, setBrandId] = useState(initial?.brandId ?? "");
  const [unit, setUnit] = useState(initial?.unit ?? "pcs");
  const [shortDescription, setShortDescription] = useState(initial?.shortDescription ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [regularPrice, setRegularPrice] = useState(initial?.regularPrice ? String(initial.regularPrice) : "");
  const [salePrice, setSalePrice] = useState(initial?.salePrice != null ? String(initial.salePrice) : "");
  const [costPrice, setCostPrice] = useState(initial?.costPrice != null ? String(initial.costPrice) : "");
  const [stockQty, setStockQty] = useState(initial ? String(initial.stockQty) : "");
  const [lowStockThreshold, setLowStockThreshold] = useState(String(initial?.lowStockThreshold ?? 5));
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [isFeatured, setIsFeatured] = useState(initial?.isFeatured ?? false);
  const [isBestSeller, setIsBestSeller] = useState(initial?.isBestSeller ?? false);
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [metaTitle, setMetaTitle] = useState(initial?.metaTitle ?? "");
  const [metaDescription, setMetaDescription] = useState(initial?.metaDescription ?? "");

  const [images, setImages] = useState<UploadedImage[]>(
    initial?.images.map((img) => ({ id: img.id, url: img.url, alt: img.alt, isPrimary: img.isPrimary, sortOrder: img.sortOrder })) ?? []
  );

  const [selectedAttributeIds, setSelectedAttributeIds] = useState<string[]>(
    initial?.attributes.map((a) => a.attributeId) ?? []
  );
  const [selectedValues, setSelectedValues] = useState<Record<string, string[]>>({});
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [initializedVariants, setInitializedVariants] = useState(!initial);

  const [landing, setLanding] = useState<LandingContent>(
    initial?.landingContent
      ? normalizeLandingContent(initial.landingContent)
      : normalizeLandingContent(null)
  );

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, startSaving] = useTransition();

  // Hydrate selected values + variant rows from edit data (once attributes load)
  useEffect(() => {
    if (initializedVariants || !initial || attributes.length === 0) return;
    const valueIdMap = new Map<string, { attributeId: string; value: string; valueBn: string | null }>();
    for (const attr of attributes) {
      for (const v of attr.values) {
        valueIdMap.set(v.id, { attributeId: attr.id, value: v.value, valueBn: v.valueBn });
      }
    }

    const nextSelected: Record<string, string[]> = {};
    for (const variant of initial.variants) {
      for (const valueId of variant.attributeValueIds) {
        const meta = valueIdMap.get(valueId);
        if (!meta) continue;
        nextSelected[meta.attributeId] = [...(nextSelected[meta.attributeId] ?? []), valueId];
      }
    }
    setSelectedValues(nextSelected);

    setVariants(
      initial.variants.map((v) => ({
        key: [...v.attributeValueIds].sort().join("|"),
        attributeValueIds: [...v.attributeValueIds].sort(),
        sku: v.sku,
        title: v.title,
        regularPrice: String(v.regularPrice),
        salePrice: v.salePrice != null ? String(v.salePrice) : "",
        costPrice: v.costPrice != null ? String(v.costPrice) : "",
        stockQty: String(v.stockQty),
        lowStockThreshold: String(v.lowStockThreshold),
        imageUrl: v.imageUrl,
        isDefault: v.isDefault,
      }))
    );
    setInitializedVariants(true);
  }, [initial, attributes, initializedVariants]);

  /* Auto-slug */
  const updateName = (value: string) => {
    setName(value);
    if (!slugTouched) {
      const generated = slugify(value) || slugify(nameBn);
      setSlug(generated || "");
    }
  };

  /* Tag chips */
  const addTag = () => {
    const t = tagInput.trim();
    if (!t) return;
    if (tags.includes(t)) {
      setTagInput("");
      return;
    }
    if (tags.length >= 10) {
      toast.error("সর্বোচ্চ ১০টি ট্যাগ যোগ করা যায়।");
      return;
    }
    setTags([...tags, t]);
    setTagInput("");
  };

  /* Variant attribute/value handlers */
  const toggleAttribute = (attributeId: string) => {
    setSelectedAttributeIds((prev) => {
      if (prev.includes(attributeId)) {
        setSelectedValues((vals) => {
          const next = { ...vals };
          delete next[attributeId];
          return next;
        });
        return prev.filter((id) => id !== attributeId);
      }
      if (prev.length >= 4) {
        toast.error("সর্বোচ্চ ৪টি অ্যাট্রিবিউট নির্বাচন করা যায়।");
        return prev;
      }
      return [...prev, attributeId];
    });
  };

  const toggleValue = (attributeId: string, valueId: string) => {
    setSelectedValues((prev) => {
      const current = prev[attributeId] ?? [];
      return {
        ...prev,
        [attributeId]: current.includes(valueId) ? current.filter((id) => id !== valueId) : [...current, valueId],
      };
    });
  };

  const selectedAttributes = useMemo(
    () => attributes.filter((a) => selectedAttributeIds.includes(a.id)),
    [attributes, selectedAttributeIds]
  );

  /* Build & submit payload */
  const submit = () => {
    if (!canWrite) return;
    setFieldErrors({});

    if (type === "VARIABLE" && variants.length === 0) {
      toast.error("ভ্যারিয়েবল পণ্যে অন্তত একটি ভ্যারিয়েন্ট তৈরি করুন।");
      return;
    }

    const payload = {
      id: initial?.id,
      name: name.trim(),
      nameBn: nameBn.trim(),
      slug: slug.trim() || `${slugify(name) || "product"}-${randomSlugSuffix()}`,
      sku: sku.trim() || null,
      type,
      categoryId,
      brandId: brandId || null,
      unit,
      shortDescription: shortDescription.trim() || null,
      description: description.trim() || null,
      regularPrice: num(regularPrice) ?? 0,
      salePrice: num(salePrice),
      costPrice: num(costPrice),
      stockQty: intOrZero(stockQty),
      lowStockThreshold: intOrZero(lowStockThreshold),
      isActive,
      isFeatured,
      isBestSeller,
      tags,
      metaTitle: metaTitle.trim() || null,
      metaDescription: metaDescription.trim() || null,
      landingContent: landing,
      images: images.map((img, i) => ({
        id: img.id && img.id !== "keep" ? img.id : undefined,
        url: img.url,
        alt: img.alt ?? null,
        isPrimary: Boolean(img.isPrimary) || i === 0,
        sortOrder: i,
      })),
      attributeIds: type === "VARIABLE" ? selectedAttributeIds : [],
      variants:
        type === "VARIABLE"
          ? variants.map((v) => ({
              key: v.key,
              attributeValueIds: v.attributeValueIds,
              sku: v.sku.trim(),
              title: v.title.trim(),
              regularPrice: num(v.regularPrice) ?? 0,
              salePrice: num(v.salePrice),
              costPrice: num(v.costPrice),
              stockQty: intOrZero(v.stockQty),
              lowStockThreshold: intOrZero(v.lowStockThreshold),
              imageUrl: v.imageUrl,
              isDefault: v.isDefault,
              isActive: true,
            }))
          : [],
    };

    startSaving(async () => {
      const res: MutationResult = await saveProduct(payload);
      if (res.ok) {
        toast.success(isEdit ? "পণ্য আপডেট হয়েছে।" : "নতুন পণ্য তৈরি হয়েছে।");
        router.push("/admin/products");
        router.refresh();
      } else {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        toast.error(res.error ?? "সেভ করা যায়নি।");
      }
    });
  };

  const totalStockDisplay =
    type === "VARIABLE"
      ? variants.reduce((sum, v) => sum + (Number(v.stockQty) || 0), 0)
      : intOrZero(stockQty);

  return (
    <div className="space-y-4 pb-24">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" asChild>
            <Link href="/admin/products" aria-label="তালিকায় ফিরুন">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h2 className="text-lg font-bold sm:text-xl">
              {isEdit ? "পণ্য সম্পাদনা" : "নতুন পণ্য"}
              {isEdit && <span className="ml-2 text-sm font-normal text-muted-foreground">{initial?.nameBn}</span>}
            </h2>
            {isEdit && (
              <p className="text-xs text-muted-foreground" dir="ltr">
                /product/{initial?.slug}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {type === "VARIABLE" && variants.length > 0 && (
            <Badge variant="secondary">
              {variants.length} SKU · স্টক {totalStockDisplay}
            </Badge>
          )}
          <Badge variant={isActive ? "success" : "outline"}>{isActive ? "সক্রিয়" : "নিষ্ক্রিয়"}</Badge>
        </div>
      </div>

      <Tabs defaultValue="general" className="space-y-4">
        <TabsList className="h-auto flex-wrap justify-start gap-1 bg-cream-100 p-1">
          <TabsTrigger value="general" className="gap-1.5">
            <Package className="h-3.5 w-3.5" />
            সাধারণ তথ্য
          </TabsTrigger>
          <TabsTrigger value="images" className="gap-1.5">
            <Images className="h-3.5 w-3.5" />
            ইমেজ
            {images.length > 0 && <span className="text-[10px] text-muted-foreground">({images.length})</span>}
          </TabsTrigger>
          <TabsTrigger value="variants" className="gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            ভ্যারিয়েন্ট ও প্রাইসিং
          </TabsTrigger>
          <TabsTrigger value="landing" className="gap-1.5">
            <LayoutTemplate className="h-3.5 w-3.5" />
            ল্যান্ডিং কনটেন্ট
          </TabsTrigger>
          <TabsTrigger value="seo" className="gap-1.5">
            <FileText className="h-3.5 w-3.5" />
            SEO
          </TabsTrigger>
        </TabsList>

        {/* ── General ── */}
        <TabsContent value="general" className="space-y-4">
          <div className="rounded-xl border border-cream-200 bg-card p-4 sm:p-5">
            <div className="grid gap-4">
              {/* Type selector */}
              <div className="grid gap-3 sm:grid-cols-2">
                {(["SIMPLE", "VARIABLE"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    disabled={isEdit}
                    onClick={() => setType(option)}
                    className={cn(
                      "rounded-xl border p-3 text-left transition-colors",
                      type === option ? "border-forest-600 bg-forest-50 ring-1 ring-forest-300" : "border-cream-200 bg-card hover:border-forest-300",
                      isEdit && "cursor-not-allowed opacity-70"
                    )}
                  >
                    <p className="text-sm font-bold">{option === "SIMPLE" ? "সিম্পল পণ্য" : "ভ্যারিয়েবল পণ্য"}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {option === "SIMPLE"
                        ? "একটি প্রাইস ও স্টক — যেমন ১ লিটার ঘি"
                        : "ওজন/সাইজ ভিত্তিক আলাদা SKU — যেমন 500gm / 1kg / 2kg"}
                    </p>
                  </button>
                ))}
              </div>
              {isEdit && (
                <p className="text-xs text-muted-foreground">
                  পণ্য টাইপ তৈরির পর পরিবর্তন করা যায় না — অর্ডার রেফারেন্স সংরক্ষণের জন্য।
                </p>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="p-name-bn">
                    পণ্যের নাম (বাংলা) <span className="text-terracotta-600">*</span>
                  </Label>
                  <Input
                    id="p-name-bn"
                    value={nameBn}
                    onChange={(e) => setNameBn(e.target.value)}
                    placeholder="খেজুরের পাটালি গুড়"
                  />
                  <FieldError message={errorText(fieldErrors, "nameBn")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-name">
                    নাম (ইংরেজি) <span className="text-terracotta-600">*</span>
                  </Label>
                  <Input
                    id="p-name"
                    value={name}
                    onChange={(e) => updateName(e.target.value)}
                    placeholder="Date Palm Patali Jaggery"
                  />
                  <FieldError message={errorText(fieldErrors, "name")} />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="p-slug">
                    স্লাগ (URL) <span className="text-terracotta-600">*</span>
                  </Label>
                  <Input
                    id="p-slug"
                    dir="ltr"
                    value={slug}
                    onChange={(e) => {
                      setSlug(e.target.value);
                      setSlugTouched(true);
                    }}
                    placeholder="khejurer-patali-gur"
                    className="font-mono text-xs"
                  />
                  <FieldError message={errorText(fieldErrors, "slug")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-sku">বেস SKU</Label>
                  <Input
                    id="p-sku"
                    dir="ltr"
                    value={sku}
                    onChange={(e) => setSku(e.target.value.toUpperCase())}
                    placeholder="KB-GUR-PAT"
                    className="font-mono text-xs"
                  />
                  <FieldError message={errorText(fieldErrors, "sku")} />
                </div>
                <div className="space-y-1.5">
                  <Label>
                    ক্যাটাগরি <span className="text-terracotta-600">*</span>
                  </Label>
                  <Select value={categoryId || undefined} onValueChange={setCategoryId}>
                    <SelectTrigger>
                      <SelectValue placeholder="সিলেক্ট করুন" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError message={errorText(fieldErrors, "categoryId")} />
                </div>
                <div className="space-y-1.5">
                  <Label>ব্র্যান্ড</Label>
                  <Select value={brandId || "none"} onValueChange={(v) => setBrandId(v === "none" ? "" : v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="সিলেক্ট করুন" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">— নেই —</SelectItem>
                      {brands.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError message={errorText(fieldErrors, "brandId")} />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label>একক (Unit)</Label>
                  <Select value={unit} onValueChange={setUnit}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {UNIT_OPTIONS.map((u) => (
                        <SelectItem key={u.value} value={u.value}>
                          {u.labelBn} ({u.value})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-cream-200 px-3 py-2">
                  <Label htmlFor="p-active" className="text-sm font-normal">
                    সক্রিয়
                  </Label>
                  <Switch id="p-active" checked={isActive} onCheckedChange={setIsActive} disabled={!canWrite} />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-cream-200 px-3 py-2">
                  <Label htmlFor="p-featured" className="text-sm font-normal">
                    ফিচার্ড
                  </Label>
                  <Switch id="p-featured" checked={isFeatured} onCheckedChange={setIsFeatured} disabled={!canWrite} />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-cream-200 px-3 py-2">
                  <Label htmlFor="p-bestseller" className="text-sm font-normal">
                    বেস্ট সেলার
                  </Label>
                  <Switch
                    id="p-bestseller"
                    checked={isBestSeller}
                    onCheckedChange={setIsBestSeller}
                    disabled={!canWrite}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="p-short-desc">
                  সংক্ষিপ্ত বিবরণ <span className="text-xs font-normal text-muted-foreground">(কার্ড ও লিস্টিংয়ে দেখানো হয়)</span>
                </Label>
                <Textarea
                  id="p-short-desc"
                  rows={2}
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="শীতের ভোরে সংগৃহীত তাজা খেজুর রস থেকে তৈরি খাঁটি পাটালি গুড়..."
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="p-desc">
                  বিস্তারিত বিবরণ <span className="text-xs font-normal text-muted-foreground">(প্রোডাক্ট পেজে দেখানো হয়)</span>
                </Label>
                <Textarea
                  id="p-desc"
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="পণ্যের গল্প, সংগ্রহ পদ্ধতি, ব্যবহার ক্ষেত্র..."
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="p-tags">ট্যাগ</Label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {tags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="gap-1 py-1">
                      {tag}
                      <button
                        type="button"
                        onClick={() => setTags(tags.filter((t) => t !== tag))}
                        aria-label={`${tag} ট্যাগ মুছুন`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                  <Input
                    id="p-tags"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addTag();
                      }
                    }}
                    placeholder="ট্যাগ লিখে Enter চাপুন (শীতের পণ্য)"
                    className="w-full sm:w-72"
                    disabled={!canWrite}
                  />
                </div>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* ── Images ── */}
        <TabsContent value="images" className="space-y-4">
          <div className="rounded-xl border border-cream-200 bg-card p-4 sm:p-5">
            <p className="text-sm font-semibold">পণ্যের ইমেজসমূহ</p>
            <p className="mt-1 text-xs text-muted-foreground">
              প্রথম ইমেজটি কার্ড ও লিস্টিংয়ের কভার হিসেবে ব্যবহার হয়। তারার (★) চিহ্ন দিয়ে প্রধান ইমেজ নির্বাচন করুন।
            </p>
            <div className="mt-4">
              <ImageUploader
                value={images}
                onChange={setImages}
                folder="products"
                scope={initial?.id}
                multiple
                max={12}
                showAlt
                showPrimary
                disabled={!canWrite}
              />
            </div>
          </div>
        </TabsContent>

        {/* ── Variants & pricing ── */}
        <TabsContent value="variants" className="space-y-4">
          {type === "SIMPLE" ? (
            <div className="rounded-xl border border-cream-200 bg-card p-4 sm:p-5">
              <p className="text-sm font-semibold">সিম্পল পণ্যের প্রাইসিং ও স্টক</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-1.5">
                  <Label htmlFor="p-regular">
                    রেগুলার প্রাইস (৳) <span className="text-terracotta-600">*</span>
                  </Label>
                  <Input
                    id="p-regular"
                    value={regularPrice}
                    onChange={(e) => setRegularPrice(e.target.value)}
                    inputMode="decimal"
                    className="no-spinner"
                    disabled={!canWrite}
                  />
                  <FieldError message={errorText(fieldErrors, "regularPrice")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-sale">সেল প্রাইস (৳)</Label>
                  <Input
                    id="p-sale"
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    inputMode="decimal"
                    className="no-spinner"
                    disabled={!canWrite}
                  />
                  <FieldError message={errorText(fieldErrors, "salePrice")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-cost">কস্ট প্রাইস (৳)</Label>
                  <Input
                    id="p-cost"
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    inputMode="decimal"
                    className="no-spinner"
                    disabled={!canWrite}
                  />
                  <p className="text-[11px] text-muted-foreground">প্রফিট রিপোর্টের জন্য</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-stock">
                    স্টক পরিমাণ <span className="text-terracotta-600">*</span>
                  </Label>
                  <Input
                    id="p-stock"
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    inputMode="numeric"
                    className="no-spinner"
                    disabled={!canWrite}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-threshold">লো-স্টক সীমা</Label>
                  <Input
                    id="p-threshold"
                    value={lowStockThreshold}
                    onChange={(e) => setLowStockThreshold(e.target.value)}
                    inputMode="numeric"
                    className="no-spinner"
                    disabled={!canWrite}
                  />
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-cream-200 bg-card p-4 sm:p-5">
                <p className="text-sm font-semibold">ভ্যারিয়েন্ট অ্যাট্রিবিউট</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  কোন কোন অ্যাট্রিবিউট দিয়ে ভ্যারিয়েন্ট হবে সিলেক্ট করুন — যেমন Weight (ওজন)। ভ্যালুসমূহ
                  /admin/attributes পেজ থেকে আসে।
                </p>
                <FieldError message={errorText(fieldErrors, "attributeIds")} />
                <div className="mt-3 flex flex-wrap gap-2">
                  {attributes.map((attr) => {
                    const active = selectedAttributeIds.includes(attr.id);
                    return (
                      <button
                        key={attr.id}
                        type="button"
                        disabled={!canWrite}
                        onClick={() => toggleAttribute(attr.id)}
                        className={cn(
                          "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                          active
                            ? "border-forest-600 bg-forest-600 text-white"
                            : "border-cream-300 bg-card hover:border-forest-400"
                        )}
                      >
                        {attr.nameBn ?? attr.name}
                        {attr.nameBn && <span className="ml-1 text-[11px] opacity-75">{attr.name}</span>}
                        <span className="ml-1.5 text-[10px] opacity-70">({attr.values.length} ভ্যালু)</span>
                      </button>
                    );
                  })}
                  {attributes.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      কোনো ভ্যারিয়েন্ট অ্যাট্রিবিউট নেই — আগে{" "}
                      <Link href="/admin/attributes" className="text-forest-700 underline">
                        অ্যাট্রিবিউট পেজ
                      </Link>
                      এ যোগ করুন।
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-cream-200 bg-card p-4 sm:p-5">
                <p className="text-sm font-semibold">ভ্যারিয়েন্ট ম্যাট্রিক্স</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  একই কম্বিনেশন আবার জেনারেট করলে আগের প্রাইস/স্টক এডিট অপরিবর্তিত থাকে।
                </p>
                <FieldError message={errorText(fieldErrors, "variants")} />
                <div className="mt-4">
                  <VariantEditor
                    selectedAttributes={selectedAttributes}
                    selectedValues={selectedValues}
                    onToggleValue={toggleValue}
                    variants={variants}
                    onVariantsChange={setVariants}
                    baseSku={sku || slugify(name)}
                    disabled={!canWrite}
                  />
                </div>
              </div>
            </>
          )}
        </TabsContent>

        {/* ── Landing content ── */}
        <TabsContent value="landing">
          <div className="rounded-xl border border-cream-200 bg-card p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold">ল্যান্ডিং পেজ কনটেন্ট বিল্ডার</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  এই সেকশনগুলো কাঠামোবদ্ধ JSON হিসেবে পণ্যে সেভ হয় এবং স্টোরফ্রন্ট ল্যান্ডিং পেজে রেন্ডার হয়।
                </p>
              </div>
              <Wand2 className="h-4 w-4 text-forest-600" />
            </div>
            <LandingBuilder value={landing} onChange={setLanding} disabled={!canWrite} />
          </div>
        </TabsContent>

        {/* ── SEO ── */}
        <TabsContent value="seo">
          <div className="rounded-xl border border-cream-200 bg-card p-4 sm:p-5">
            <div className="grid gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="p-meta-title">Meta টাইটেল</Label>
                <Input
                  id="p-meta-title"
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  placeholder="খেজুরের পাটালি গুড় | খাঁটি বাজার"
                  disabled={!canWrite}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-meta-desc">Meta বিবরণ</Label>
                <Textarea
                  id="p-meta-desc"
                  rows={3}
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  placeholder="১০০% খাঁটি খেজুরের পাটালি গুড় — চিনি মিশ্রণ মুক্ত। সারা বাংলাদেশে হোম ডেলিভারি।"
                  disabled={!canWrite}
                />
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Sticky save bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-cream-200 bg-card/95 px-4 py-3 backdrop-blur-md sm:px-6 lg:pl-72">
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <div className="min-w-0 flex-1">
            {Object.keys(fieldErrors).length > 0 ? (
              <p className="truncate text-xs font-medium text-terracotta-600">
                {Object.values(fieldErrors)[0]}
              </p>
            ) : (
              <p className="truncate text-xs text-muted-foreground">
                {type === "VARIABLE"
                  ? `${variants.length}টি ভ্যারিয়েন্ট · মোট স্টক ${totalStockDisplay}`
                  : `স্টক ${totalStockDisplay}`}
                {" · "}
                {images.length}টি ইমেজ
              </p>
            )}
          </div>
          <Button variant="outline" asChild>
            <Link href="/admin/products">বাতিল</Link>
          </Button>
          <Button onClick={submit} disabled={saving || !canWrite}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isEdit ? "আপডেট করুন" : "পণ্য সেভ করুন"}
          </Button>
        </div>
      </div>
    </div>
  );
}
