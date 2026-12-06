"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { touchStaffLastLogin, verifyAdminAccess } from "@/lib/auth/actions";
import { adminLoginSchema } from "@/lib/validations/auth";

export function AdminAuthForm({ previewMode = false }: { previewMode?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") ?? "/admin";

  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});

  if (!isSupabaseConfigured()) {
    if (previewMode) {
      return (
        <div className="rounded-lg border border-forest-200 bg-forest-50 p-4 text-sm leading-relaxed text-forest-900">
          <p className="font-semibold">প্রিভিউ ডেমো মোড সক্রিয়</p>
          <p className="mt-1">
            Supabase কনফিগার না থাকায় ব্রিজ মোডে সিনথেটিক সুপার অ্যাডমিন সেশন ব্যবহার হচ্ছে
            (KB_PREVIEW_MODE=1) — সব /admin মডিউল পরীক্ষা করা যাবে।
          </p>
          <a
            href="/admin"
            className="mt-3 inline-flex items-center justify-center rounded-md bg-forest-700 px-4 py-2 text-sm font-semibold text-cream-50 hover:bg-forest-800"
          >
            ড্যাশবোর্ডে প্রবেশ করুন →
          </a>
        </div>
      );
    }
    return (
      <div className="rounded-lg border border-gold-300 bg-gold-50 p-4 text-sm leading-relaxed text-gold-900">
        <p className="font-semibold">Supabase কনফিগার করা হয়নি</p>
        <p className="mt-1">
          অ্যাডমিন লগইনের জন্য <code className="rounded bg-gold-100 px-1">.env.local</code> এ Supabase
          ভেরিয়েবল + <code className="rounded bg-gold-100 px-1">DATABASE_URL</code> সেট করে{" "}
          <code className="rounded bg-gold-100 px-1">npm run db:seed</code> চালান।
        </p>
      </div>
    );
  }

  async function handleSubmit(values: { email: string; password: string }) {
    setLoading(true);
    setErrors({});
    try {
      const parsed = adminLoginSchema.safeParse(values);
      if (!parsed.success) {
        const fieldErrors: typeof errors = {};
        for (const issue of parsed.error.issues) {
          const key = issue.path.join(".") as "email" | "password";
          if (key === "email" || key === "password") fieldErrors[key] = issue.message;
        }
        setErrors(fieldErrors);
        return;
      }

      const supabase = getSupabaseBrowserClient();
      if (!supabase) throw new Error("Supabase ক্লায়েন্ট নেই");

      const { error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (error) {
        setErrors({
          form: error.message === "Invalid login credentials" ? "ইমেইল বা পাসওয়ার্ড সঠিক নয়" : error.message,
        });
        return;
      }

      // RBAC verification on the server: active staff + role required
      const result = await verifyAdminAccess();
      if (!result.ok) {
        setErrors({ form: result.error ?? "প্রবেশাধিকার নেই" });
        return;
      }

      await touchStaffLastLogin(parsed.data.email);
      toast.success(`স্বাগতম, ${result.staff?.name ?? "Admin"}!`);
      router.replace(nextPath.startsWith("/admin") ? nextPath : "/admin");
      router.refresh();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : "লগইন ব্যর্থ হয়েছে" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        handleSubmit({
          email: String(fd.get("email") ?? ""),
          password: String(fd.get("password") ?? ""),
        });
      }}
    >
      {errors.form && (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="admin-email">স্টাফ ইমেইল</Label>
        <Input
          id="admin-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="admin@khatibazar.com"
          required
          dir="ltr"
        />
        {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="admin-password">পাসওয়ার্ড</Label>
        <Input
          id="admin-password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          required
        />
        {errors.password && <p className="text-xs text-destructive">{errors.password}</p>}
      </div>
      <Button type="submit" className="w-full" size="lg" disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}
        অ্যাডমিন প্যানেলে প্রবেশ
      </Button>
      <p className="text-center text-xs leading-relaxed text-muted-foreground">
        রোল-ভিত্তিক প্রবেশাধিকার (RBAC) প্রযোজ্য — Super Admin, Store Manager, Order Agent,
        Inventory Manager ভূমিকা অনুযায়ী মডিউল দেখা যাবে।
      </p>
    </form>
  );
}
