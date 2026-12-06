"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface UploadedImage {
  /** existing ProductImage id (edit mode) */
  id?: string;
  url: string;
  alt?: string | null;
  isPrimary?: boolean;
  sortOrder?: number;
  /** transient client-only id while uploading */
  uploadingId?: string;
}

interface ImageUploaderProps {
  value: UploadedImage[];
  onChange: (value: UploadedImage[]) => void;
  /** Supabase media folder: products | categories | brands | variants | banners */
  folder: string;
  /** optional subfolder scope (e.g. product id) */
  scope?: string;
  multiple?: boolean;
  max?: number;
  showAlt?: boolean;
  /** show primary-star control (products) */
  showPrimary?: boolean;
  disabled?: boolean;
  label?: string;
  aspect?: "square" | "banner";
}

interface UploadState {
  key: string;
  previewUrl: string;
}

async function uploadToStorage(
  file: File,
  folder: string,
  scope?: string
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const form = new FormData();
  form.append("file", file);
  form.append("folder", folder);
  if (scope) form.append("scope", scope);

  try {
    const res = await fetch("/api/admin/upload", { method: "POST", body: form });
    const json = (await res.json()) as { ok: boolean; url?: string; error?: string };
    if (!res.ok || !json.ok) return { ok: false, error: json.error ?? "আপলোড ব্যর্থ।" };
    return { ok: true, url: json.url };
  } catch {
    return { ok: false, error: "নেটওয়ার্ক সমস্যা — আবার চেষ্টা করুন।" };
  }
}

/**
 * Supabase Storage image uploader — single & multi mode with preview grid,
 * reorder, primary selection and alt text. Uploads go through the
 * permission-guarded POST /api/admin/upload endpoint.
 */
export function ImageUploader({
  value,
  onChange,
  folder,
  scope,
  multiple = false,
  max = 12,
  showAlt = false,
  showPrimary = false,
  disabled = false,
  label,
  aspect = "square",
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<UploadState[]>([]);
  const [uploading, setUploading] = useState(false);

  const canAddMore = multiple ? value.length + pending.length < max : value.length === 0 && pending.length === 0;

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || disabled) return;
    const room = multiple ? max - value.length : 1;
    const picked = Array.from(files).slice(0, Math.max(0, room));
    if (picked.length === 0) {
      toast.error(`সর্বোচ্চ ${max}টি ইমেজ যোগ করা যায়।`);
      return;
    }

    setUploading(true);
    const states: UploadState[] = picked.map((f) => ({
      key: `${f.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      previewUrl: URL.createObjectURL(f),
    }));
    setPending(states);

    const uploaded: UploadedImage[] = [];
    let firstError: string | null = null;
    for (const file of picked) {
      const result = await uploadToStorage(file, folder, scope);
      if (result.ok && result.url) {
        uploaded.push({ url: result.url, alt: null });
      } else {
        firstError = result.error ?? "আপলোড ব্যর্থ।";
      }
    }

    if (uploaded.length > 0) {
      const next = multiple
        ? [...value, ...uploaded.map((img, i) => ({ ...img, sortOrder: value.length + i, isPrimary: value.length === 0 && i === 0 }))]
        : [uploaded[0]];
      onChange(next);
      toast.success(`${uploaded.length}টি ইমেজ আপলোড হয়েছে।`);
    }
    if (firstError) toast.error(firstError);

    setPending([]);
    setUploading(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const removeAt = (index: number) => {
    if (disabled) return;
    const normalized = value
      .filter((_, i) => i !== index)
      .map((img, i) => ({ ...img, sortOrder: i }));
    if (showPrimary && normalized.length > 0 && !normalized.some((img) => img.isPrimary)) {
      normalized[0].isPrimary = true;
    }
    onChange(normalized);
  };

  const move = (index: number, direction: -1 | 1) => {
    if (disabled) return;
    const target = index + direction;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next.map((img, i) => ({ ...img, sortOrder: i })));
  };

  const setPrimary = (index: number) => {
    if (disabled) return;
    onChange(value.map((img, i) => ({ ...img, isPrimary: i === index })));
  };

  const setAlt = (index: number, alt: string) => {
    if (disabled) return;
    onChange(value.map((img, i) => (i === index ? { ...img, alt } : img)));
  };

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/svg+xml"
        multiple={multiple}
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />

      <div
        role="button"
        tabIndex={0}
        aria-label={label ?? "ইমেজ আপলোড"}
        onClick={() => canAddMore && !disabled && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && canAddMore && !disabled) inputRef.current?.click();
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 text-center transition-colors",
          aspect === "banner" ? "h-28" : "h-32",
          canAddMore && !disabled
            ? "cursor-pointer border-cream-300 bg-cream-50 hover:border-forest-400 hover:bg-forest-50/60"
            : "cursor-not-allowed border-cream-200 bg-muted/40 opacity-70"
        )}
      >
        {uploading ? (
          <>
            <Loader2 className="h-6 w-6 animate-spin text-forest-600" />
            <p className="text-xs text-muted-foreground">আপলোড হচ্ছে...</p>
          </>
        ) : (
          <>
            <ImagePlus className="h-6 w-6 text-forest-500" />
            <p className="text-sm font-medium">ক্লিক করে ইমেজ আপলোড করুন</p>
            <p className="text-[11px] text-muted-foreground">
              JPG / PNG / WebP · সর্বোচ্চ ৫MB
              {multiple && value.length + pending.length > 0 && ` · ${value.length}/${max}`}
            </p>
          </>
        )}
      </div>

      {/* Pending previews */}
      {pending.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {pending.map((p) => (
            <div
              key={p.key}
              className="relative h-24 w-24 overflow-hidden rounded-lg border border-cream-200"
            >
              {/* Local blob: object URL preview only — next/image cannot optimize blob URLs */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.previewUrl} alt="আপলোড প্রিভিউ" className="h-full w-full object-cover" />
              <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                <Loader2 className="h-5 w-5 animate-spin text-white" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Uploaded grid */}
      {value.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {value.map((img, index) => (
            <div
              key={img.id ?? img.url}
              className="group relative overflow-hidden rounded-lg border border-cream-200 bg-card"
            >
              <div className={cn("relative", aspect === "banner" ? "h-20" : "h-32")}>
                <Image
                  src={img.url}
                  alt={img.alt ?? "প্রোডাক্ট ইমেজ"}
                  fill
                  sizes="200px"
                  className="object-cover"
                />
                {showPrimary && img.isPrimary && (
                  <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-gold-sheen px-2 py-0.5 text-[10px] font-bold text-gold-950">
                    <Star className="h-3 w-3" /> প্রধান
                  </span>
                )}
                {!disabled && (
                  <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/55 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                    {showPrimary && !img.isPrimary && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="iconSm"
                        title="প্রধান ইমেজ করুন"
                        onClick={() => setPrimary(index)}
                      >
                        <Star className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {multiple && index > 0 && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="iconSm"
                        title="আগে নিন"
                        onClick={() => move(index, -1)}
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {multiple && index < value.length - 1 && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="iconSm"
                        title="পরে নিন"
                        onClick={() => move(index, 1)}
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="destructive"
                      size="iconSm"
                      title="মুছে ফেলুন"
                      onClick={() => removeAt(index)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
              {showAlt && (
                <div className="p-1.5">
                  <Input
                    value={img.alt ?? ""}
                    disabled={disabled}
                    placeholder="Alt টেক্সট (SEO)"
                    className="h-7 text-xs"
                    onChange={(e) => setAlt(index, e.target.value)}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
