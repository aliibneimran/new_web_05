import "server-only";

import { getSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * Supabase Storage helper — public bucket `media`.
 * All product / category / brand / banner images are uploaded here.
 *
 * Layout:
 *   media/products/{productId}/{uuid}.{ext}
 *   media/categories/{uuid}.{ext}
 *   media/brands/{uuid}.{ext}
 *   media/banners/{uuid}.{ext}
 *   media/settings/{uuid}.{ext}
 */

export const MEDIA_BUCKET = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET ?? "media";

export const MEDIA_FOLDERS = ["products", "categories", "brands", "banners", "settings", "variants"] as const;
export type MediaFolder = (typeof MEDIA_FOLDERS)[number];

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/svg+xml",
] as const;

export class StorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageError";
  }
}

function sanitizeFileName(original: string): string {
  const ext = original.split(".").pop()?.toLowerCase() ?? "jpg";
  const base = original
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${base || "file"}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
}

/** Validate a File/Blob before upload. */
function assertValidFile(file: File): void {
  if (file.size === 0) throw new StorageError("ফাইলটি খালি (empty file)।");
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new StorageError("ফাইল সাইজ ৫MB এর কম হতে হবে।");
  }
  if (!ALLOWED_MIME_TYPES.includes(file.type as (typeof ALLOWED_MIME_TYPES)[number])) {
    throw new StorageError("শুধুমাত্র JPG, PNG, WebP, AVIF, GIF বা SVG ইমেজ আপলোড করা যাবে।");
  }
}

function requireAdminClient() {
  const client = getSupabaseAdminClient();
  if (!client) {
    throw new StorageError(
      "Supabase Storage কনফিগার করা হয়নি — SUPABASE_SERVICE_ROLE_KEY ও NEXT_PUBLIC_SUPABASE_URL সেট করুন।"
    );
  }
  return client;
}

export interface UploadResult {
  url: string; // public URL (store this in DB, e.g. ProductImage.url)
  path: string; // bucket-relative path (for deletion)
  bucket: string;
}

/**
 * Upload an image to the public `media` bucket and return its public URL.
 *
 * @example
 * const { url } = await uploadMedia(file, "products", productId);
 * await prisma.productImage.create({ data: { productId, url, isPrimary: true } });
 */
export async function uploadMedia(
  file: File,
  folder: MediaFolder,
  scope?: string
): Promise<UploadResult> {
  assertValidFile(file);
  const supabase = requireAdminClient();

  const fileName = sanitizeFileName(file.name);
  const path = scope
    ? `${folder}/${scope}/${fileName}`
    : `${folder}/${fileName}`;

  const buffer = Buffer.from(await file.arrayBuffer());

  const { error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(path, buffer, {
      contentType: file.type,
      cacheControl: "31536000", // immutable content — hashed filenames
      upsert: false,
    });

  if (error) throw new StorageError(`আপলোড ব্যর্থ: ${error.message}`);

  return {
    url: getPublicUrl(path),
    path,
    bucket: MEDIA_BUCKET,
  };
}

/** Public URL for a bucket-relative path. */
export function getPublicUrl(path: string, bucket: string = MEDIA_BUCKET): string {
  const supabase = requireAdminClient();
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

/** Delete media by public URL or bucket-relative path. Silently ignores failures. */
export async function deleteMedia(urlOrPath: string, bucket: string = MEDIA_BUCKET): Promise<void> {
  const supabase = requireAdminClient();
  let path = urlOrPath;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = urlOrPath.indexOf(marker);
  if (idx !== -1) {
    path = urlOrPath.slice(idx + marker.length).split("?")[0];
  }
  const { error } = await supabase.storage.from(bucket).remove([path]);
  if (error) console.warn(`[storage] delete failed for ${path}:`, error.message);
}

/**
 * Ensure the public `media` bucket exists (run once during setup).
 * Uses the service-role client; safe to call repeatedly.
 */
export async function ensureMediaBucket(): Promise<{ created: boolean; message: string }> {
  const supabase = requireAdminClient();
  const { data: buckets } = await supabase.storage.listBuckets();
  const exists = buckets?.some((b) => b.name === MEDIA_BUCKET);
  if (exists) return { created: false, message: `Bucket "${MEDIA_BUCKET}" already exists.` };

  const { error } = await supabase.storage.createBucket(MEDIA_BUCKET, {
    public: true,
    fileSizeLimit: MAX_FILE_SIZE_BYTES,
    allowedMimeTypes: [...ALLOWED_MIME_TYPES],
  });
  if (error) throw new StorageError(`Bucket create failed: ${error.message}`);
  return { created: true, message: `Public bucket "${MEDIA_BUCKET}" created.` };
}
