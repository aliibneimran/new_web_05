"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, LogIn, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { syncCustomerRecord } from "@/lib/auth/actions";
import { customerLoginSchema, customerRegisterSchema } from "@/lib/validations/auth";
import type { z } from "zod";

type FieldErrors = Partial<Record<string, string>>;

function zodFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export function CustomerAuthForm() {
  const router = useRouter();
  const [loginLoading, setLoginLoading] = useState(false);
  const [registerLoading, setRegisterLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [loginErrors, setLoginErrors] = useState<FieldErrors>({});
  const [registerErrors, setRegisterErrors] = useState<FieldErrors>({});

  if (!isSupabaseConfigured()) {
    return (
      <div className="rounded-lg border border-gold-300 bg-gold-50 p-4 text-sm leading-relaxed text-gold-900">
        <p className="font-semibold">Supabase কনফিগার করা হয়নি</p>
        <p className="mt-1">
          <code className="rounded bg-gold-100 px-1">.env.local</code> ফাইলে{" "}
          <code className="rounded bg-gold-100 px-1">NEXT_PUBLIC_SUPABASE_URL</code> ও{" "}
          <code className="rounded bg-gold-100 px-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> সেট করে
          ডেভ সার্ভার রিস্টার্ট করুন। (রেফারেন্স: <code>.env.example</code>)
        </p>
      </div>
    );
  }

  async function handleLogin(values: { email: string; password: string }) {
    setLoginLoading(true);
    setLoginErrors({});
    try {
      const parsed = customerLoginSchema.safeParse(values);
      if (!parsed.success) {
        setLoginErrors(zodFieldErrors(parsed.error));
        return;
      }

      const supabase = getSupabaseBrowserClient();
      if (!supabase) throw new Error("Supabase ক্লায়েন্ট নেই");

      const { error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (error) {
        setLoginErrors({ form: error.message === "Invalid login credentials"
          ? "ইমেইল বা পাসওয়ার্ড সঠিক নয়"
          : error.message });
        return;
      }

      const synced = await syncCustomerRecord({});
      if (!synced.ok) toast.warning(synced.error ?? "প্রোফাইল সিঙ্ক সমস্যা");

      toast.success("সফলভাবে লগইন হয়েছে!");
      router.refresh();
      router.push("/");
    } catch (err) {
      setLoginErrors({ form: err instanceof Error ? err.message : "লগইন ব্যর্থ হয়েছে" });
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleRegister(values: {
    name: string;
    phone: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) {
    setRegisterLoading(true);
    setRegisterErrors({});
    try {
      const parsed = customerRegisterSchema.safeParse(values);
      if (!parsed.success) {
        setRegisterErrors(zodFieldErrors(parsed.error));
        return;
      }

      const supabase = getSupabaseBrowserClient();
      if (!supabase) throw new Error("Supabase ক্লায়েন্ট নেই");

      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: { full_name: parsed.data.name, phone: parsed.data.phone },
        },
      });
      if (error) {
        setRegisterErrors({ form: error.message });
        return;
      }

      if (data.session) {
        // Email confirmation disabled → session available right away
        const synced = await syncCustomerRecord({
          name: parsed.data.name,
          phone: parsed.data.phone,
        });
        toast.success(
          synced.ok ? "অ্যাকাউন্ট তৈরি সফল! স্বাগতম।" : "অ্যাকাউন্ট তৈরি হয়েছে, তবে প্রোফাইল সিঙ্ক সমস্যা হয়েছে",
          { description: synced.ok ? undefined : synced.error }
        );
        router.refresh();
        router.push("/");
      } else {
        // Email confirmation enabled → ask user to verify
        toast.success("রেজিস্ট্রেশন সফল!", {
          description: "ইমেইল ভেরিফিকেশন লিঙ্ক পাঠানো হয়েছে — ভেরিফাই করে লগইন করুন।",
          duration: 8000,
        });
      }
    } catch (err) {
      setRegisterErrors({ form: err instanceof Error ? err.message : "রেজিস্ট্রেশন ব্যর্থ হয়েছে" });
    } finally {
      setRegisterLoading(false);
    }
  }

  async function handleForgotPassword(email: string) {
    if (!email) {
      toast.error("আপনার ইমেইল ঠিকানা লিখুন");
      return;
    }
    setResetLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) throw new Error("Supabase ক্লায়েন্ট নেই");
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) throw error;
      toast.success("পাসওয়ার্ড রিসেট লিঙ্ক পাঠানো হয়েছে — ইমেইল চেক করুন।");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "রিসেট লিঙ্ক পাঠানো যায়নি");
    } finally {
      setResetLoading(false);
    }
  }

  return (
    <Tabs defaultValue="login" className="w-full">
      <TabsList className="grid w-full grid-cols-2">
        <TabsTrigger value="login" className="gap-1.5">
          <LogIn className="h-4 w-4" /> লগইন
        </TabsTrigger>
        <TabsTrigger value="register" className="gap-1.5">
          <UserPlus className="h-4 w-4" /> রেজিস্টার
        </TabsTrigger>
      </TabsList>

      {/* ── Login ── */}
      <TabsContent value="login">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            handleLogin({
              email: String(fd.get("email") ?? ""),
              password: String(fd.get("password") ?? ""),
            });
          }}
        >
          {loginErrors.form && (
            <p className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {loginErrors.form}
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="login-email">ইমেইল</Label>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
            />
            {loginErrors.email && <p className="text-xs text-destructive">{loginErrors.email}</p>}
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="login-password">পাসওয়ার্ড</Label>
              <button
                type="button"
                className="text-xs font-medium text-primary hover:underline disabled:opacity-50"
                disabled={resetLoading}
                onClick={(e) => {
                  const email = (e.currentTarget.closest("form")?.querySelector<HTMLInputElement>("#login-email")?.value) ?? "";
                  handleForgotPassword(email);
                }}
              >
                {resetLoading ? "পাঠানো হচ্ছে..." : "পাসওয়ার্ড ভুলে গেছেন?"}
              </button>
            </div>
            <Input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              required
            />
            {loginErrors.password && <p className="text-xs text-destructive">{loginErrors.password}</p>}
          </div>
          <Button type="submit" className="w-full" disabled={loginLoading}>
            {loginLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            লগইন করুন
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            অ্যাকাউন্ট ছাড়াই অর্ডার করতে চান?{" "}
            <Link href="/" className="font-medium text-primary hover:underline">
              সরাসরি পণ্য অর্ডার করুন
            </Link>{" "}
            — শুধু ফোন নম্বর দিয়েই সম্ভব।
          </p>
        </form>
      </TabsContent>

      {/* ── Register ── */}
      <TabsContent value="register">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            handleRegister({
              name: String(fd.get("name") ?? ""),
              phone: String(fd.get("phone") ?? ""),
              email: String(fd.get("email") ?? ""),
              password: String(fd.get("password") ?? ""),
              confirmPassword: String(fd.get("confirmPassword") ?? ""),
            });
          }}
        >
          {registerErrors.form && (
            <p className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {registerErrors.form}
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="reg-name">পুরো নাম</Label>
            <Input id="reg-name" name="name" placeholder="আপনার নাম" required />
            {registerErrors.name && <p className="text-xs text-destructive">{registerErrors.name}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="reg-phone">মোবাইল নম্বর</Label>
            <Input
              id="reg-phone"
              name="phone"
              type="tel"
              inputMode="numeric"
              placeholder="01XXXXXXXXX"
              className="no-spinner"
              required
            />
            {registerErrors.phone && <p className="text-xs text-destructive">{registerErrors.phone}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="reg-email">ইমেইল</Label>
            <Input id="reg-email" name="email" type="email" placeholder="you@example.com" required />
            {registerErrors.email && <p className="text-xs text-destructive">{registerErrors.email}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="reg-password">পাসওয়ার্ড</Label>
              <Input id="reg-password" name="password" type="password" placeholder="••••••••" required />
              {registerErrors.password && (
                <p className="text-xs text-destructive">{registerErrors.password}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reg-confirm">পাসওয়ার্ড নিশ্চিত করুন</Label>
              <Input id="reg-confirm" name="confirmPassword" type="password" placeholder="••••••••" required />
              {registerErrors.confirmPassword && (
                <p className="text-xs text-destructive">{registerErrors.confirmPassword}</p>
              )}
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={registerLoading}>
            {registerLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            অ্যাকাউন্ট তৈরি করুন
          </Button>
        </form>
      </TabsContent>
    </Tabs>
  );
}
