"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ImagePlus, Loader2, Star, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/* ─────────────────────────────── types ─────────────────────────────── */

export interface VariantRow {
  /** stable combo key: sorted attributeValueIds joined with "|" */
  key: string;
  attributeValueIds: string[];
  sku: string;
  title: string;
  regularPrice: string;
  salePrice: string;
  costPrice: string;
  stockQty: string;
  lowStockThreshold: string;
  imageUrl: string | null;
  isDefault: boolean;
}

export interface SelectedAttribute {
  id: string;
  name: string;
  nameBn: string | null;
  values: { id: string; value: string; valueBn: string | null }[];
}

interface VariantEditorProps {
  selectedAttributes: SelectedAttribute[];
  /** attributeId → selected valueIds */
  selectedValues: Record<string, string[]>;
  onToggleValue: (attributeId: string, valueId: string) => void;
  variants: VariantRow[];
  onVariantsChange: (rows: VariantRow[]) => void;
  baseSku: string;
  disabled?: boolean;
}

/** Combo key for a set of value ids (order-insensitive). */
function comboKey(valueIds: string[]): string {
  return [...valueIds].sort().join("|");
}

function crossProduct(groups: string[][]): string[][] {
  return groups.reduce<string[][]>(
    (acc, group) => acc.flatMap((combo) => group.map((id) => [...combo, id])),
    [[]]
  );
}

async function uploadVariantImage(file: File): Promise<string | null> {
  const form = new FormData();
  form.append("file", file);
  form.append("folder", "variants");
  try {
    const res = await fetch("/api/admin/upload", { method: "POST", body: form });
    const json = (await res.json()) as { ok: boolean; url?: string; error?: string };
    if (!res.ok || !json.ok || !json.url) {
      toast.error(json.error ?? "আপলোড ব্যর্থ।");
      return null;
    }
    return json.url;
  } catch {
    toast.error("নেটওয়ার্ক সমস্যা — আবার চেষ্টা করুন।");
    return null;
  }
}

/* ───────────────────── variant image picker (compact) ───────────────────── */

function VariantImagePicker({
  value,
  onChange,
  disabled,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  return (
    <span className="relative inline-flex">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setUploading(true);
          const url = await uploadVariantImage(file);
          setUploading(false);
          if (url) onChange(url);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={disabled || uploading}
        onClick={() => inputRef.current?.click()}
        title={value ? "ইমেজ পরিবর্তন" : "ভ্যারিয়েন্ট ইমেজ আপলোড"}
        className={cn(
          "relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-lg border",
          value ? "border-forest-300" : "border-dashed border-cream-300 bg-cream-50 hover:border-forest-400"
        )}
      >
        {uploading ? (
          <Loader2 className="h-4 w-4 animate-spin text-forest-600" />
        ) : value ? (
          <Image src={value} alt="ভ্যারিয়েন্ট" fill sizes="44px" className="object-cover" />
        ) : (
          <ImagePlus className="h-4 w-4 text-forest-500" />
        )}
      </button>
      {value && !disabled && (
        <button
          type="button"
          title="ইমেজ মুছুন"
          onClick={() => onChange(null)}
          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-terracotta-600 text-white shadow-sm hover:bg-terracotta-700"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}

/* ───────────────────────────── variant editor ───────────────────────────── */

export function VariantEditor({
  selectedAttributes,
  selectedValues,
  onToggleValue,
  variants,
  onVariantsChange,
  baseSku,
  disabled,
}: VariantEditorProps) {
  const [bulk, setBulk] = useState({ regularPrice: "", salePrice: "", costPrice: "", stockQty: "" });

  const totalSelectedValues = selectedAttributes.reduce(
    (sum, attr) => sum + (selectedValues[attr.id]?.length ?? 0),
    0
  );

  /* Matrix generator — merges with existing rows by combo key (preserves edits) */
  const generateMatrix = () => {
    if (disabled) return;

    const activeGroups = selectedAttributes
      .map((attr) => selectedValues[attr.id] ?? [])
      .filter((group) => group.length > 0);

    if (activeGroups.length === 0 || totalSelectedValues === 0) {
      toast.error("প্রথমে অন্তত একটি অ্যাট্রিবিউট ও ভ্যালু সিলেক্ট করুন।");
      return;
    }

    const valueById = new Map<string, { value: string; valueBn: string | null }>();
    for (const attr of selectedAttributes) {
      for (const v of attr.values) valueById.set(v.id, v);
    }

    const combos = crossProduct(activeGroups);
    const kept: VariantRow[] = [];
    const created: VariantRow[] = [];

    for (const combo of combos) {
      const key = comboKey(combo);
      const existing = variants.find((v) => v.key === key);
      if (existing) {
        kept.push(existing);
        continue;
      }

      // SKU suffix from value slugs: KB-GUR-PAT-500GM
      const suffix = combo
        .map((id) => (valueById.get(id)?.value ?? ""))
        .join("-")
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const base = baseSku.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "SKU";

      const titleParts = combo.map((id) => {
        const v = valueById.get(id);
        return v?.valueBn ?? v?.value ?? "";
      });

      created.push({
        key,
        attributeValueIds: [...combo].sort(),
        sku: `${base}-${suffix || created.length + 1}`,
        title: titleParts.join(" · "),
        regularPrice: bulk.regularPrice,
        salePrice: bulk.salePrice,
        costPrice: bulk.costPrice,
        stockQty: bulk.stockQty,
        lowStockThreshold: "5",
        imageUrl: null,
        isDefault: false,
      });
    }

    const next = [...kept, ...created].map((row, i) =>
      i === 0 && !nextHasDefault(kept, created) ? { ...row, isDefault: true } : row
    );

    const removedCount = variants.length - kept.length;
    onVariantsChange(next);
    if (created.length > 0) toast.success(`${created.length}টি নতুন ভ্যারিয়েন্ট যোগ হয়েছে।`);
    if (removedCount > 0) toast.warning(`${removedCount}টি ভ্যারিয়েন্ট বাদ দেওয়া হয়েছে (কম্বিনেশন বদলের কারণে)।`);
  };

  const updateRow = (key: string, patch: Partial<VariantRow>) => {
    onVariantsChange(variants.map((v) => (v.key === key ? { ...v, ...patch } : v)));
  };

  const removeRow = (key: string) => {
    const next = variants.filter((v) => v.key !== key);
    if (next.length > 0 && !next.some((v) => v.isDefault)) next[0].isDefault = true;
    onVariantsChange(next);
  };

  const applyBulk = () => {
    if (variants.length === 0) {
      toast.error("আগে ম্যাট্রিক্স জেনারেট করুন।");
      return;
    }
    onVariantsChange(
      variants.map((v) => ({
        ...v,
        regularPrice: bulk.regularPrice || v.regularPrice,
        salePrice: bulk.salePrice || v.salePrice,
        costPrice: bulk.costPrice || v.costPrice,
        stockQty: bulk.stockQty || v.stockQty,
      }))
    );
    toast.success("সব ভ্যারিয়েন্টে প্রয়োগ হয়েছে।");
  };

  const totalStock = variants.reduce((sum, v) => sum + (Number(v.stockQty) || 0), 0);

  return (
    <div className="space-y-5">
      {/* Attribute value selectors */}
      <div className="space-y-3">
        <p className="text-sm font-semibold">
          অ্যাট্রিবিউট ভ্যালু সিলেক্ট করুন <span className="text-xs font-normal text-muted-foreground">(ম্যাট্রিক্স এই কম্বিনেশনগুলো দিয়ে তৈরি হবে)</span>
        </p>
        {selectedAttributes.map((attr) => (
          <div key={attr.id} className="rounded-lg border border-cream-200 p-3">
            <p className="mb-2 text-[13px] font-medium">
              {attr.nameBn ?? attr.name}
              {attr.nameBn && <span className="ml-1.5 text-xs text-muted-foreground">({attr.name})</span>}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {attr.values.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  এই অ্যাট্রিবিউটে কোনো ভ্যালু নেই — /admin/attributes পেজে যোগ করুন।
                </p>
              )}
              {attr.values.map((v) => {
                const active = (selectedValues[attr.id] ?? []).includes(v.id);
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => onToggleValue(attr.id, v.id)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      active
                        ? "border-forest-600 bg-forest-600 text-white"
                        : "border-cream-300 bg-card text-foreground hover:border-forest-400"
                    )}
                  >
                    {v.valueBn ?? v.value}
                    {v.valueBn && <span className="ml-1 text-[10px] opacity-70">{v.value}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={generateMatrix} disabled={disabled || totalSelectedValues === 0}>
            <Wand2 className="h-4 w-4" />
            ভ্যারিয়েন্ট ম্যাট্রিক্স জেনারেট করুন
          </Button>
          {variants.length > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => onVariantsChange([])}
              disabled={disabled}
              className="border-terracotta-200 text-terracotta-700 hover:bg-terracotta-100"
            >
              সব মুছুন
            </Button>
          )}
          {variants.length > 0 && (
            <span className="text-xs text-muted-foreground">
              {variants.length}টি ভ্যারিয়েন্ট · মোট স্টক {totalStock}
            </span>
          )}
        </div>
      </div>

      {/* Bulk fill */}
      {variants.length > 0 && (
        <div className="rounded-lg border border-gold-200 bg-gold-50/70 p-3">
          <p className="mb-2 text-xs font-semibold text-gold-900">একসাথে সব ভ্যারিয়েন্টে বসান (ঐচ্ছিক)</p>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={bulk.regularPrice}
              onChange={(e) => setBulk((b) => ({ ...b, regularPrice: e.target.value }))}
              placeholder="রেগুলার ৳"
              inputMode="numeric"
              className="w-28"
            />
            <Input
              value={bulk.salePrice}
              onChange={(e) => setBulk((b) => ({ ...b, salePrice: e.target.value }))}
              placeholder="সেল ৳"
              inputMode="numeric"
              className="w-28"
            />
            <Input
              value={bulk.costPrice}
              onChange={(e) => setBulk((b) => ({ ...b, costPrice: e.target.value }))}
              placeholder="কস্ট ৳"
              inputMode="numeric"
              className="w-28"
            />
            <Input
              value={bulk.stockQty}
              onChange={(e) => setBulk((b) => ({ ...b, stockQty: e.target.value }))}
              placeholder="স্টক"
              inputMode="numeric"
              className="w-24"
            />
            <Button type="button" variant="secondary" size="sm" onClick={applyBulk} disabled={disabled}>
              সবগুলোতে প্রয়োগ
            </Button>
          </div>
        </div>
      )}

      {/* Matrix rows */}
      {variants.length === 0 ? (
        <p className="rounded-lg border border-dashed border-cream-300 bg-cream-50/60 px-4 py-6 text-center text-sm text-muted-foreground">
          ভ্যালু সিলেক্ট করে ম্যাট্রিক্স জেনারেট করুন — প্রতিটি কম্বিনেশনের জন্য SKU, প্রাইস ও স্টক আলাদাভাবে
          সেট করা যাবে।
        </p>
      ) : (
        <div className="space-y-3">
          {variants.map((variant, index) => (
            <div
              key={variant.key}
              className={cn(
                "rounded-xl border bg-card p-3",
                variant.isDefault ? "border-forest-400 ring-1 ring-forest-300" : "border-cream-200"
              )}
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <VariantImagePicker
                  value={variant.imageUrl}
                  onChange={(url) => updateRow(variant.key, { imageUrl: url })}
                  disabled={disabled}
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      value={variant.title}
                      onChange={(e) => updateRow(variant.key, { title: e.target.value })}
                      placeholder="ভ্যারিয়েন্ট টাইটেল (৫০০ গ্রাম)"
                      className="min-w-[160px] flex-1"
                      disabled={disabled}
                    />
                    <Button
                      type="button"
                      variant={variant.isDefault ? "default" : "outline"}
                      size="sm"
                      onClick={() =>
                        onVariantsChange(variants.map((v) => ({ ...v, isDefault: v.key === variant.key })))
                      }
                      disabled={disabled}
                      title="প্রোডাক্ট পেজে এই ভ্যারিয়েন্ট আগে সিলেক্ট থাকবে"
                    >
                      <Star className={cn("h-3.5 w-3.5", variant.isDefault && "fill-current")} />
                      {variant.isDefault ? "ডিফল্ট" : "ডিফল্ট করুন"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="iconSm"
                      className="shrink-0 border-terracotta-200 text-terracotta-700 hover:bg-terracotta-100"
                      onClick={() => removeRow(variant.key)}
                      disabled={disabled}
                      title="ভ্যারিয়েন্ট মুছুন"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    <Input
                      dir="ltr"
                      value={variant.sku}
                      onChange={(e) => updateRow(variant.key, { sku: e.target.value.toUpperCase() })}
                      placeholder="SKU"
                      className="font-mono text-xs"
                      disabled={disabled}
                    />
                    <Input
                      value={variant.regularPrice}
                      onChange={(e) => updateRow(variant.key, { regularPrice: e.target.value })}
                      placeholder="রেগুলার ৳"
                      inputMode="decimal"
                      className="no-spinner"
                      disabled={disabled}
                    />
                    <Input
                      value={variant.salePrice}
                      onChange={(e) => updateRow(variant.key, { salePrice: e.target.value })}
                      placeholder="সেল ৳ (ঐচ্ছিক)"
                      inputMode="decimal"
                      className="no-spinner"
                      disabled={disabled}
                    />
                    <Input
                      value={variant.costPrice}
                      onChange={(e) => updateRow(variant.key, { costPrice: e.target.value })}
                      placeholder="কস্ট ৳"
                      inputMode="decimal"
                      className="no-spinner"
                      disabled={disabled}
                    />
                    <div className="flex gap-2">
                      <Input
                        value={variant.stockQty}
                        onChange={(e) => updateRow(variant.key, { stockQty: e.target.value })}
                        placeholder="স্টক"
                        inputMode="numeric"
                        className="no-spinner"
                        disabled={disabled}
                      />
                      <Input
                        value={variant.lowStockThreshold}
                        onChange={(e) => updateRow(variant.key, { lowStockThreshold: e.target.value })}
                        placeholder="সীমা"
                        inputMode="numeric"
                        className="no-spinner w-16"
                        title="লো-স্টক সীমা"
                        disabled={disabled}
                      />
                    </div>
                  </div>
                </div>
              </div>
              {variant.isDefault && (
                <p className="mt-2 text-[11px] text-forest-700">এটি ডিফল্ট ভ্যারিয়েন্ট — #{index + 1}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function nextHasDefault(kept: VariantRow[], created: VariantRow[]): boolean {
  return kept.some((v) => v.isDefault) || created.some((v) => v.isDefault);
}
