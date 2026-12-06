"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Banknote, CreditCard, Loader2, Save, Smartphone, Wallet } from "lucide-react";
import { toast } from "sonner";
import type { PaymentCode } from "@prisma/client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { savePaymentMethodAction } from "@/lib/admin/actions/payments";
import type { PaymentMethodCard } from "@/lib/admin/queries/payments";

const METHOD_ICONS: Record<PaymentCode, React.ComponentType<{ className?: string }>> = {
  COD: Banknote,
  BKASH: Smartphone,
  NAGAD: Wallet,
  SSLCOMMERZ: CreditCard,
};

const METHOD_HELP: Record<PaymentCode, string> = {
  COD: "ডেলিভারি ম্যানকে টাকা দিয়ে গ্রাহক পরিশোধ করবে — সব জোনে প্রযোজ্য।",
  BKASH: "ম্যানুয়াল মোডে গ্রাহক সেন্ড মানি করে TrxID দেয়; Merchant API মোডে অটো-ভেরিফিকেশন।",
  NAGAD: "ম্যানুয়াল সেন্ড মানি — গ্রাহক নির্দেশনা দেখে TrxID জমা দেবে।",
  SSLCOMMERZ: "কার্ড/এমএফএস গেটওয়ে — Store ID ও Password সেভ করে চালু করুন।",
};

interface MethodForm {
  name: string;
  nameBn: string;
  accountNumber: string;
  instructions: string;
  isActive: boolean;
  mode: string;
  storeId: string;
  sandbox: boolean;
}

function initForm(m: PaymentMethodCard): MethodForm {
  return {
    name: m.name,
    nameBn: m.nameBn ?? "",
    accountNumber: m.accountNumber ?? "",
    instructions: m.instructions ?? "",
    isActive: m.isActive,
    mode: typeof m.config.mode === "string" ? m.config.mode : m.code === "BKASH" ? "manual" : "manual",
    storeId: typeof m.config.storeId === "string" ? m.config.storeId : "",
    sandbox: m.config.sandbox !== false,
  };
}

export function PaymentMethodCards({ methods, canManage }: { methods: PaymentMethodCard[]; canManage: boolean }) {
  const router = useRouter();
  const [forms, setForms] = useState<Record<string, MethodForm>>(Object.fromEntries(methods.map((m) => [m.code, initForm(m)])));
  const [secrets, setSecrets] = useState<Record<string, Record<string, string>>>({});
  const [busy, setBusy] = useState<PaymentCode | null>(null);
  const [, startTransition] = useTransition();

  const setField = (code: PaymentCode, patch: Partial<MethodForm>) =>
    setForms((prev) => ({ ...prev, [code]: { ...prev[code], ...patch } }));

  const setSecret = (code: PaymentCode, key: string, value: string) =>
    setSecrets((prev) => ({ ...prev, [code]: { ...(prev[code] ?? {}), [key]: value } }));

  async function handleSave(code: PaymentCode) {
    const form = forms[code];
    setBusy(code);
    const config: Record<string, unknown> = {};
    if (code === "BKASH") {
      config.mode = form.mode;
      config.walletType = typeof methods.find((m) => m.code === code)?.config.walletType === "string" ? methods.find((m) => m.code === code)!.config.walletType : "personal";
      config.appKey = secrets[code]?.appKey ?? "";
      config.appSecret = secrets[code]?.appSecret ?? "";
      config.username = secrets[code]?.username ?? "";
      config.password = secrets[code]?.password ?? "";
    }
    if (code === "SSLCOMMERZ") {
      config.storeId = form.storeId;
      config.storePassword = secrets[code]?.storePassword ?? "";
      config.sandbox = form.sandbox;
    }

    const result = await savePaymentMethodAction({
      code,
      name: form.name,
      nameBn: form.nameBn,
      instructions: form.instructions,
      accountNumber: form.accountNumber,
      isActive: form.isActive,
      config,
    });
    result.ok ? toast.success(result.message ?? "সংরক্ষিত") : toast.error(result.error);
    if (result.ok) startTransition(() => router.refresh());
    setBusy(null);
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {methods.map((method) => {
        const form = forms[method.code] ?? initForm(method);
        const Icon = METHOD_ICONS[method.code];
        const secret = secrets[method.code] ?? {};
        return (
          <Card key={method.code} className={method.isActive ? "border-forest-300" : "border-cream-200"}>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-sm font-bold">
                  <Icon className="h-4 w-4 text-forest-600" />
                  {method.name}
                </CardTitle>
                <Switch
                  checked={form.isActive}
                  disabled={!canManage}
                  onCheckedChange={(v) => setField(method.code, { isActive: v })}
                  aria-label={`${method.name} সক্রিয়`}
                />
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${form.isActive ? "border-forest-200 bg-forest-100 text-forest-800" : "border-cream-200 bg-cream-100 text-cream-800"}`}>
                  {form.isActive ? "সক্রিয়" : "নিষ্ক্রিয়"}
                </span>
                {method.isOnline && (
                  <span className="inline-flex items-center rounded-full border border-cream-200 bg-card px-2 py-0.5 text-[10px] font-normal">অনলাইন API</span>
                )}
                <span className="inline-flex items-center rounded-full border border-cream-200 bg-card px-2 py-0.5 text-[10px] font-normal">{method.orderCount} অর্ডার</span>
                {method.code === "SSLCOMMERZ" && method.secretKeys.includes("storePassword") && (
                  <span className="inline-flex items-center rounded-full border border-cream-200 bg-card px-2 py-0.5 text-[10px] font-normal text-forest-700">• password সেট</span>
                )}
                {method.code === "BKASH" && method.secretKeys.length > 0 && (
                  <span className="inline-flex items-center rounded-full border border-cream-200 bg-card px-2 py-0.5 text-[10px] font-normal text-forest-700">• {method.secretKeys.length} সিক্রেট সেট</span>
                )}
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="rounded-md bg-cream-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-muted-foreground">{METHOD_HELP[method.code]}</p>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">নাম (EN)</Label>
                  <Input value={form.name} disabled={!canManage} dir="ltr" className="h-8 text-xs" onChange={(e) => setField(method.code, { name: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">নাম (বাংলা)</Label>
                  <Input value={form.nameBn} disabled={!canManage} className="h-8 text-xs" onChange={(e) => setField(method.code, { nameBn: e.target.value })} />
                </div>
              </div>

              {method.code === "BKASH" && (
                <div className="space-y-1">
                  <Label className="text-xs">মোড</Label>
                  <Select value={form.mode} disabled={!canManage} onValueChange={(v) => setField(method.code, { mode: v })}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="manual">ম্যানুয়াল (সেন্ড মানি + TrxID)</SelectItem>
                      <SelectItem value="merchant">Merchant API (অটো)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {(method.code === "BKASH" || method.code === "NAGAD") && (
                <div className="space-y-1">
                  <Label className="text-xs">{form.mode === "merchant" ? "মার্চেন্ট নম্বর" : "সেন্ড মানি নম্বর"}</Label>
                  <Input value={form.accountNumber} disabled={!canManage} placeholder="01712-345678" dir="ltr" className="h-8 text-xs" onChange={(e) => setField(method.code, { accountNumber: e.target.value })} />
                </div>
              )}

              {method.code === "BKASH" && form.mode === "merchant" && (
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-cream-200 bg-cream-50/70 p-3">
                  <div className="space-y-1">
                    <Label className="text-xs">App Key</Label>
                    <Input value={secret.appKey ?? ""} disabled={!canManage} placeholder={method.secretKeys.includes("appKey") ? "সেট আছে" : "bkash app key"} dir="ltr" className="h-8 text-xs" onChange={(e) => setSecret(method.code, "appKey", e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">App Secret</Label>
                    <Input type="password" value={secret.appSecret ?? ""} disabled={!canManage} placeholder="খালি = আগেরটি" dir="ltr" className="h-8 text-xs" onChange={(e) => setSecret(method.code, "appSecret", e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Username</Label>
                    <Input type="password" value={secret.username ?? ""} disabled={!canManage} placeholder="খালি = আগেরটি" dir="ltr" className="h-8 text-xs" onChange={(e) => setSecret(method.code, "username", e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Password</Label>
                    <Input type="password" value={secret.password ?? ""} disabled={!canManage} placeholder="খালি = আগেরটি" dir="ltr" className="h-8 text-xs" onChange={(e) => setSecret(method.code, "password", e.target.value)} />
                  </div>
                </div>
              )}

              {method.code === "SSLCOMMERZ" && (
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-cream-200 bg-cream-50/70 p-3">
                  <div className="col-span-2 space-y-1">
                    <Label className="text-xs">Store ID</Label>
                    <Input value={form.storeId} disabled={!canManage} placeholder="testbox / লাইভ store id" dir="ltr" className="h-8 text-xs" onChange={(e) => setField(method.code, { storeId: e.target.value })} />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <Label className="text-xs">
                      Store Password
                      {method.secretKeys.includes("storePassword") && <span className="ml-1.5 text-[10px] text-forest-700">• সংরক্ষিত আছে</span>}
                    </Label>
                    <Input type="password" value={secret.storePassword ?? ""} disabled={!canManage} placeholder="খালি = আগেরটি রাখুন" dir="ltr" className="h-8 text-xs" onChange={(e) => setSecret(method.code, "storePassword", e.target.value)} />
                  </div>
                  <div className="col-span-2 flex items-center gap-2">
                    <Switch id={`ssl-sandbox`} checked={form.sandbox} disabled={!canManage} onCheckedChange={(v) => setField(method.code, { sandbox: v })} />
                    <Label htmlFor="ssl-sandbox" className="text-xs">স্যান্ডবক্স মোড (টেস্ট গেটওয়ে)</Label>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <Label className="text-xs">স্টোরফ্রন্ট নির্দেশনা (গ্রাহক দেখবে)</Label>
                <Textarea value={form.instructions} disabled={!canManage} rows={2} className="text-xs" onChange={(e) => setField(method.code, { instructions: e.target.value })} />
              </div>

              {canManage && (
                <Button size="sm" className="w-full gap-1.5" disabled={busy !== null} onClick={() => void handleSave(method.code)}>
                  {busy === method.code ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  সংরক্ষণ করুন
                </Button>
              )}
              <p className="text-[10px] leading-relaxed text-muted-foreground">
                মোট {method.orderCount}টি অর্ডার এই মেথডে তৈরি হয়েছে। সিক্রেট ভ্যালু কখনো ব্রাউজারে ফেরত আসে না — খালি রাখলে আগের সেভ করা ভ্যালু থাকে।
              </p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
