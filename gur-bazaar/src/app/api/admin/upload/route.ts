import { NextRequest, NextResponse } from "next/server";

import { getStaffSession, hasPermission } from "@/lib/auth/rbac";
import { uploadMedia, type MediaFolder } from "@/lib/supabase/storage";

/**
 * POST /api/admin/upload — multipart image upload to the public Supabase `media` bucket.
 *
 * Permission matrix (folder → required permission):
 *   products / categories / brands / variants  → products.write
 *   banners                                    → marketing.manage
 *   settings                                   → settings.manage
 *
 * Body (FormData):
 *   file   — image file (≤5MB, jpg/png/webp/avif/gif/svg)
 *   folder — media folder name
 *   scope  — optional subfolder (e.g. productId)
 *
 * Response 200: { ok: true, url, path, bucket }
 */
export async function POST(request: NextRequest) {
  const staff = await getStaffSession();
  if (!staff) {
    return NextResponse.json(
      { ok: false, error: "সেশন শেষ হয়ে গেছে — আবার লগইন করুন।" },
      { status: 401 }
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "ফাইল ফর্ম পড়া যায়নি।" }, { status: 400 });
  }

  const file = form.get("file");
  const folder = String(form.get("folder") ?? "").trim();
  const scope = String(form.get("scope") ?? "").trim() || undefined;

  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "কোনো ফাইল পাওয়া যায়নি।" }, { status: 400 });
  }

  // Folder → permission gate
  const requiredPermission =
    folder === "banners"
      ? "marketing.manage"
      : folder === "settings"
        ? "settings.manage"
        : "products.write"; // products / categories / brands / variants

  if (!hasPermission(staff, requiredPermission)) {
    return NextResponse.json(
      { ok: false, error: "আপলোডের অনুমতি আপনার রোলে নেই।" },
      { status: 403 }
    );
  }

  const allowedFolders: MediaFolder[] = [
    "products",
    "categories",
    "brands",
    "banners",
    "settings",
    "variants",
  ];
  if (!allowedFolders.includes(folder as MediaFolder)) {
    return NextResponse.json(
      { ok: false, error: `অনুমোদিত নয় এমন ফোল্ডার: ${folder}` },
      { status: 400 }
    );
  }

  // Scope must look like a cuid-ish token — prevent path traversal via scope
  if (scope && !/^[a-zA-Z0-9_-]{1,60}$/.test(scope)) {
    return NextResponse.json({ ok: false, error: "অবৈধ scope প্যারামিটার।" }, { status: 400 });
  }

  try {
    const result = await uploadMedia(file, folder as MediaFolder, scope);
    return NextResponse.json({ ok: true, url: result.url, path: result.path, bucket: result.bucket });
  } catch (error) {
    const message =
      error instanceof Error && error.name === "StorageError"
        ? error.message
        : "আপলোড ব্যর্থ হয়েছে — আবার চেষ্টা করুন।";
    console.error("[api/admin/upload]", error);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
