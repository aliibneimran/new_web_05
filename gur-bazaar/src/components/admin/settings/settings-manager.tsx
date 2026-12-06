"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Code2, Globe2, Home, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ImageUploader } from "@/components/admin/image-uploader";
import { deleteBannerAction, saveBannerAction, saveSettingsAction, toggleBannerAction } from "@/lib/admin/actions/settings";
import type { SettingsPageData } from "@/lib/admin/queries/settings";

type SettingMap = Record<string, string>;

interface FieldDef {
  key: string;
  label: string;
  type?: "text" | "number" | "textarea" | "ltr";
  hint?: string;
}

const GENERAL_FIELDS: FieldDef[] = [
  { key: "brand_name", label: "ব্র্যান্ড নাম (বাংলা)" },
  { key: "brand_name_en", label: "Brand Name (English)", type: "ltr" },
  { key: "tagline", label: "ট্যাগলাইন" },
  { key: "logo_url", label: "লোগো URL", type: "ltr" },
  { key: "favicon_url", label: "Favicon URL", type: "ltr" },
  { key: "brand_story", label: "ব্র্যান্ড স্টোরি", type: "textarea" },
  { key: "hotline", label: "হটলাইন নম্বর", type: "ltr" },
  { key: "whatsapp_number", label: "WhatsApp নম্বর (8801…)", type: "ltr" },
  { key: "support_email", label: "সাপোর্ট ইমেইল", type: "ltr" },
  { key: "address", label: "ঠিকানা", type: "textarea" },
  { key: "free_delivery_threshold", label: "ফ্রি ডেলিভারি থ্রেশহোল্ড (৳)", type: "number" },
  { key: "social_facebook", label: "Facebook URL", type: "ltr" },
  { key: "social_instagram", label: "Instagram URL", type: "ltr" },
  { key: "social_youtube", label: "YouTube URL", type: "ltr" },
  { key: "social_tiktok", label: "TikTok URL", type: "ltr" },
];

const HOMEPAGE_FIELDS: FieldDef[] = [
  { key: "announcement_text", label: "অ্যানাউন্সমেন্ট বার টেক্সট (হেডারের উপরে)", type: "textarea" },
];

const SCRIPT_FIELDS: FieldDef[] = [
  { key: "meta_pixel_id", label: "Meta Pixel ID", type: "ltr", hint: "যেমন 123456789012345" },
  { key: "meta_capi_access_token", label: "Meta CAPI Access Token", type: "textarea", hint: "Conversions API — সার্ভার-সাইড ইভেন্ট" },
  { key: "meta_test_event_code", label: "Meta Test Event Code", type: "ltr", hint: "Events Manager এর TEST code" },
  { key: "ga4_measurement_id", label: "GA4 Measurement ID", type: "ltr", hint: "G-XXXXXXXXXX" },
  { key: "ga4_api_secret", label: "GA4 API Secret", type: "textarea", hint: "Measurement Protocol" },
  { key: "gtm_container_id", label: "GTM Container ID", type: "ltr", hint: "GTM-XXXXXXX" },
  { key: "tiktok_pixel_id", label: "TikTok Pixel ID", type: "ltr" },
  { key: "custom_head_scripts", label: "Custom <head> Scripts", type: "textarea", hint: "সরাসরি <script> ট্যাগ — সতর্কতার সাথে ব্যবহার করুন" },
  { key: "custom_body_scripts", label: "Custom <body> Scripts", type: "textarea" },
];

function FieldInput({ field, value, onChange, disabled }: { field: FieldDef; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const commonProps = {
    id: `setting-${field.key}`,
    value,
    disabled,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
  };
  return (
    <div className="space-y-1">
      <Label htmlFor={`setting-${field.key}`} className="text-xs">{field.label}</Label>
      {field.type === "textarea" ? (
        <Textarea rows={field.key.includes("scripts") ? 4 : 2} className="text-xs" {...commonProps} />
      ) : (
        <Input
          type={field.type === "number" ? "number" : "text"}
          dir={field.type === "ltr" ? "ltr" : undefined}
          className="h-8 text-xs"
          {...commonProps}
        />
      )}
      {field.hint && <p className="text-[10px] text-muted-foreground">{field.hint}</p>}
    </div>
  );
}

export function SettingsManager({ data, canManage }: { data: SettingsPageData; canManage: boolean }) {
  const router = useRouter();
  const [settings, setSettings] = useState<SettingMap>(data.settings);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const setValue = (key: string, value: string) => setSettings((prev) => ({ ...prev, [key]: value }));

  async function handleSave(group: string, fields: FieldDef[]) {
    setBusy(group);
    const entries = fields.map((f) => ({ key: f.key, value: settings[f.key] ?? "" }));
    const result = await saveSettingsAction(entries);
    result.ok ? toast.success(result.message ?? "সংরক্ষিত") : toast.error(result.error);
    if (result.ok) startTransition(() => router.refresh());
    setBusy(null);
  }

  function SaveBar({ group, fields }: { group: string; fields: FieldDef[] }) {
    if (!canManage) return null;
    return (
      <div className="flex justify-end border-t border-cream-100 pt-3">
        <Button size="sm" className="gap-1.5" disabled={busy !== null} onClick={() => void handleSave(group, fields)}>
          {busy === group ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          সেটিংস সংরক্ষণ
        </Button>
      </div>
    );
  }

  return (
    <Tabs defaultValue="general" className="space-y-4">
      <TabsList className="grid w-full grid-cols-3 sm:w-auto sm:inline-grid sm:grid-cols-3">
        <TabsTrigger value="general" className="gap-1.5 text-xs">
          <Globe2 className="h-3.5 w-3.5" /> জেনারেল ও ব্র্যান্ডিং
        </TabsTrigger>
        <TabsTrigger value="homepage" className="gap-1.5 text-xs">
          <Home className="h-3.5 w-3.5" /> হোমপেজ ও ব্যানার
        </TabsTrigger>
        <TabsTrigger value="scripts" className="gap-1.5 text-xs">
          <Code2 className="h-3.5 w-3.5" /> ট্র্যাকিং ও স্ক্রিপ্ট
        </TabsTrigger>
      </TabsList>

      <TabsContent value="general">
        <Card className="border-cream-200">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold">জেনারেল ব্র্যান্ডিং ও যোগাযোগ</CardTitle>
            <CardDescription className="text-[11px]">হেডার, ফুটার, ইনভয়েস ও ভাসমান বাটনে এই ভ্যালুগুলো ব্যবহার হয়</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {GENERAL_FIELDS.slice(0, 10).map((f) => (
                <FieldInput key={f.key} field={f} value={settings[f.key] ?? ""} onChange={(v) => setValue(f.key, v)} disabled={!canManage} />
              ))}
            </div>
            <FieldInput field={GENERAL_FIELDS[10]} value={settings.free_delivery_threshold ?? ""} onChange={(v) => setValue("free_delivery_threshold", v)} disabled={!canManage} />
            <div className="grid gap-3 sm:grid-cols-2">
              {GENERAL_FIELDS.slice(11).map((f) => (
                <FieldInput key={f.key} field={f} value={settings[f.key] ?? ""} onChange={(v) => setValue(f.key, v)} disabled={!canManage} />
              ))}
            </div>
            <SaveBar group="general" fields={GENERAL_FIELDS} />
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="homepage" className="space-y-4">
        <Card className="border-cream-200">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold">অ্যানাউন্সমেন্ট বার</CardTitle>
            <CardDescription className="text-[11px]">স্টোরফ্রন্ট হেডারের উপরে দেখা যায়</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {HOMEPAGE_FIELDS.map((f) => (
              <FieldInput key={f.key} field={f} value={settings[f.key] ?? ""} onChange={(v) => setValue(f.key, v)} disabled={!canManage} />
            ))}
            <SaveBar group="homepage" fields={HOMEPAGE_FIELDS} />
          </CardContent>
        </Card>

        <BannerManager banners={data.banners} canManage={canManage} />
      </TabsContent>

      <TabsContent value="scripts">
        <Card className="border-cream-200">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold">ট্র্যাকিং ও স্ক্রিপ্ট</CardTitle>
            <CardDescription className="text-[11px] leading-relaxed">
              সেভ করলে স্টোরফ্রন্ট লেআউটে স্বয়ংক্রিয়ভাবে ইনজেক্ট হয় — GTM, GA4 (Measurement Protocol), Meta Pixel + CAPI, TikTok ও কাস্টম স্ক্রিপ্ট। সিক্রেট শুধু সার্ভারে ব্যবহার হয়।
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {SCRIPT_FIELDS.filter((f) => !f.type || f.type === "ltr" || f.type === "number").map((f) => (
                <FieldInput key={f.key} field={f} value={settings[f.key] ?? ""} onChange={(v) => setValue(f.key, v)} disabled={!canManage} />
              ))}
            </div>
            {SCRIPT_FIELDS.filter((f) => f.type === "textarea").map((f) => (
              <FieldInput key={f.key} field={f} value={settings[f.key] ?? ""} onChange={(v) => setValue(f.key, v)} disabled={!canManage} />
            ))}
            <SaveBar group="scripts" fields={SCRIPT_FIELDS} />
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}

/* ───────────────────────────── banner manager ────────────────────────── */

interface BannerForm {
  id?: string;
  title: string;
  titleBn: string;
  subtitle: string;
  imageUrl: string;
  linkUrl: string;
  position: "HERO" | "STRIP" | "CATEGORY";
  isActive: boolean;
}

const EMPTY_BANNER: BannerForm = { title: "", titleBn: "", subtitle: "", imageUrl: "", linkUrl: "", position: "HERO", isActive: true };

export function BannerManager({ banners, canManage }: { banners: SettingsPageData["banners"]; canManage: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<BannerForm>(EMPTY_BANNER);
  const [saving, setSaving] = useState(false);
  const [, startTransition] = useTransition();

  async function handleSave() {
    if (!form.title.trim() || !form.imageUrl.trim()) {
      toast.error("শিরোনাম ও ইমেজ দুটোই প্রয়োজন।");
      return;
    }
    setSaving(true);
    const result = await saveBannerAction({
      id: form.id,
      title: form.title,
      titleBn: form.titleBn,
      subtitle: form.subtitle,
      imageUrl: form.imageUrl,
      linkUrl: form.linkUrl,
      position: form.position,
      isActive: form.isActive,
    });
    result.ok ? toast.success(result.message ?? "সংরক্ষিত") : toast.error(result.error);
    if (result.ok) {
      setOpen(false);
      setForm(EMPTY_BANNER);
      startTransition(() => router.refresh());
    }
    setSaving(false);
  }

  async function handleDelete(id: string) {
    const result = await deleteBannerAction(id);
    result.ok ? toast.success(result.message ?? "ডিলিট") : toast.error(result.error);
    if (result.ok) startTransition(() => router.refresh());
  }

  async function handleToggle(id: string, isActive: boolean) {
    const result = await toggleBannerAction(id, isActive);
    result.ok ? toast.success(result.message ?? "আপডেট") : toast.error(result.error);
    if (result.ok) startTransition(() => router.refresh());
  }

  return (
    <Card className="border-cream-200">
      <CardHeader className="flex-row items-center justify-between pb-3">
        <div>
          <CardTitle className="text-sm font-bold">হোম হিরো ব্যানার</CardTitle>
          <CardDescription className="text-[11px]">হোমপেজ স্লাইডারের ব্যানার ব্যবস্থাপনা</CardDescription>
        </div>
        {canManage && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-1.5" onClick={() => setForm(EMPTY_BANNER)}>
                <Plus className="h-3.5 w-3.5" /> নতুন ব্যানার
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>{form.id ? "ব্যানার সম্পাদনা" : "নতুন ব্যানার"}</DialogTitle>
                <DialogDescription>ইমেজ আপলোড করুন (Supabase Storage) বা URL লিখুন।</DialogDescription>
              </DialogHeader>
              <div className="grid max-h-[60vh] gap-3 overflow-y-auto py-2">
                <ImageUploader
                  value={form.imageUrl ? [{ url: form.imageUrl }] : []}
                  onChange={(images) => setForm((prev) => ({ ...prev, imageUrl: images[0]?.url ?? "" }))}
                  folder="banners"
                  aspect="banner"
                  label="ব্যানার ইমেজ আপলোড"
                  disabled={!canManage || saving}
                />
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">শিরোনাম</Label>
                    <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="h-8 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">শিরোনাম (বাংলা)</Label>
                    <Input value={form.titleBn} onChange={(e) => setForm({ ...form, titleBn: e.target.value })} className="h-8 text-xs" />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">সাব-টাইটেল</Label>
                  <Input value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} className="h-8 text-xs" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">লিংক URL</Label>
                    <Input value={form.linkUrl} onChange={(e) => setForm({ ...form, linkUrl: e.target.value })} placeholder="/shop" dir="ltr" className="h-8 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">পজিশন</Label>
                    <Select value={form.position} onValueChange={(v) => setForm({ ...form, position: v as BannerForm["position"] })}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="HERO">হিরো স্লাইডার</SelectItem>
                        <SelectItem value="STRIP">স্ট্রিপ</SelectItem>
                        <SelectItem value="CATEGORY">ক্যাটাগরি</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Switch id="banner-active" checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v })} />
                  <Label htmlFor="banner-active" className="text-xs">সক্রিয়</Label>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" size="sm" onClick={() => setOpen(false)}>বাতিল</Button>
                <Button size="sm" onClick={() => void handleSave()} disabled={saving}>
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />} সংরক্ষণ
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </CardHeader>
      <CardContent className="p-0">
        {banners.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">কোনো ব্যানার নেই।</p>
        ) : (
          <div className="divide-y divide-cream-100">
            {banners.map((banner) => (
              <div key={banner.id} className="flex items-center gap-3 px-4 py-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={banner.imageUrl} alt={banner.title} className="h-12 w-20 rounded-md border border-cream-200 object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{banner.titleBn ?? banner.title}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{banner.subtitle ?? "—"}</p>
                  <div className="mt-1 flex gap-1.5">
                    <Badge variant="outline" className="text-[10px] font-normal">{banner.position}</Badge>
                    <Badge variant="outline" className="text-[10px] font-normal">ক্রম {banner.sortOrder}</Badge>
                  </div>
                </div>
                <Switch checked={banner.isActive} disabled={!canManage} onCheckedChange={(v) => void handleToggle(banner.id, v)} />
                {canManage && (
                  <Button
                    variant="outline"
                    size="iconSm"
                    className="border-terracotta-200 text-terracotta-700 hover:bg-terracotta-100"
                    onClick={() => void handleDelete(banner.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
