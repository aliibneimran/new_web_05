"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Code2, FlaskConical, Globe2, History, Home, Loader2, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ImageUploader } from "@/components/admin/image-uploader";
import { clearTrackingLogsAction, deleteBannerAction, saveBannerAction, saveSettingsAction, sendTestTrackingEventAction, toggleBannerAction } from "@/lib/admin/actions/settings";
import type { SettingsPageData, TrackingLogPage } from "@/lib/admin/queries/settings";
import { formatDateTime } from "@/lib/format";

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

export function SettingsManager({
  data,
  trackingLogs,
  canManage,
}: {
  data: SettingsPageData;
  trackingLogs: TrackingLogPage;
  canManage: boolean;
}) {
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
      <TabsList className="grid w-full grid-cols-4 sm:w-auto sm:inline-grid sm:grid-cols-4">
        <TabsTrigger value="general" className="gap-1.5 text-xs">
          <Globe2 className="h-3.5 w-3.5" /> জেনারেল
        </TabsTrigger>
        <TabsTrigger value="homepage" className="gap-1.5 text-xs">
          <Home className="h-3.5 w-3.5" /> হোমপেজ
        </TabsTrigger>
        <TabsTrigger value="scripts" className="gap-1.5 text-xs">
          <Code2 className="h-3.5 w-3.5" /> স্ক্রিপ্ট
        </TabsTrigger>
        <TabsTrigger value="tracking" className="gap-1.5 text-xs">
          <History className="h-3.5 w-3.5" /> ট্র্যাকিং লগ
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

      <TabsContent value="tracking">
        <TrackingLogPanel logs={trackingLogs} canManage={canManage} />
      </TabsContent>
    </Tabs>
  );
}

/* ────────────────────── tracking logs & test event ───────────────────── */

const LOG_STATUS_STYLES: Record<string, string> = {
  SUCCESS: "border-forest-200 bg-forest-100 text-forest-800",
  FAILED: "border-terracotta-200 bg-terracotta-100 text-terracotta-800",
  SKIPPED: "border-cream-200 bg-cream-100 text-cream-800",
};

function TrackingLogPanel({ logs, canManage }: { logs: TrackingLogPage; canManage: boolean }) {
  const router = useRouter();
  const [testing, setTesting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [details, setDetails] = useState<TrackingLogPage["rows"][number] | null>(null);
  const [, startTransition] = useTransition();

  async function handleTest() {
    setTesting(true);
    const result = await sendTestTrackingEventAction();
    result.ok
      ? toast.success(result.message ?? "টেস্ট ইভেন্ট পাঠানো হয়েছে")
      : toast.error(result.error ?? "ব্যর্থ");
    if (result.eventId) toast.info(`Event ID: ${result.eventId}`);
    startTransition(() => router.refresh());
    setTesting(false);
  }

  async function handleClear() {
    setClearing(true);
    const result = await clearTrackingLogsAction();
    result.ok ? toast.success(result.message ?? "মুছে ফেলা হয়েছে") : toast.error(result.error);
    startTransition(() => router.refresh());
    setClearing(false);
  }

  const summaryItems = [
    { label: "মোট", value: logs.summary.total },
    { label: "সাফল", value: logs.summary.success, tone: "text-forest-700" },
    { label: "ব্যর্থ", value: logs.summary.failed, tone: "text-terracotta-700" },
    { label: "স্কিপড", value: logs.summary.skipped },
    { label: "২৪ ঘণ্টায়", value: logs.summary.last24h },
  ];

  return (
    <div className="space-y-4">
      <Card className="border-cream-200">
        <CardHeader className="flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-sm font-bold">সার্ভার-সাইড ট্র্যাকিং (Meta CAPI + GA4 MP)</CardTitle>
            <CardDescription className="text-[11px] leading-relaxed">
              প্রতিটি ইভেন্ট চেষ্টা ও প্ল্যাটফর্ম রেসপন্স TrackingEventLog এ সংরক্ষিত — Meta Events Manager এর
              Test Events এ যাচাই করতে টেস্ট ইভেন্ট পাঠান।
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-xs"
              onClick={() => startTransition(() => router.refresh())}
            >
              <RefreshCw className="h-3.5 w-3.5" /> রিফ্রেশ
            </Button>
            {canManage && (
              <Button size="sm" className="gap-1.5 text-xs" disabled={testing} onClick={() => void handleTest()}>
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FlaskConical className="h-3.5 w-3.5" />}
                টেস্ট ইভেন্ট পাঠান
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          {summaryItems.map((s) => (
            <span key={s.label} className="inline-flex items-center gap-1.5 rounded-full border border-cream-200 bg-cream-50 px-3 py-1 text-xs">
              <span className="text-muted-foreground">{s.label}</span>
              <span className={`font-bold ${s.tone ?? ""}`}>{s.value}</span>
            </span>
          ))}
          {canManage && logs.summary.total > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="ml-auto gap-1.5 text-xs border-terracotta-200 text-terracotta-700 hover:bg-terracotta-100"
              disabled={clearing}
              onClick={() => void handleClear()}
            >
              {clearing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
              লগ মুছুন
            </Button>
          )}
        </CardContent>
      </Card>

      <Card className="border-cream-200">
        <CardContent className="p-0">
          <div className="max-h-[480px] overflow-y-auto">
            <Table>
              <TableHeader className="sticky top-0 bg-cream-50">
                <TableRow>
                  <TableHead className="text-xs">সময়</TableHead>
                  <TableHead className="text-xs">ইভেন্ট</TableHead>
                  <TableHead className="text-xs">প্ল্যাটফর্ম</TableHead>
                  <TableHead className="text-xs">স্ট্যাটাস</TableHead>
                  <TableHead className="text-xs">Event ID</TableHead>
                  <TableHead className="text-xs">বার্তা / ত্রুটি</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.rows.map((row) => (
                  <TableRow key={row.id} className="cursor-pointer hover:bg-cream-50/70" onClick={() => setDetails(row)}>
                    <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground">{formatDateTime(row.createdAt)}</TableCell>
                    <TableCell className="text-xs font-semibold">{row.eventName}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[10px] font-normal">{row.platform}</Badge>
                    </TableCell>
                    <TableCell>
                      <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${LOG_STATUS_STYLES[row.status] ?? ""}`}>
                        {row.status}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-[140px] truncate font-mono text-[10px]" dir="ltr">{row.eventId}</TableCell>
                    <TableCell className="max-w-[220px] truncate text-[11px] text-muted-foreground">
                      {row.errorMessage ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
                {logs.rows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                      এখনো কোনো ট্র্যাকিং ইভেন্ট লগ হয়নি — স্টোরফ্রন্টে ব্রাউজ করুন বা টেস্ট ইভেন্ট পাঠান।
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(details)} onOpenChange={(open) => !open && setDetails(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm">
              {details?.eventName} → {details?.platform} ({details?.status})
            </DialogTitle>
            <DialogDescription className="font-mono text-[10px]" dir="ltr">
              {details?.eventId} · {details && formatDateTime(details.createdAt)}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[55vh] space-y-3 overflow-y-auto">
            {details?.errorMessage && (
              <p className="rounded-md bg-terracotta-50 px-3 py-2 text-xs text-terracotta-800">{details.errorMessage}</p>
            )}
            {details?.requestPayload && (
              <div className="space-y-1">
                <p className="text-xs font-semibold">Request</p>
                <pre className="overflow-x-auto rounded-lg bg-cream-50 p-3 font-mono text-[10px] leading-relaxed" dir="ltr">
                  {JSON.stringify(details.requestPayload, null, 2)}
                </pre>
              </div>
            )}
            {details?.responsePayload && (
              <div className="space-y-1">
                <p className="text-xs font-semibold">Response</p>
                <pre className="overflow-x-auto rounded-lg bg-cream-50 p-3 font-mono text-[10px] leading-relaxed" dir="ltr">
                  {JSON.stringify(details.responsePayload, null, 2)}
                </pre>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDetails(null)}>বন্ধ করুন</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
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
